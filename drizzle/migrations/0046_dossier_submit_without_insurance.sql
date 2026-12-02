CREATE OR REPLACE FUNCTION public.submit_activity_dossier(_token text, _participants jsonb, _rgpd boolean)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE d public.activity_dossiers; n int; p jsonb;
BEGIN
  IF _token IS NULL OR length(_token) < 32 THEN RETURN jsonb_build_object('ok',false,'reason','not_available'); END IF;
  SELECT * INTO d FROM public.activity_dossiers WHERE token=_token FOR UPDATE;
  IF NOT FOUND OR d.status NOT IN ('enviado','completado') OR (d.expires_at IS NOT NULL AND d.expires_at < now()) THEN RETURN jsonb_build_object('ok',false,'reason','not_available'); END IF;
  IF _rgpd IS DISTINCT FROM true THEN RETURN jsonb_build_object('ok',false,'reason','rgpd'); END IF;
  IF jsonb_typeof(_participants) <> 'array' THEN RETURN jsonb_build_object('ok',false,'reason','invalid'); END IF;
  n := jsonb_array_length(_participants);
  IF n < 1 OR n > 20 OR length(_participants::text) > 60000 THEN RETURN jsonb_build_object('ok',false,'reason','invalid'); END IF;
  FOR p IN SELECT * FROM jsonb_array_elements(_participants) LOOP
    IF jsonb_typeof(p) <> 'object' OR length(btrim(coalesce(p->>'fullName',''))) < 3 THEN
      RETURN jsonb_build_object('ok',false,'reason','invalid');
    END IF;
    IF p->>'participantType' = 'minor' AND (
         coalesce(p->>'minorAge','') !~ '^\d{1,2}$' OR (p->>'minorAge')::int >= 18
      OR length(btrim(coalesce(p->>'guardianName',''))) < 3
      OR coalesce(p#>>'{authorization,path}','') = '') THEN
      RETURN jsonb_build_object('ok',false,'reason','invalid');
    END IF;
  END LOOP;
  UPDATE public.activity_dossiers SET participants=_participants, rgpd_accepted_at=now(), status='completado', completed_at=now() WHERE id=d.id;
  RETURN jsonb_build_object('ok',true);
END $function$;