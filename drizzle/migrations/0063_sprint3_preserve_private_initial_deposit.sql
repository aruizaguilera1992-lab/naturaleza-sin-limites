CREATE OR REPLACE FUNCTION public.get_my_customer_bookings(_environment text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); b public.bookings; pr public.payment_requests; rows jsonb:='[]'::jsonb; summary jsonb; payment jsonb;
 reason text; date_value text; event_ok boolean; payment_block text;
BEGIN
 IF uid IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','not_authenticated'); END IF;
 IF NOT public.customer_email_verified(uid) THEN RETURN jsonb_build_object('ok',false,'reason','email_unverified'); END IF;
 IF _environment NOT IN ('sandbox','live') THEN RETURN jsonb_build_object('ok',false,'reason','invalid_environment'); END IF;
 IF NOT EXISTS(SELECT 1 FROM public.customer_contact_links WHERE user_id=uid AND revoked_at IS NULL) THEN RETURN jsonb_build_object('ok',true,'bookings','[]'::jsonb); END IF;
 FOR b IN SELECT x.* FROM public.bookings x JOIN public.customer_contact_links l ON l.contact_id=x.contact_id
   WHERE l.user_id=uid AND l.revoked_at IS NULL ORDER BY x.created_at DESC LOOP
  summary:=public.booking_payment_summary(b.id,_environment);
  SELECT coalesce(to_char(e.starts_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),b.preferred_date::text)
   INTO date_value FROM public.activity_event_bookings eb JOIN public.activity_events e ON e.id=eb.event_id
   WHERE eb.booking_id=b.id LIMIT 1;
  date_value:=coalesce(date_value,b.preferred_date::text);
  payment:=NULL;
  payment_block:=public.customer_booking_payment_block(b.id,_environment);
  IF payment_block IS NULL THEN
   FOR pr IN SELECT * FROM public.payment_requests WHERE booking_id=b.id AND environment=_environment AND status='pendiente'
     AND retired_at IS NULL AND expires_at>now() ORDER BY created_at DESC,id DESC LOOP
    reason:=public.payment_request_block_reason(pr.id);
    event_ok:=true;
    IF pr.kind='senal' AND EXISTS(SELECT 1 FROM public.activity_event_bookings linked WHERE linked.booking_id=b.id) THEN
     SELECT eb.state='bloqueada' AND eb.hold_expires_at>now() AND e.starts_at>now() AND e.status IN ('publicada','completa')
      INTO event_ok FROM public.activity_event_bookings eb JOIN public.activity_events e ON e.id=eb.event_id WHERE eb.booking_id=b.id LIMIT 1;
     event_ok:=coalesce(event_ok,false);
    END IF;
    IF reason IS NULL AND event_ok THEN
     payment:=jsonb_build_object('token',pr.token,'amountCents',pr.amount_cents,'currency',pr.currency,'expiresAt',pr.expires_at,'environment',pr.environment);
     EXIT;
    END IF;
   END LOOP;
  END IF;
  rows:=rows||jsonb_build_array(jsonb_build_object('id',b.id,'activity',b.activity,'date',date_value,
   'people',b.number_of_people,'status',b.status,'summary',summary,'payment',payment));
 END LOOP;
 RETURN jsonb_build_object('ok',true,'bookings',rows);
END $$;
REVOKE ALL ON FUNCTION public.get_my_customer_bookings(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_my_customer_bookings(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.request_customer_payment_link(_booking_id uuid,_environment text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); existing uuid; pr public.payment_requests; block text; event_ok boolean; reused boolean:=false;
BEGIN
 IF uid IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','not_authenticated'); END IF;
 IF NOT public.customer_email_verified(uid) THEN RETURN jsonb_build_object('ok',false,'reason','email_unverified'); END IF;
 block:=public.customer_booking_payment_block(_booking_id,_environment);
 IF block IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'reason',block); END IF;
 FOR pr IN SELECT * FROM public.payment_requests WHERE booking_id=_booking_id AND environment=_environment AND status='pendiente' AND retired_at IS NULL AND expires_at>now() LOOP
  event_ok:=true;
  IF pr.kind='senal' AND EXISTS(SELECT 1 FROM public.activity_event_bookings linked WHERE linked.booking_id=_booking_id) THEN
   SELECT eb.state='bloqueada' AND eb.hold_expires_at>now() AND e.starts_at>now() AND e.status IN ('publicada','completa')
    INTO event_ok FROM public.activity_event_bookings eb JOIN public.activity_events e ON e.id=eb.event_id WHERE eb.booking_id=_booking_id LIMIT 1;
   event_ok:=coalesce(event_ok,false);
  END IF;
  IF event_ok AND public.payment_request_block_reason(pr.id) IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','existing_link'); END IF;
 END LOOP;
 SELECT id INTO existing FROM public.customer_payment_link_requests WHERE booking_id=_booking_id AND user_id=uid AND environment=_environment AND status='pendiente';
 IF existing IS NOT NULL THEN reused:=true; ELSE
  INSERT INTO public.customer_payment_link_requests(booking_id,user_id,environment) VALUES(_booking_id,uid,_environment)
  ON CONFLICT (booking_id,user_id,environment) WHERE status='pendiente' DO NOTHING RETURNING id INTO existing;
  IF existing IS NULL THEN
   SELECT id INTO existing FROM public.customer_payment_link_requests WHERE booking_id=_booking_id AND user_id=uid AND environment=_environment AND status='pendiente';
   reused:=true;
  END IF;
 END IF;
 IF existing IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','not_available'); END IF;
 RETURN jsonb_build_object('ok',true,'requestId',existing,'reused',reused);
END $$;
REVOKE ALL ON FUNCTION public.request_customer_payment_link(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.request_customer_payment_link(uuid,text) TO authenticated;