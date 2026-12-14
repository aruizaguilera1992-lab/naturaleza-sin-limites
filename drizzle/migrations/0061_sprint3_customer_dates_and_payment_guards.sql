CREATE OR REPLACE FUNCTION public.customer_can_access_booking(_booking_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT public.customer_email_verified(auth.uid()) AND EXISTS(
    SELECT 1 FROM public.bookings b JOIN public.customer_contact_links l ON l.contact_id=b.contact_id
    WHERE b.id=_booking_id AND l.user_id=auth.uid() AND l.revoked_at IS NULL)
$$;
REVOKE ALL ON FUNCTION public.customer_can_access_booking(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.customer_can_access_booking(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.customer_can_access_payment(_payment_request_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT public.customer_email_verified(auth.uid()) AND EXISTS(
    SELECT 1 FROM public.payment_requests p JOIN public.bookings b ON b.id=p.booking_id
    JOIN public.customer_contact_links l ON l.contact_id=b.contact_id
    WHERE p.id=_payment_request_id AND l.user_id=auth.uid() AND l.revoked_at IS NULL)
$$;
REVOKE ALL ON FUNCTION public.customer_can_access_payment(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.customer_can_access_payment(uuid) TO service_role;

CREATE FUNCTION public.customer_booking_payment_block(_booking_id uuid,_environment text) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE b public.bookings; summary jsonb; balance bigint;
BEGIN
 IF _environment NOT IN ('sandbox','live') OR NOT public.customer_can_access_booking(_booking_id) THEN RETURN 'not_available'; END IF;
 SELECT * INTO b FROM public.bookings WHERE id=_booking_id;
 IF NOT FOUND THEN RETURN 'not_available'; END IF;
 IF b.status='cancelada' THEN RETURN 'booking_cancelled'; END IF;
 IF b.status='incidencia_plazas' THEN RETURN 'seat_incident'; END IF;
 summary:=public.booking_payment_summary(_booking_id,_environment);
 IF NOT coalesce((summary->>'priceReliable')::boolean,false) THEN RETURN 'price_unconfirmed'; END IF;
 IF coalesce((summary->>'reviewRequired')::boolean,false) OR summary->>'economicState'='revisar' THEN RETURN 'review_required'; END IF;
 IF (summary->>'balanceCents') IS NULL THEN RETURN 'review_required'; END IF;
 balance:=(summary->>'balanceCents')::bigint;
 IF balance<=0 THEN RETURN 'no_balance'; END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.customer_booking_payment_block(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.customer_booking_payment_block(uuid,text) TO service_role;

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
    IF pr.kind='senal' THEN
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
  IF pr.kind='senal' THEN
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

CREATE OR REPLACE FUNCTION public.admin_get_contact_customer_account(_contact_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,auth AS $$
DECLARE linked jsonb; latest jsonb; pending jsonb; payments jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
 SELECT jsonb_build_object('linkId',l.id,'linkedAt',l.linked_at,'email',u.email,'fullName',p.full_name,'phone',p.phone,'interests',p.interests)
 INTO linked FROM public.customer_contact_links l JOIN auth.users u ON u.id=l.user_id LEFT JOIN public.customer_profiles p ON p.user_id=l.user_id
 WHERE l.contact_id=_contact_id AND l.revoked_at IS NULL;
 SELECT jsonb_build_object('status',r.status,'createdAt',r.created_at,'decidedAt',r.decided_at) INTO latest
 FROM public.customer_link_requests r WHERE r.contact_id=_contact_id ORDER BY r.created_at DESC LIMIT 1;
 SELECT coalesce(jsonb_agg(jsonb_build_object('requestId',r.id,'userId',r.user_id,'email',u.email,'requestedName',r.requested_name,
  'requestedPhone',r.requested_phone,'createdAt',r.created_at) ORDER BY r.created_at),'[]'::jsonb) INTO pending
 FROM public.customer_link_requests r JOIN auth.users u ON u.id=r.user_id WHERE r.status='pendiente';
 SELECT coalesce(jsonb_agg(jsonb_build_object('requestId',r.id,'bookingId',b.id,'activity',b.activity,'environment',r.environment,'createdAt',r.created_at) ORDER BY r.created_at),'[]'::jsonb) INTO payments
 FROM public.customer_payment_link_requests r JOIN public.bookings b ON b.id=r.booking_id
 JOIN public.customer_contact_links l ON l.contact_id=b.contact_id AND l.user_id=r.user_id AND l.revoked_at IS NULL
 WHERE b.contact_id=_contact_id AND r.status='pendiente';
 RETURN jsonb_build_object('ok',true,'linked',linked,'latest',latest,'pendingRequests',pending,'paymentRequests',payments);
END $$;
REVOKE ALL ON FUNCTION public.admin_get_contact_customer_account(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_get_contact_customer_account(uuid) TO authenticated;

CREATE FUNCTION public.admin_customer_link_pending_count() RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT CASE WHEN auth.uid() IS NOT NULL AND public.has_role(auth.uid(),'admin') THEN
  (SELECT count(*)::integer FROM public.customer_link_requests WHERE status='pendiente')
 ELSE 0 END
$$;
REVOKE ALL ON FUNCTION public.admin_customer_link_pending_count() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_customer_link_pending_count() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_revoke_customer_link(_link_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE admin uuid:=auth.uid(); l public.customer_contact_links;
BEGIN
 IF admin IS NULL OR NOT public.has_role(admin,'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
 SELECT * INTO l FROM public.customer_contact_links WHERE id=_link_id AND revoked_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','not_active'); END IF;
 UPDATE public.customer_contact_links SET revoked_at=now(),revoked_by=admin WHERE id=l.id;
 UPDATE public.customer_payment_link_requests r SET status='atendida',resolved_at=now(),resolved_by=admin
 WHERE r.user_id=l.user_id AND r.status='pendiente' AND EXISTS(SELECT 1 FROM public.bookings b WHERE b.id=r.booking_id AND b.contact_id=l.contact_id);
 UPDATE public.customer_link_requests SET status='desvinculada',decided_at=now(),decided_by=admin
 WHERE id=(SELECT r.id FROM public.customer_link_requests r WHERE r.user_id=l.user_id AND r.contact_id=l.contact_id AND r.status='vinculada' ORDER BY r.created_at DESC LIMIT 1);
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.admin_revoke_customer_link(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_revoke_customer_link(uuid) TO authenticated;