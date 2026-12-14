CREATE OR REPLACE FUNCTION public.final_collection_reason(_booking_id uuid,_environment text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b public.bookings; s jsonb; seat text;
BEGIN
 IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(),'admin') AND NOT public.customer_can_access_booking(_booking_id) THEN RAISE EXCEPTION 'not_authorized'; END IF;
 IF _environment IS NULL OR _environment NOT IN ('sandbox','live') THEN RETURN 'invalid_environment'; END IF;
 SELECT * INTO b FROM public.bookings WHERE id=_booking_id;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 IF b.status='cancelada' THEN RETURN 'booking_cancelled'; END IF;
 IF b.status='incidencia_plazas' THEN RETURN 'seat_incident'; END IF;
 IF b.status IS DISTINCT FROM 'confirmada' THEN RETURN 'booking_unconfirmed'; END IF;
 SELECT l.state INTO seat FROM public.activity_event_bookings l WHERE l.booking_id=b.id;
 IF FOUND AND seat IS DISTINCT FROM 'confirmada' THEN RETURN 'seats_unconfirmed'; END IF;
 IF b.event_id IS NOT NULL AND seat IS NULL THEN RETURN 'seats_unconfirmed'; END IF;
 IF EXISTS(SELECT 1 FROM public.activity_event_bookings l JOIN public.activity_events e ON e.id=l.event_id WHERE l.booking_id=b.id AND e.status='cancelada') THEN RETURN 'booking_cancelled'; END IF;
 IF b.preferred_date IS NULL AND b.event_id IS NULL THEN RETURN 'date_unconfirmed'; END IF;
 IF EXISTS(SELECT 1 FROM public.payment_requests WHERE booking_id=b.id AND environment=_environment AND (review_required OR last_error LIKE 'plazas:%')) THEN RETURN 'payment_review'; END IF;
 s:=public.booking_payment_summary(b.id,_environment);
 IF NOT coalesce((s->>'priceReliable')::boolean,false) THEN RETURN 'price_unconfirmed'; END IF;
 IF coalesce((s->>'reviewRequired')::boolean,true) THEN RETURN 'payment_review'; END IF;
 IF (s->>'balanceCents')::bigint<=0 THEN RETURN 'already_settled'; END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.final_collection_reason(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.final_collection_reason(uuid,text) TO authenticated,service_role;