CREATE OR REPLACE FUNCTION public.add_event_dossier_participant(_token text,_participant jsonb,_rgpd boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE d public.event_dossiers; e public.activity_events; p jsonb:=_participant; n int; k text; required text[]; discipline text; age int;
BEGIN
 SELECT * INTO d FROM public.event_dossiers WHERE token=_token FOR UPDATE;
 IF NOT FOUND OR d.status NOT IN ('enviado','completado') OR d.expires_at<now() THEN RETURN jsonb_build_object('ok',false,'reason','not_available'); END IF;
 SELECT * INTO e FROM public.activity_events WHERE id=d.event_id;
 IF e.status='cancelada' THEN RETURN jsonb_build_object('ok',false,'reason','not_available'); END IF;
 IF _rgpd IS DISTINCT FROM true OR p IS NULL OR jsonb_typeof(p)<>'object' OR length(p::text)>6000 OR length(btrim(coalesce(p->>'fullName','')))<3 OR length(p->>'fullName')>120 THEN RETURN jsonb_build_object('ok',false,'reason','invalid'); END IF;
 discipline:=e.category;
 required:=ARRAY[]::text[];
 IF discipline ~ '(ferrata|barran|espeleo|escalada|climbing)' THEN
  required:=ARRAY['waistCm','headCm'];
  IF coalesce(p->>'minorAge','') !~ '^\d{1,3}$' THEN RETURN jsonb_build_object('ok',false,'reason','invalid'); END IF;
  age:=(p->>'minorAge')::int;
  IF age>120 THEN RETURN jsonb_build_object('ok',false,'reason','invalid'); END IF;
  IF age<18 AND (length(btrim(coalesce(p->>'guardianName','')))<3 OR coalesce(p#>>'{authorization,path}','') !~ ('^'||d.id::text||'/[a-f0-9-]+\.(pdf|jpg|png)$')) THEN RETURN jsonb_build_object('ok',false,'reason','invalid'); END IF;
 END IF;
 IF discipline ~ '(ferrata|barran)' THEN required:=required||ARRAY['heightCm','weightKg']; END IF;
 IF discipline ~ 'barran' THEN required:=required||ARRAY['chestCm','hipCm','footEu']; IF coalesce(p->>'sizeGroup','') NOT IN ('nino','hombre','mujer') THEN RETURN jsonb_build_object('ok',false,'reason','invalid'); END IF; END IF;
 FOREACH k IN ARRAY required LOOP
  IF coalesce(p->>k,'') !~ '^\d{1,3}(\.\d{1,2})?$' THEN RETURN jsonb_build_object('ok',false,'reason','invalid'); END IF;
  IF (p->>k)::numeric<=0 THEN RETURN jsonb_build_object('ok',false,'reason','invalid'); END IF;
 END LOOP;
 n:=jsonb_array_length(d.participants);
 IF n>=e.capacity_total THEN RETURN jsonb_build_object('ok',false,'reason','full'); END IF;
 p:=p-'docId'-'birthDate'-'phone'-'emergencyName'-'emergencyPhone'-'health'||jsonb_build_object('submittedAt',now());
 IF age IS NOT NULL THEN p:=p||jsonb_build_object('participantType',CASE WHEN age<18 THEN 'minor' ELSE 'adult' END); END IF;
 UPDATE public.event_dossiers SET participants=participants||jsonb_build_array(p),rgpd_accepted_at=coalesce(rgpd_accepted_at,now()),updated_at=now() WHERE id=d.id;
 RETURN jsonb_build_object('ok',true,'registered',n+1);
END $$;
REVOKE ALL ON FUNCTION public.add_event_dossier_participant(text,jsonb,boolean) FROM public;
GRANT EXECUTE ON FUNCTION public.add_event_dossier_participant(text,jsonb,boolean) TO anon,authenticated,service_role;