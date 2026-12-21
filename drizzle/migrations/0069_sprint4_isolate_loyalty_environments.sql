CREATE FUNCTION public.loyalty_available_balance(_holder_user_id uuid,_environment text) RETURNS integer
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF _environment IS NULL OR _environment NOT IN ('sandbox','live') THEN RAISE EXCEPTION 'invalid_environment'; END IF;
 RETURN coalesce((SELECT sum(points)::integer FROM public.loyalty_ledger WHERE holder_user_id=_holder_user_id AND environment=_environment),0)
 - coalesce((SELECT sum(l.points)::integer FROM public.loyalty_ledger l WHERE l.holder_user_id=_holder_user_id AND l.environment=_environment AND l.kind='abono_asistencia' AND public.loyalty_credit_invalid(l.id) AND NOT EXISTS(SELECT 1 FROM public.loyalty_ledger r WHERE r.kind='anulacion_abono' AND r.related_entry_id=l.id AND r.environment=_environment)),0);
END $$;
REVOKE ALL ON FUNCTION public.loyalty_available_balance(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.loyalty_available_balance(uuid,text) TO service_role;
CREATE OR REPLACE FUNCTION public.loyalty_available_balance(_holder_user_id uuid) RETURNS integer
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$ BEGIN RAISE EXCEPTION 'environment_required'; END $$;
COMMENT ON FUNCTION public.loyalty_available_balance(uuid) IS 'DEPRECATED: environment is mandatory; use loyalty_available_balance(uuid,text).';


CREATE OR REPLACE FUNCTION public.loyalty_credit_attended(_booking_id uuid,_environment text,_admin_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.loyalty_attendances; facts jsonb; entry_id uuid; locked uuid; reason text;
BEGIN
  IF _admin_id IS NULL OR NOT public.has_role(_admin_id,'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  SELECT id INTO locked FROM public.bookings WHERE id=_booking_id FOR UPDATE;
  SELECT * INTO a FROM public.loyalty_attendances WHERE booking_id=_booking_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','attendance_required'); END IF;
  IF a.environment<>_environment THEN RETURN jsonb_build_object('ok',false,'reason','environment_conflict'); END IF;
  SELECT l.id INTO entry_id FROM public.loyalty_ledger l WHERE l.booking_id=_booking_id AND l.kind='abono_asistencia';
  IF entry_id IS NOT NULL THEN
    SELECT l.id INTO entry_id FROM public.loyalty_ledger l WHERE l.id=entry_id AND l.holder_user_id=a.holder_user_id AND l.environment=a.environment;
    IF entry_id IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','credit_conflict'); END IF;
    RETURN jsonb_build_object('ok',true,'status','acreditado','points',10,'entryId',entry_id,'reused',true,'balance',public.loyalty_available_balance(a.holder_user_id,_environment));
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.customer_contact_links l WHERE l.contact_id=a.contact_id AND l.user_id=a.holder_user_id AND l.revoked_at IS NULL)
    OR NOT public.customer_email_verified(a.holder_user_id)
    OR NOT EXISTS(SELECT 1 FROM public.customer_profiles p WHERE p.user_id=a.holder_user_id AND char_length(trim(p.full_name))>=2)
  THEN RETURN jsonb_build_object('ok',true,'status','pendiente','reason','holder_not_linked'); END IF;
  facts:=public.loyalty_booking_facts(_booking_id,_environment);
  reason:=coalesce(facts->>'baseReason',facts->>'economicReason');
  IF reason IS NOT NULL THEN RETURN jsonb_build_object('ok',true,'status','pendiente','reason',reason); END IF;
  INSERT INTO public.loyalty_ledger(holder_user_id,contact_id,booking_id,kind,points,reason,actor_id,environment,uniqueness_key)
  VALUES(a.holder_user_id,a.contact_id,a.booking_id,'abono_asistencia',10,'Asistencia confirmada y reserva liquidada',_admin_id,a.environment,'abono:'||a.booking_id::text)
  ON CONFLICT (uniqueness_key) DO NOTHING RETURNING id INTO entry_id;
  IF entry_id IS NULL THEN
    SELECT l.id INTO entry_id FROM public.loyalty_ledger l WHERE l.uniqueness_key='abono:'||a.booking_id::text AND l.holder_user_id=a.holder_user_id;
    IF entry_id IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','credit_conflict'); END IF;
  END IF;
  RETURN jsonb_build_object('ok',true,'status','acreditado','points',10,'entryId',entry_id,'reused',false,'balance',public.loyalty_available_balance(a.holder_user_id,_environment));
END $$;

CREATE OR REPLACE FUNCTION public.admin_reverse_loyalty_credit(_credit_entry_id uuid,_reason_code text,_reason text,_total_refund_confirmed boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE admin uuid:=auth.uid(); credit public.loyalty_ledger; existing_id uuid; note text:=trim(coalesce(_reason,'')); event_status text; booking_status text;
BEGIN
  IF admin IS NULL OR NOT public.has_role(admin,'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF _reason_code NOT IN ('cancelacion_reserva','cancelacion_salida','devolucion_total','correccion') OR char_length(note)<8 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_reversal'); END IF;
  SELECT * INTO credit FROM public.loyalty_ledger WHERE id=_credit_entry_id AND kind='abono_asistencia';
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','credit_not_found'); END IF;
  SELECT b.status,e.status INTO booking_status,event_status FROM public.bookings b
    LEFT JOIN public.activity_event_bookings eb ON eb.booking_id=b.id LEFT JOIN public.activity_events e ON e.id=coalesce(eb.event_id,b.event_id)
    WHERE b.id=credit.booking_id;
  IF _reason_code='cancelacion_reserva' AND booking_status<>'cancelada' THEN RETURN jsonb_build_object('ok',false,'reason','booking_not_cancelled'); END IF;
  IF _reason_code='cancelacion_salida' AND event_status IS DISTINCT FROM 'cancelada' THEN RETURN jsonb_build_object('ok',false,'reason','event_not_cancelled'); END IF;
  IF _reason_code='devolucion_total' AND NOT coalesce(_total_refund_confirmed,false) THEN RETURN jsonb_build_object('ok',false,'reason','refund_confirmation_required'); END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(credit.holder_user_id::text,4104));
  SELECT r.id INTO existing_id FROM public.loyalty_ledger r WHERE r.kind='anulacion_abono' AND r.related_entry_id=credit.id;
  IF existing_id IS NOT NULL THEN RETURN jsonb_build_object('ok',true,'reused',true,'entryId',existing_id,'balance',public.loyalty_available_balance(credit.holder_user_id,credit.environment)); END IF;
  INSERT INTO public.loyalty_ledger(holder_user_id,contact_id,booking_id,kind,points,reason,actor_id,environment,uniqueness_key,related_entry_id)
  VALUES(credit.holder_user_id,credit.contact_id,credit.booking_id,'anulacion_abono',-credit.points,_reason_code||': '||note,admin,credit.environment,'anulacion:'||credit.id::text,credit.id)
  RETURNING id INTO existing_id;
  RETURN jsonb_build_object('ok',true,'reused',false,'entryId',existing_id,'balance',public.loyalty_available_balance(credit.holder_user_id,credit.environment));
END $$;

CREATE OR REPLACE FUNCTION public.admin_adjust_loyalty(_contact_id uuid,_points integer,_reason text,_environment text,_operation_key uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE admin uuid:=auth.uid(); holder uuid; note text:=trim(coalesce(_reason,'')); key text;
 existing_id uuid; existing_holder uuid; existing_points integer; existing_environment text; new_balance integer;
BEGIN
  IF admin IS NULL OR NOT public.has_role(admin,'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF _environment NOT IN ('sandbox','live') OR _points=0 OR abs(_points)>1000 OR char_length(note)<8 OR _operation_key IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','invalid_adjustment'); END IF;
  SELECT l.user_id INTO holder FROM public.customer_contact_links l WHERE l.contact_id=_contact_id AND l.revoked_at IS NULL;
  IF holder IS NULL OR NOT public.customer_email_verified(holder) OR NOT EXISTS(SELECT 1 FROM public.customer_profiles p WHERE p.user_id=holder AND char_length(trim(p.full_name))>=2) THEN RETURN jsonb_build_object('ok',false,'reason','holder_not_linked'); END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(holder::text,4104));
  key:='ajuste:'||_operation_key::text;
  SELECT l.id,l.holder_user_id,l.points,l.environment INTO existing_id,existing_holder,existing_points,existing_environment FROM public.loyalty_ledger l WHERE l.uniqueness_key=key;
  IF existing_id IS NOT NULL THEN
    IF existing_holder=holder AND existing_points=_points AND existing_environment=_environment THEN RETURN jsonb_build_object('ok',true,'reused',true,'entryId',existing_id,'balance',public.loyalty_available_balance(holder,_environment)); END IF;
    RETURN jsonb_build_object('ok',false,'reason','idempotency_conflict');
  END IF;
  new_balance:=public.loyalty_available_balance(holder,_environment)+_points;
  IF new_balance<0 THEN RETURN jsonb_build_object('ok',false,'reason','insufficient_balance'); END IF;
  INSERT INTO public.loyalty_ledger(holder_user_id,contact_id,kind,points,reason,actor_id,environment,uniqueness_key)
  VALUES(holder,_contact_id,'ajuste',_points,note,admin,_environment,key) RETURNING id INTO existing_id;
  RETURN jsonb_build_object('ok',true,'reused',false,'entryId',existing_id,'balance',public.loyalty_available_balance(holder,_environment));
END $$;

CREATE OR REPLACE FUNCTION public.admin_get_contact_loyalty(_contact_id uuid,_environment text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE admin uuid:=auth.uid(); holder uuid; profile_ok boolean; entries jsonb; rows jsonb:='[]'::jsonb;
 b public.bookings; a public.loyalty_attendances; credit public.loyalty_ledger; facts jsonb; reversed boolean; invalid boolean; state text; reason text;
BEGIN
  IF admin IS NULL OR NOT public.has_role(admin,'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF _environment NOT IN ('sandbox','live') THEN RETURN jsonb_build_object('ok',false,'reason','invalid_environment'); END IF;
  SELECT l.user_id INTO holder FROM public.customer_contact_links l WHERE l.contact_id=_contact_id AND l.revoked_at IS NULL;
  IF holder IS NULL THEN RETURN jsonb_build_object('ok',true,'linked',false,'profileVerified',false,'balance',0,'entries','[]'::jsonb,'bookings','[]'::jsonb,'environment',_environment); END IF;
  profile_ok:=public.customer_email_verified(holder) AND EXISTS(SELECT 1 FROM public.customer_profiles p WHERE p.user_id=holder AND char_length(trim(p.full_name))>=2);
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',l.id,'kind',l.kind,'points',l.points,'occurredAt',l.occurred_at,
    'reason',l.reason,'bookingId',l.booking_id,'activity',booking_row.activity,'environment',l.environment,'relatedEntryId',l.related_entry_id,
    'reversed',EXISTS(SELECT 1 FROM public.loyalty_ledger r WHERE r.kind='anulacion_abono' AND r.related_entry_id=l.id),
    'invalid',public.loyalty_credit_invalid(l.id)) ORDER BY l.occurred_at DESC,l.id DESC),'[]'::jsonb)
  INTO entries FROM public.loyalty_ledger l LEFT JOIN public.bookings booking_row ON booking_row.id=l.booking_id WHERE l.holder_user_id=holder AND l.environment=_environment;
  FOR b IN SELECT * FROM public.bookings WHERE contact_id=_contact_id ORDER BY created_at DESC,id DESC LOOP
    facts:=public.loyalty_booking_facts(b.id,_environment);
    SELECT * INTO a FROM public.loyalty_attendances WHERE booking_id=b.id AND environment=_environment;
    SELECT * INTO credit FROM public.loyalty_ledger WHERE booking_id=b.id AND environment=_environment AND holder_user_id=holder AND kind='abono_asistencia';
    reversed:=credit.id IS NOT NULL AND EXISTS(SELECT 1 FROM public.loyalty_ledger r WHERE r.kind='anulacion_abono' AND r.related_entry_id=credit.id);
    invalid:=credit.id IS NOT NULL AND public.loyalty_credit_invalid(credit.id);
    reason:=coalesce(facts->>'baseReason',facts->>'economicReason');
    IF credit.id IS NOT NULL THEN state:=CASE WHEN reversed THEN 'anulada' WHEN invalid THEN 'cancelacion_pendiente' ELSE 'acreditada' END;
    ELSIF a.booking_id IS NOT NULL THEN state:='pendiente';
    ELSIF facts->>'baseReason' IS NOT NULL THEN state:='no_elegible';
    ELSIF facts->>'economicReason' IS NULL THEN state:='elegible'; ELSE state:='pendiente'; END IF;
    rows:=rows||jsonb_build_array(jsonb_build_object('id',b.id,'activity',b.activity,'date',facts->'date','status',b.status,
      'summary',facts->'summary','state',state,'reason',reason,'attendanceConfirmedAt',a.attended_confirmed_at,
      'creditEntryId',credit.id,'creditReversed',reversed,'creditInvalid',invalid,
      'canConfirm',profile_ok AND a.booking_id IS NULL AND facts->>'baseReason' IS NULL,
      'canReconcile',profile_ok AND a.booking_id IS NOT NULL AND a.holder_user_id=holder AND credit.id IS NULL AND reason IS NULL,
      'canReverse',credit.id IS NOT NULL AND NOT reversed));
  END LOOP;
  RETURN jsonb_build_object('ok',true,'linked',true,'profileVerified',profile_ok,'balance',public.loyalty_available_balance(holder,_environment),
    'entries',entries,'bookings',rows,'environment',_environment);
END $$;
REVOKE ALL ON FUNCTION public.admin_get_contact_loyalty(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_get_contact_loyalty(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_loyalty(_environment text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); holder_link uuid; profile_ok boolean; balance integer; entries jsonb; repeat_activity text;
BEGIN
  IF uid IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','not_authenticated'); END IF;
  IF _environment NOT IN ('sandbox','live') THEN RETURN jsonb_build_object('ok',false,'reason','invalid_environment'); END IF;
  IF NOT public.customer_email_verified(uid) THEN RETURN jsonb_build_object('ok',false,'reason','email_unverified'); END IF;
  SELECT l.id INTO holder_link FROM public.customer_contact_links l WHERE l.user_id=uid AND l.revoked_at IS NULL;
  profile_ok:=EXISTS(SELECT 1 FROM public.customer_profiles p WHERE p.user_id=uid AND char_length(trim(p.full_name))>=2);
  IF holder_link IS NULL OR NOT profile_ok THEN RETURN jsonb_build_object('ok',true,'linked',false,'balance',0,'progress',0,'remaining',30,'rewardCents',500,'entries','[]'::jsonb,'repeatActivity',null); END IF;
  balance:=public.loyalty_available_balance(uid,_environment);
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',l.id,'kind',l.kind,'points',l.points,'occurredAt',l.occurred_at,
    'activity',b.activity,'environment',l.environment,
    'reversed',EXISTS(SELECT 1 FROM public.loyalty_ledger r WHERE r.kind='anulacion_abono' AND r.related_entry_id=l.id),
    'invalid',public.loyalty_credit_invalid(l.id)) ORDER BY l.occurred_at DESC,l.id DESC),'[]'::jsonb)
  INTO entries FROM public.loyalty_ledger l LEFT JOIN public.bookings b ON b.id=l.booking_id WHERE l.holder_user_id=uid AND l.environment=_environment;
  SELECT b.activity INTO repeat_activity FROM public.loyalty_ledger l JOIN public.bookings b ON b.id=l.booking_id
  WHERE l.holder_user_id=uid AND l.environment=_environment AND l.kind='abono_asistencia' AND NOT public.loyalty_credit_invalid(l.id)
    AND NOT EXISTS(SELECT 1 FROM public.loyalty_ledger r WHERE r.kind='anulacion_abono' AND r.related_entry_id=l.id)
  ORDER BY l.occurred_at DESC,l.id DESC LIMIT 1;
  RETURN jsonb_build_object('ok',true,'linked',true,'balance',balance,'progress',least(greatest(balance,0),30),
    'remaining',greatest(30-balance,0),'rewardCents',500,'entries',entries,'repeatActivity',repeat_activity);
END $$;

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
    IF existing_holder=holder THEN RETURN jsonb_build_object('ok',true,'reused',true,'entryId',existing_id,'balance',public.loyalty_available_balance(holder,_environment)); END IF;
    RETURN jsonb_build_object('ok',false,'reason','cross_holder_redemption');
  END IF;
  balance:=public.loyalty_available_balance(holder,_environment);
  IF balance<30 THEN RETURN jsonb_build_object('ok',false,'reason','insufficient_balance','balance',balance); END IF;
  INSERT INTO public.loyalty_ledger(holder_user_id,contact_id,booking_id,kind,points,reason,actor_id,environment,uniqueness_key)
  VALUES(holder,_contact_id,b.id,'canje',-30,note,admin,_environment,'canje:'||b.id::text) RETURNING id INTO existing_id;
  RETURN jsonb_build_object('ok',true,'reused',false,'entryId',existing_id,'points',-30,'benefitCents',500,'balance',public.loyalty_available_balance(holder,_environment));
END $$;
REVOKE ALL ON FUNCTION public.admin_redeem_loyalty(uuid,uuid,text,text,boolean,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_redeem_loyalty(uuid,uuid,text,text,boolean,boolean) TO authenticated;