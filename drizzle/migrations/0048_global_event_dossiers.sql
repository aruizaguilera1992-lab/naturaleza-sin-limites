CREATE TABLE public.event_dossiers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid NOT NULL UNIQUE REFERENCES public.activity_events(id), token text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24),'hex'), content jsonb NOT NULL DEFAULT '{}'::jsonb, participants jsonb NOT NULL DEFAULT '[]'::jsonb, status text NOT NULL DEFAULT 'borrador', sent_at timestamptz, completed_at timestamptz, expires_at timestamptz DEFAULT now()+interval '30 days', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), rgpd_accepted_at timestamptz
);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.event_dossiers TO authenticated;
GRANT ALL ON public.event_dossiers TO service_role;
ALTER TABLE public.event_dossiers ENABLE ROW LEVEL SECURITY;
CREATE POLICY admin_event_dossiers ON public.event_dossiers FOR ALL TO authenticated USING ((select public.has_role((select auth.uid()),'admin'))) WITH CHECK ((select public.has_role((select auth.uid()),'admin')));
CREATE FUNCTION public.get_event_dossier(_token text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d public.event_dossiers; e public.activity_events; ppl int;
BEGIN
 SELECT * INTO d FROM public.event_dossiers WHERE token=_token;
 IF NOT FOUND OR d.status NOT IN ('enviado','completado') OR d.expires_at<now() THEN RETURN jsonb_build_object('available',false); END IF;
 SELECT * INTO e FROM public.activity_events WHERE id=d.event_id;
 IF e.status='cancelada' THEN RETURN jsonb_build_object('available',false); END IF;
 SELECT coalesce(sum(participants),0) INTO ppl FROM public.activity_event_bookings WHERE event_id=d.event_id AND state='confirmada';
 RETURN jsonb_build_object('available',true,'global',true,'content',d.content,'status',d.status,'registered',jsonb_array_length(d.participants),'activity',e.title,'date',e.starts_at,'people',ppl::text);
END $$;
REVOKE ALL ON FUNCTION public.get_event_dossier(text) FROM public;
GRANT EXECUTE ON FUNCTION public.get_event_dossier(text) TO anon,authenticated,service_role;
CREATE FUNCTION public.add_event_dossier_participant(_token text,_participant jsonb,_rgpd boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d public.event_dossiers; e public.activity_events; p jsonb:=_participant; n int; k text; required text[]; discipline text; age int;
BEGIN
 SELECT * INTO d FROM public.event_dossiers WHERE token=_token FOR UPDATE;
 IF NOT FOUND OR d.status NOT IN ('enviado','completado') OR d.expires_at<now() THEN RETURN jsonb_build_object('ok',false,'reason','not_available'); END IF;
 SELECT * INTO e FROM public.activity_events WHERE id=d.event_id;
 IF e.status='cancelada' THEN RETURN jsonb_build_object('ok',false,'reason','not_available'); END IF;
 IF _rgpd IS DISTINCT FROM true OR p IS NULL OR jsonb_typeof(p)<>'object' OR length(p::text)>6000 OR length(btrim(coalesce(p->>'fullName','')))<3 OR length(p->>'fullName')>120 THEN RETURN jsonb_build_object('ok',false,'reason','invalid'); END IF;
 IF coalesce(p->>'minorAge','') !~ '^\d{1,3}$' THEN RETURN jsonb_build_object('ok',false,'reason','invalid'); END IF;
 age:=(p->>'minorAge')::int;
 IF age>120 THEN RETURN jsonb_build_object('ok',false,'reason','invalid'); END IF;
 IF age<18 AND (length(btrim(coalesce(p->>'guardianName','')))<3 OR coalesce(p#>>'{authorization,path}','') !~ ('^'||d.id::text||'/[a-f0-9-]+\.(pdf|jpg|png)$')) THEN RETURN jsonb_build_object('ok',false,'reason','invalid'); END IF;
 discipline:=e.category;
 required:=ARRAY['waistCm','headCm'];
 IF discipline ~ '(ferrata|barran)' THEN required:=required||ARRAY['heightCm','weightKg']; END IF;
 IF discipline ~ 'barran' THEN required:=required||ARRAY['chestCm','hipCm','footEu']; IF coalesce(p->>'sizeGroup','') NOT IN ('nino','hombre','mujer') THEN RETURN jsonb_build_object('ok',false,'reason','invalid'); END IF; END IF;
 FOREACH k IN ARRAY required LOOP
 IF coalesce(p->>k,'') !~ '^\d{1,3}(\.\d{1,2})?$' THEN RETURN jsonb_build_object('ok',false,'reason','invalid'); END IF;
 IF (p->>k)::numeric<=0 THEN RETURN jsonb_build_object('ok',false,'reason','invalid'); END IF;
 END LOOP;
 n:=jsonb_array_length(d.participants);
 IF n>=e.capacity_total THEN RETURN jsonb_build_object('ok',false,'reason','full'); END IF;
 p:=p-'docId'-'birthDate'-'phone'-'emergencyName'-'emergencyPhone'-'health'||jsonb_build_object('participantType',CASE WHEN age<18 THEN 'minor' ELSE 'adult' END,'submittedAt',now());
 UPDATE public.event_dossiers SET participants=participants||jsonb_build_array(p),rgpd_accepted_at=coalesce(rgpd_accepted_at,now()),updated_at=now() WHERE id=d.id;
 RETURN jsonb_build_object('ok',true,'registered',n+1);
END $$;
REVOKE ALL ON FUNCTION public.add_event_dossier_participant(text,jsonb,boolean) FROM public;
GRANT EXECUTE ON FUNCTION public.add_event_dossier_participant(text,jsonb,boolean) TO anon,authenticated,service_role;