CREATE TABLE public.loyalty_attendances (
  booking_id uuid PRIMARY KEY REFERENCES public.bookings(id) ON DELETE RESTRICT,
  contact_id uuid NOT NULL REFERENCES public.contact_submissions(id) ON DELETE RESTRICT,
  holder_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  environment text NOT NULL CHECK (environment IN ('sandbox','live')),
  attended_confirmed_at timestamptz NOT NULL DEFAULT now(),
  attended_confirmed_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  incidents_reviewed boolean NOT NULL CHECK (incidents_reviewed)
);
GRANT ALL ON public.loyalty_attendances TO service_role;
REVOKE ALL ON public.loyalty_attendances FROM PUBLIC, anon, authenticated;
ALTER TABLE public.loyalty_attendances ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.loyalty_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  holder_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  contact_id uuid NOT NULL REFERENCES public.contact_submissions(id) ON DELETE RESTRICT,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE RESTRICT,
  kind text NOT NULL CHECK (kind IN ('abono_asistencia','anulacion_abono','ajuste','canje')),
  points integer NOT NULL CHECK (points <> 0 AND abs(points) <= 1000),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  reason text NOT NULL CHECK (char_length(trim(reason)) BETWEEN 3 AND 500),
  actor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  environment text NOT NULL CHECK (environment IN ('sandbox','live')),
  uniqueness_key text NOT NULL UNIQUE,
  related_entry_id uuid REFERENCES public.loyalty_ledger(id) ON DELETE RESTRICT,
  CONSTRAINT loyalty_ledger_shape CHECK (
    (kind='abono_asistencia' AND points=10 AND booking_id IS NOT NULL AND related_entry_id IS NULL) OR
    (kind='anulacion_abono' AND points<0 AND related_entry_id IS NOT NULL) OR
    (kind='canje' AND points=-30 AND booking_id IS NOT NULL AND related_entry_id IS NULL) OR
    (kind='ajuste' AND related_entry_id IS NULL)
  )
);
CREATE UNIQUE INDEX loyalty_one_reversal_per_credit ON public.loyalty_ledger(related_entry_id) WHERE kind='anulacion_abono';
CREATE INDEX loyalty_ledger_holder_history ON public.loyalty_ledger(holder_user_id,occurred_at DESC,id DESC);
CREATE INDEX loyalty_ledger_booking ON public.loyalty_ledger(booking_id) WHERE booking_id IS NOT NULL;
GRANT ALL ON public.loyalty_ledger TO service_role;
REVOKE ALL ON public.loyalty_ledger FROM PUBLIC, anon, authenticated;
ALTER TABLE public.loyalty_ledger ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.protect_loyalty_ledger() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  RAISE EXCEPTION 'immutable_loyalty_ledger';
END $$;
REVOKE ALL ON FUNCTION public.protect_loyalty_ledger() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.protect_loyalty_ledger() TO service_role;
CREATE TRIGGER loyalty_ledger_immutable BEFORE UPDATE OR DELETE ON public.loyalty_ledger
FOR EACH ROW EXECUTE FUNCTION public.protect_loyalty_ledger();

CREATE FUNCTION public.loyalty_booking_facts(_booking_id uuid,_environment text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE b public.bookings; e public.activity_events; eb public.activity_event_bookings; summary jsonb;
 base_reason text; economic_reason text; date_value text;
BEGIN
  IF _environment NOT IN ('sandbox','live') THEN RAISE EXCEPTION 'invalid_environment'; END IF;
  SELECT * INTO b FROM public.bookings WHERE id=_booking_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('baseReason','not_found','economicReason','not_found'); END IF;
  SELECT * INTO eb FROM public.activity_event_bookings WHERE booking_id=b.id;
  IF eb.id IS NOT NULL THEN SELECT * INTO e FROM public.activity_events WHERE id=eb.event_id;
  ELSIF b.event_id IS NOT NULL THEN SELECT * INTO e FROM public.activity_events WHERE id=b.event_id; END IF;
  date_value:=coalesce(to_char(e.starts_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),b.preferred_date::text);
  IF b.status='cancelada' THEN base_reason:='booking_cancelled';
  ELSIF b.status<>'confirmada' THEN base_reason:='booking_not_confirmed';
  ELSIF e.status='cancelada' THEN base_reason:='event_cancelled';
  ELSIF eb.id IS NOT NULL AND eb.state<>'confirmada' THEN base_reason:='seats_not_confirmed';
  ELSIF b.event_id IS NOT NULL AND eb.id IS NULL THEN base_reason:='seats_not_confirmed';
  ELSIF e.id IS NOT NULL AND e.starts_at>now() THEN base_reason:='date_not_reached';
  ELSIF e.id IS NULL AND b.preferred_date IS NULL THEN base_reason:='date_unconfirmed';
  ELSIF e.id IS NULL AND b.preferred_date>(now() AT TIME ZONE 'Europe/Madrid')::date THEN base_reason:='date_not_reached';
  END IF;
  summary:=public.booking_payment_summary(b.id,_environment);
  IF NOT coalesce((summary->>'priceReliable')::boolean,false) THEN economic_reason:='price_unconfirmed';
  ELSIF coalesce((summary->>'reviewRequired')::boolean,false) OR summary->>'economicState'='revisar' THEN economic_reason:='review_required';
  ELSIF (summary->>'totalCents') IS NULL OR (summary->>'totalCents')::bigint<=0 THEN economic_reason:='invalid_total';
  ELSIF (summary->>'balanceCents') IS NULL THEN economic_reason:='review_required';
  ELSIF (summary->>'balanceCents')::bigint>0 THEN economic_reason:='payment_pending';
  ELSIF (summary->>'balanceCents')::bigint<0 THEN economic_reason:='review_required';
  END IF;
  RETURN jsonb_build_object('bookingId',b.id,'activity',b.activity,'date',date_value,'status',b.status,
    'baseReason',base_reason,'economicReason',economic_reason,'summary',summary,'eventId',e.id);
END $$;
REVOKE ALL ON FUNCTION public.loyalty_booking_facts(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.loyalty_booking_facts(uuid,text) TO service_role;

CREATE FUNCTION public.loyalty_credit_invalid(_entry_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS(
    SELECT 1 FROM public.loyalty_ledger l JOIN public.bookings b ON b.id=l.booking_id
    LEFT JOIN public.activity_event_bookings eb ON eb.booking_id=b.id
    LEFT JOIN public.activity_events e ON e.id=coalesce(eb.event_id,b.event_id)
    WHERE l.id=_entry_id AND l.kind='abono_asistencia' AND (b.status='cancelada' OR e.status='cancelada'));
$$;
REVOKE ALL ON FUNCTION public.loyalty_credit_invalid(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.loyalty_credit_invalid(uuid) TO service_role;

CREATE FUNCTION public.loyalty_available_balance(_holder_user_id uuid) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT coalesce((SELECT sum(points)::integer FROM public.loyalty_ledger WHERE holder_user_id=_holder_user_id),0)
   - coalesce((SELECT sum(l.points)::integer FROM public.loyalty_ledger l
      WHERE l.holder_user_id=_holder_user_id AND l.kind='abono_asistencia' AND public.loyalty_credit_invalid(l.id)
        AND NOT EXISTS(SELECT 1 FROM public.loyalty_ledger r WHERE r.kind='anulacion_abono' AND r.related_entry_id=l.id)),0);
$$;
REVOKE ALL ON FUNCTION public.loyalty_available_balance(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.loyalty_available_balance(uuid) TO service_role;

CREATE FUNCTION public.loyalty_credit_attended(_booking_id uuid,_environment text,_admin_id uuid) RETURNS jsonb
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
    RETURN jsonb_build_object('ok',true,'status','acreditado','points',10,'entryId',entry_id,'reused',true,'balance',public.loyalty_available_balance(a.holder_user_id));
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
  RETURN jsonb_build_object('ok',true,'status','acreditado','points',10,'entryId',entry_id,'reused',false,'balance',public.loyalty_available_balance(a.holder_user_id));
END $$;
REVOKE ALL ON FUNCTION public.loyalty_credit_attended(uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.loyalty_credit_attended(uuid,text,uuid) TO service_role;

CREATE FUNCTION public.admin_confirm_loyalty_attendance(_booking_id uuid,_environment text,_attended boolean,_incidents_reviewed boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE admin uuid:=auth.uid(); b public.bookings; a public.loyalty_attendances; facts jsonb; holder uuid;
BEGIN
  IF admin IS NULL OR NOT public.has_role(admin,'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF _environment NOT IN ('sandbox','live') THEN RETURN jsonb_build_object('ok',false,'reason','invalid_environment'); END IF;
  IF NOT coalesce(_attended,false) OR NOT coalesce(_incidents_reviewed,false) THEN RETURN jsonb_build_object('ok',false,'reason','explicit_confirmation_required'); END IF;
  SELECT * INTO b FROM public.bookings WHERE id=_booking_id FOR UPDATE;
  IF NOT FOUND OR b.contact_id IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','not_available'); END IF;
  SELECT l.user_id INTO holder FROM public.customer_contact_links l WHERE l.contact_id=b.contact_id AND l.revoked_at IS NULL;
  IF holder IS NULL OR NOT public.customer_email_verified(holder)
    OR NOT EXISTS(SELECT 1 FROM public.customer_profiles p WHERE p.user_id=holder AND char_length(trim(p.full_name))>=2)
  THEN RETURN jsonb_build_object('ok',false,'reason','holder_not_linked'); END IF;
  SELECT * INTO a FROM public.loyalty_attendances WHERE booking_id=b.id;
  IF a.booking_id IS NOT NULL AND (a.holder_user_id<>holder OR a.environment<>_environment) THEN RETURN jsonb_build_object('ok',false,'reason','attendance_conflict'); END IF;
  facts:=public.loyalty_booking_facts(b.id,_environment);
  IF a.booking_id IS NULL AND facts->>'baseReason' IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'reason',facts->>'baseReason'); END IF;
  IF a.booking_id IS NULL THEN
    INSERT INTO public.loyalty_attendances(booking_id,contact_id,holder_user_id,environment,attended_confirmed_by,incidents_reviewed)
    VALUES(b.id,b.contact_id,holder,_environment,admin,true);
  END IF;
  RETURN public.loyalty_credit_attended(b.id,_environment,admin);
END $$;
REVOKE ALL ON FUNCTION public.admin_confirm_loyalty_attendance(uuid,text,boolean,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_confirm_loyalty_attendance(uuid,text,boolean,boolean) TO authenticated;

CREATE FUNCTION public.admin_reconcile_loyalty_credit(_booking_id uuid,_environment text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE admin uuid:=auth.uid();
BEGIN
  IF admin IS NULL OR NOT public.has_role(admin,'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF _environment NOT IN ('sandbox','live') THEN RETURN jsonb_build_object('ok',false,'reason','invalid_environment'); END IF;
  RETURN public.loyalty_credit_attended(_booking_id,_environment,admin);
END $$;
REVOKE ALL ON FUNCTION public.admin_reconcile_loyalty_credit(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_reconcile_loyalty_credit(uuid,text) TO authenticated;

CREATE FUNCTION public.admin_get_contact_loyalty(_contact_id uuid,_environment text) RETURNS jsonb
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
    'reason',l.reason,'bookingId',l.booking_id,'activity',b.activity,'environment',l.environment,'relatedEntryId',l.related_entry_id,
    'reversed',EXISTS(SELECT 1 FROM public.loyalty_ledger r WHERE r.kind='anulacion_abono' AND r.related_entry_id=l.id),
    'invalid',public.loyalty_credit_invalid(l.id)) ORDER BY l.occurred_at DESC,l.id DESC),'[]'::jsonb)
  INTO entries FROM public.loyalty_ledger l LEFT JOIN public.bookings b ON b.id=l.booking_id WHERE l.holder_user_id=holder;
  FOR b IN SELECT * FROM public.bookings WHERE contact_id=_contact_id ORDER BY created_at DESC,id DESC LOOP
    facts:=public.loyalty_booking_facts(b.id,_environment);
    SELECT * INTO a FROM public.loyalty_attendances WHERE booking_id=b.id;
    SELECT * INTO credit FROM public.loyalty_ledger WHERE booking_id=b.id AND kind='abono_asistencia';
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
  RETURN jsonb_build_object('ok',true,'linked',true,'profileVerified',profile_ok,'balance',public.loyalty_available_balance(holder),
    'entries',entries,'bookings',rows,'environment',_environment);
END $$;
REVOKE ALL ON FUNCTION public.admin_get_contact_loyalty(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_get_contact_loyalty(uuid,text) TO authenticated;

CREATE FUNCTION public.admin_reverse_loyalty_credit(_credit_entry_id uuid,_reason_code text,_reason text,_total_refund_confirmed boolean) RETURNS jsonb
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
  IF existing_id IS NOT NULL THEN RETURN jsonb_build_object('ok',true,'reused',true,'entryId',existing_id,'balance',public.loyalty_available_balance(credit.holder_user_id)); END IF;
  INSERT INTO public.loyalty_ledger(holder_user_id,contact_id,booking_id,kind,points,reason,actor_id,environment,uniqueness_key,related_entry_id)
  VALUES(credit.holder_user_id,credit.contact_id,credit.booking_id,'anulacion_abono',-credit.points,_reason_code||': '||note,admin,credit.environment,'anulacion:'||credit.id::text,credit.id)
  RETURNING id INTO existing_id;
  RETURN jsonb_build_object('ok',true,'reused',false,'entryId',existing_id,'balance',public.loyalty_available_balance(credit.holder_user_id));
END $$;
REVOKE ALL ON FUNCTION public.admin_reverse_loyalty_credit(uuid,text,text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_reverse_loyalty_credit(uuid,text,text,boolean) TO authenticated;

CREATE FUNCTION public.admin_adjust_loyalty(_contact_id uuid,_points integer,_reason text,_environment text,_operation_key uuid) RETURNS jsonb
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
    IF existing_holder=holder AND existing_points=_points AND existing_environment=_environment THEN RETURN jsonb_build_object('ok',true,'reused',true,'entryId',existing_id,'balance',public.loyalty_available_balance(holder)); END IF;
    RETURN jsonb_build_object('ok',false,'reason','idempotency_conflict');
  END IF;
  new_balance:=public.loyalty_available_balance(holder)+_points;
  IF new_balance<0 THEN RETURN jsonb_build_object('ok',false,'reason','insufficient_balance'); END IF;
  INSERT INTO public.loyalty_ledger(holder_user_id,contact_id,kind,points,reason,actor_id,environment,uniqueness_key)
  VALUES(holder,_contact_id,'ajuste',_points,note,admin,_environment,key) RETURNING id INTO existing_id;
  RETURN jsonb_build_object('ok',true,'reused',false,'entryId',existing_id,'balance',public.loyalty_available_balance(holder));
END $$;
REVOKE ALL ON FUNCTION public.admin_adjust_loyalty(uuid,integer,text,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_adjust_loyalty(uuid,integer,text,text,uuid) TO authenticated;

CREATE FUNCTION public.admin_redeem_loyalty(_contact_id uuid,_booking_id uuid,_environment text,_reason text,_benefit_granted boolean,_margin_no_stack_confirmed boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE admin uuid:=auth.uid(); holder uuid; b public.bookings; note text:=trim(coalesce(_reason,''));
 existing_id uuid; existing_holder uuid; existing_environment text; balance integer;
BEGIN
  IF admin IS NULL OR NOT public.has_role(admin,'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
  IF _environment NOT IN ('sandbox','live') OR char_length(note)<8 OR NOT coalesce(_benefit_granted,false) OR NOT coalesce(_margin_no_stack_confirmed,false) THEN RETURN jsonb_build_object('ok',false,'reason','explicit_benefit_confirmation_required'); END IF;
  SELECT * INTO b FROM public.bookings WHERE id=_booking_id FOR UPDATE;
  IF NOT FOUND OR b.contact_id IS DISTINCT FROM _contact_id THEN RETURN jsonb_build_object('ok',false,'reason','cross_holder_redemption'); END IF;
  SELECT l.user_id INTO holder FROM public.customer_contact_links l WHERE l.contact_id=_contact_id AND l.revoked_at IS NULL;
  IF holder IS NULL OR NOT public.customer_email_verified(holder) OR NOT EXISTS(SELECT 1 FROM public.customer_profiles p WHERE p.user_id=holder AND char_length(trim(p.full_name))>=2) THEN RETURN jsonb_build_object('ok',false,'reason','holder_not_linked'); END IF;
  IF b.status<>'confirmada' THEN RETURN jsonb_build_object('ok',false,'reason','target_not_confirmed'); END IF;
  IF EXISTS(SELECT 1 FROM public.loyalty_ledger l WHERE l.booking_id=b.id AND l.kind='abono_asistencia') THEN RETURN jsonb_build_object('ok',false,'reason','same_booking_redemption'); END IF;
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

CREATE FUNCTION public.get_my_loyalty(_environment text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); holder_link uuid; profile_ok boolean; balance integer; entries jsonb; repeat_activity text;
BEGIN
  IF uid IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','not_authenticated'); END IF;
  IF _environment NOT IN ('sandbox','live') THEN RETURN jsonb_build_object('ok',false,'reason','invalid_environment'); END IF;
  IF NOT public.customer_email_verified(uid) THEN RETURN jsonb_build_object('ok',false,'reason','email_unverified'); END IF;
  SELECT l.id INTO holder_link FROM public.customer_contact_links l WHERE l.user_id=uid AND l.revoked_at IS NULL;
  profile_ok:=EXISTS(SELECT 1 FROM public.customer_profiles p WHERE p.user_id=uid AND char_length(trim(p.full_name))>=2);
  IF holder_link IS NULL OR NOT profile_ok THEN RETURN jsonb_build_object('ok',true,'linked',false,'balance',0,'progress',0,'remaining',30,'rewardCents',500,'entries','[]'::jsonb,'repeatActivity',null); END IF;
  balance:=public.loyalty_available_balance(uid);
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',l.id,'kind',l.kind,'points',l.points,'occurredAt',l.occurred_at,
    'activity',b.activity,'environment',l.environment,
    'reversed',EXISTS(SELECT 1 FROM public.loyalty_ledger r WHERE r.kind='anulacion_abono' AND r.related_entry_id=l.id),
    'invalid',public.loyalty_credit_invalid(l.id)) ORDER BY l.occurred_at DESC,l.id DESC),'[]'::jsonb)
  INTO entries FROM public.loyalty_ledger l LEFT JOIN public.bookings b ON b.id=l.booking_id WHERE l.holder_user_id=uid;
  SELECT b.activity INTO repeat_activity FROM public.loyalty_ledger l JOIN public.bookings b ON b.id=l.booking_id
  WHERE l.holder_user_id=uid AND l.kind='abono_asistencia' AND NOT public.loyalty_credit_invalid(l.id)
    AND NOT EXISTS(SELECT 1 FROM public.loyalty_ledger r WHERE r.kind='anulacion_abono' AND r.related_entry_id=l.id)
  ORDER BY l.occurred_at DESC,l.id DESC LIMIT 1;
  RETURN jsonb_build_object('ok',true,'linked',true,'balance',balance,'progress',least(greatest(balance,0),30),
    'remaining',greatest(30-balance,0),'rewardCents',500,'entries',entries,'repeatActivity',repeat_activity);
END $$;
REVOKE ALL ON FUNCTION public.get_my_loyalty(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_my_loyalty(text) TO authenticated;
