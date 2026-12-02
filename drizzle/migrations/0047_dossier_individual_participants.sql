CREATE OR REPLACE FUNCTION public.add_dossier_participant(_token text, _participant jsonb, _rgpd boolean)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE d public.activity_dossiers; n int; ppl int; p jsonb := _participant;
BEGIN
  IF _token IS NULL OR length(_token) < 32 THEN RETURN jsonb_build_object('ok',false,'reason','not_available'); END IF;
  SELECT * INTO d FROM public.activity_dossiers WHERE token=_token FOR UPDATE;
  IF NOT FOUND OR d.status NOT IN ('enviado','completado') OR (d.expires_at IS NOT NULL AND d.expires_at < now()) THEN RETURN jsonb_build_object('ok',false,'reason','not_available'); END IF;
  IF _rgpd IS DISTINCT FROM true THEN RETURN jsonb_build_object('ok',false,'reason','rgpd'); END IF;
  IF jsonb_typeof(p) <> 'object' OR length(p::text) > 6000 OR length(btrim(coalesce(p->>'fullName',''))) < 3 THEN RETURN jsonb_build_object('ok',false,'reason','invalid'); END IF;
  IF p->>'participantType' = 'minor' AND (coalesce(p->>'minorAge','') !~ '^\d{1,2}$' OR (p->>'minorAge')::int >= 18
     OR length(btrim(coalesce(p->>'guardianName',''))) < 3 OR coalesce(p#>>'{authorization,path}','') = '') THEN
    RETURN jsonb_build_object('ok',false,'reason','invalid');
  END IF;
  n := CASE WHEN jsonb_typeof(d.participants) = 'array' THEN jsonb_array_length(d.participants) ELSE 0 END;
  IF n >= 30 THEN RETURN jsonb_build_object('ok',false,'reason','full'); END IF;
  p := p - 'docId' - 'birthDate' - 'phone' - 'emergencyName' - 'emergencyPhone' - 'health'
       || jsonb_build_object('submittedAt', now());
  SELECT coalesce(NULLIF(regexp_replace(coalesce(number_of_people,''),'\D','','g'),'')::int,1) INTO ppl FROM public.bookings WHERE id=d.booking_id;
  UPDATE public.activity_dossiers
     SET participants = (CASE WHEN jsonb_typeof(participants)='array' THEN participants ELSE '[]'::jsonb END) || jsonb_build_array(p),
         rgpd_accepted_at = coalesce(rgpd_accepted_at, now()),
         status = CASE WHEN n + 1 >= coalesce(ppl,1) THEN 'completado' ELSE status END,
         completed_at = CASE WHEN n + 1 >= coalesce(ppl,1) THEN coalesce(completed_at, now()) ELSE completed_at END
   WHERE id=d.id;
  RETURN jsonb_build_object('ok',true,'registered',n+1);
END $function$;
REVOKE ALL ON FUNCTION public.add_dossier_participant(text, jsonb, boolean) FROM public;
GRANT EXECUTE ON FUNCTION public.add_dossier_participant(text, jsonb, boolean) TO anon, authenticated, service_role;

-- Una persona con el enlace compartido no puede ver ni sobrescribir los datos de los demás.
REVOKE EXECUTE ON FUNCTION public.submit_activity_dossier(text, jsonb, boolean) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_activity_dossier(_token text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE d public.activity_dossiers; b public.bookings;
BEGIN
  IF _token IS NULL OR length(_token) < 32 THEN RETURN jsonb_build_object('available',false); END IF;
  SELECT * INTO d FROM public.activity_dossiers WHERE token=_token;
  IF NOT FOUND OR d.status NOT IN ('enviado','completado') OR (d.expires_at IS NOT NULL AND d.expires_at < now()) THEN RETURN jsonb_build_object('available',false); END IF;
  SELECT * INTO b FROM public.bookings WHERE id=d.booking_id;
  RETURN jsonb_build_object('available',true,'content',d.content,'status',d.status,
    'registered', CASE WHEN jsonb_typeof(d.participants)='array' THEN jsonb_array_length(d.participants) ELSE 0 END,
    'activity',b.activity,'date',b.preferred_date,'people',b.number_of_people);
END $function$;