CREATE OR REPLACE FUNCTION public.admin_redeem_loyalty(_contact_id uuid,_booking_id uuid,_environment text,_reason text,_benefit_granted boolean,_margin_no_stack_confirmed boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE admin uuid:=auth.uid(); holder uuid; b public.bookings; note text:=trim(coalesce(_reason,''));
 existing_id uuid; existing_holder uuid; existing_environment text; balance integer; target_date_ok boolean;
BEGIN
  IF admin IS NULL OR NOT public.has_role(admin,'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF _environment NOT IN ('sandbox','live') OR char_length(note)<8 OR NOT coalesce(_benefit_granted,false) OR NOT coalesce(_margin_no_stack_confirmed,false) THEN RETURN jsonb_build_object('ok',false,'reason','explicit_benefit_confirmation_required'); END IF;
  SELECT * INTO b FROM public.bookings WHERE id=_booking_id FOR UPDATE;
  IF NOT FOUND OR b.contact_id IS DISTINCT FROM _contact_id THEN RETURN jsonb_build_object('ok',false,'reason','cross_holder_redemption'); END IF;
  SELECT l.user_id INTO holder FROM public.customer_contact_links l WHERE l.contact_id=_contact_id AND l.revoked_at IS NULL;
  IF holder IS NULL OR NOT public.customer_email_verified(holder) OR NOT EXISTS(SELECT 1 FROM public.customer_profiles p WHERE p.user_id=holder AND char_length(trim(p.full_name))>=2) THEN RETURN jsonb_build_object('ok',false,'reason','holder_not_linked'); END IF;
  IF b.status<>'confirmada' THEN RETURN jsonb_build_object('ok',false,'reason','target_not_confirmed'); END IF;
  IF EXISTS(SELECT 1 FROM public.loyalty_ledger l WHERE l.booking_id=b.id AND l.kind='abono_asistencia') THEN RETURN jsonb_build_object('ok',false,'reason','same_booking_redemption'); END IF;
  SELECT CASE WHEN e.id IS NOT NULL THEN e.starts_at>=now()
    ELSE booking_row.preferred_date IS NOT NULL AND booking_row.preferred_date>=(now() AT TIME ZONE 'Europe/Madrid')::date END
  INTO target_date_ok FROM public.bookings booking_row
  LEFT JOIN public.activity_event_bookings eb ON eb.booking_id=booking_row.id
  LEFT JOIN public.activity_events e ON e.id=coalesce(eb.event_id,booking_row.event_id)
  WHERE booking_row.id=b.id;
  IF NOT coalesce(target_date_ok,false) THEN RETURN jsonb_build_object('ok',false,'reason','target_not_upcoming'); END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(holder::text,4104));
  SELECT l.id,l.holder_user_id,l.environment INTO existing_id,existing_holder,existing_environment FROM public.loyalty_ledger l WHERE l.uniqueness_key='canje:'||b.id::text;
  IF existing_id IS NOT NULL THEN
    IF existing_environment<>_environment THEN RETURN jsonb_build_object('ok',false,'reason','environment_conflict'); END IF;
    IF existing_holder=holder THEN RETURN jsonb_build_object('ok',true,'reused',true,'entryId',existing_id,'balance',public.loyalty_available_balance(holder)); END IF;
    RETURN jsonb_build_object('ok',false,'reason','cross_holder_redemption');
  END IF;
  balance:=public.loyalty_available_balance(holder);
  IF balance<30 THEN RETURN jsonb_build_object('ok',false,'reason','insufficient_balance','balance',balance); END IF;
  INSERT INTO public.loyalty_ledger(holder_user_id,contact_id,booking_id,kind,points,reason,actor_id,environment,uniqueness_key)
  VALUES(holder,_contact_id,b.id,'canje',-30,note,admin,_environment,'canje:'||b.id::text) RETURNING id INTO existing_id;
  RETURN jsonb_build_object('ok',true,'reused',false,'entryId',existing_id,'points',-30,'benefitCents',500,'balance',public.loyalty_available_balance(holder));
END $$;
REVOKE ALL ON FUNCTION public.admin_redeem_loyalty(uuid,uuid,text,text,boolean,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_redeem_loyalty(uuid,uuid,text,text,boolean,boolean) TO authenticated;