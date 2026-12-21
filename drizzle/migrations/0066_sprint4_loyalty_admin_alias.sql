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
  INTO entries FROM public.loyalty_ledger l LEFT JOIN public.bookings booking_row ON booking_row.id=l.booking_id WHERE l.holder_user_id=holder;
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