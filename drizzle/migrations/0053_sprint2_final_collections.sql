ALTER TABLE public.payment_requests
 ADD COLUMN IF NOT EXISTS collection_final boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS payment_channel text NOT NULL DEFAULT 'stripe',
 ADD COLUMN IF NOT EXISTS external_key uuid,
 ADD COLUMN IF NOT EXISTS received_by uuid,
 ADD COLUMN IF NOT EXISTS receipt_origin text;
ALTER TABLE public.payment_requests ADD CONSTRAINT payment_channel_valid CHECK(payment_channel IN ('stripe','bizum','efectivo'));
CREATE UNIQUE INDEX payment_external_idempotency ON public.payment_requests(booking_id, environment, external_key) WHERE external_key IS NOT NULL;
COMMENT ON COLUMN public.payment_requests.collection_final IS 'Cobro posterior a confirmación; nunca confirma fecha, plazas ni solicita dossier.';

CREATE OR REPLACE FUNCTION public.final_collection_reason(_booking_id uuid, _environment text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b public.bookings; s jsonb; seat text;
BEGIN
 IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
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

CREATE OR REPLACE FUNCTION public.prepare_final_collection(_booking_id uuid,_environment text,_admin_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b public.bookings; s jsonb; r text; pr public.payment_requests;
BEGIN
 IF NOT coalesce(public.has_role(_admin_user_id,'admin'),false) THEN RAISE EXCEPTION 'not_authorized'; END IF;
 SELECT * INTO b FROM public.bookings WHERE id=_booking_id FOR UPDATE;
 r:=public.final_collection_reason(_booking_id,_environment);
 IF r IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'reason',r); END IF;
 s:=public.booking_payment_summary(b.id,_environment);
 IF (s->>'balanceCents')::bigint<50 THEN RETURN jsonb_build_object('ok',false,'reason','stripe_minimum'); END IF;
 -- Every pending link is checked, including stale links and unresolved sessions.
 FOR pr IN SELECT * FROM public.payment_requests WHERE booking_id=b.id AND environment=_environment AND status='pendiente' AND retired_at IS NULL ORDER BY created_at,id FOR UPDATE LOOP
  r:=public.payment_request_block_reason(pr.id);
  IF pr.collection_final AND pr.amount_cents=(s->>'balanceCents')::integer AND r IS NULL THEN
   RETURN jsonb_build_object('ok',true,'reused',true,'request',to_jsonb(pr),'summary',s);
  END IF;
  RETURN jsonb_build_object('ok',false,'reason',CASE WHEN pr.stripe_session_id IS NOT NULL OR pr.checkout_created_at IS NOT NULL THEN 'checkout_review_required' ELSE 'existing_pending' END);
 END LOOP;
 INSERT INTO public.payment_requests(booking_id,amount_cents,total_cents,kind,purpose,concept,environment,collection_final)
 VALUES(b.id,(s->>'balanceCents')::integer,(s->>'grossCents')::integer,'manual','generic',CASE WHEN (s->>'paidCents')::bigint>0 THEN 'Saldo · ' ELSE 'Total · ' END||b.activity,_environment,true) RETURNING * INTO pr;
 RETURN jsonb_build_object('ok',true,'reused',false,'request',to_jsonb(pr),'summary',s);
END $$;
REVOKE ALL ON FUNCTION public.prepare_final_collection(uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_final_collection(uuid,text,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.record_external_collection(_booking_id uuid,_environment text,_channel text,_amount_cents integer,_received_at timestamptz,_reference text,_key uuid,_admin_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b public.bookings; pr public.payment_requests; s jsonb; r text; other_paid boolean;
BEGIN
 IF NOT coalesce(public.has_role(_admin_user_id,'admin'),false) THEN RAISE EXCEPTION 'not_authorized'; END IF;
 IF _key IS NULL OR _channel IS NULL OR _channel NOT IN ('bizum','efectivo') OR _amount_cents IS NULL OR _amount_cents<1 OR _amount_cents>2000000 OR _received_at IS NULL OR _received_at>now()+interval '5 minutes' OR _received_at<now()-interval '10 years' OR length(coalesce(_reference,''))>160 THEN RETURN jsonb_build_object('ok',false,'reason','invalid_parameters'); END IF;
 SELECT * INTO b FROM public.bookings WHERE id=_booking_id FOR UPDATE;
 SELECT * INTO pr FROM public.payment_requests WHERE booking_id=_booking_id AND environment=_environment AND external_key=_key;
 IF FOUND THEN
  IF pr.amount_cents IS DISTINCT FROM _amount_cents OR pr.payment_channel IS DISTINCT FROM _channel OR pr.payment_reference IS DISTINCT FROM nullif(_reference,'') OR pr.paid_at IS DISTINCT FROM _received_at THEN RETURN jsonb_build_object('ok',false,'reason','idempotency_conflict'); END IF;
  RETURN jsonb_build_object('ok',true,'reused',true,'request',to_jsonb(pr),'summary',public.booking_payment_summary(b.id,_environment));
 END IF;
 r:=public.final_collection_reason(_booking_id,_environment);
 IF r IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'reason',r); END IF;
 s:=public.booking_payment_summary(b.id,_environment);
 IF _amount_cents>(s->>'balanceCents')::bigint THEN RETURN jsonb_build_object('ok',false,'reason','amount_exceeds_balance'); END IF;
 IF EXISTS(SELECT 1 FROM public.payment_requests WHERE booking_id=b.id AND environment=_environment AND status='pendiente' AND retired_at IS NULL) THEN RETURN jsonb_build_object('ok',false,'reason','existing_pending'); END IF;
 INSERT INTO public.payment_requests(booking_id,amount_cents,total_cents,kind,purpose,concept,environment,collection_final,payment_channel,external_key,received_by,paid_at,payment_reference,status)
 VALUES(b.id,_amount_cents,(s->>'grossCents')::integer,'manual','generic','Abono · '||b.activity,_environment,true,_channel,_key,_admin_user_id,_received_at,nullif(_reference,''),'pagado') RETURNING * INTO pr;
 s:=public.booking_payment_summary(b.id,_environment);
 SELECT EXISTS(SELECT 1 FROM public.payment_requests WHERE booking_id=b.id AND status='pagado' AND environment<>_environment) INTO other_paid;
 UPDATE public.bookings SET paid_amount_cents=CASE WHEN other_paid THEN NULL ELSE (s->>'paidCents')::integer END,payment_environment=CASE WHEN other_paid THEN NULL ELSE _environment END,paid_at=coalesce(paid_at,_received_at) WHERE id=b.id;
 RETURN jsonb_build_object('ok',true,'reused',false,'request',to_jsonb(pr),'summary',s);
END $$;
REVOKE ALL ON FUNCTION public.record_external_collection(uuid,text,text,integer,timestamptz,text,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_external_collection(uuid,text,text,integer,timestamptz,text,uuid,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.payment_request_block_reason(_payment_request_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  pr public.payment_requests%ROWTYPE;
  b public.bookings%ROWTYPE;
  c public.contact_submissions%ROWTYPE;
  summary jsonb;
  balance bigint;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  SELECT * INTO pr FROM public.payment_requests WHERE id = _payment_request_id;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF pr.status = 'pagado' THEN RETURN 'already_paid'; END IF;
  IF pr.retired_at IS NOT NULL OR pr.status = 'retirado' THEN RETURN 'retired'; END IF;
  IF pr.status <> 'pendiente' THEN RETURN 'status_not_payable'; END IF;
  IF pr.expires_at <= now() THEN RETURN 'expired'; END IF;

  IF pr.booking_id IS NOT NULL THEN
    SELECT * INTO b FROM public.bookings WHERE id = pr.booking_id;
    IF NOT FOUND THEN RETURN 'booking_not_found'; END IF;
    IF b.status = 'cancelada' THEN RETURN 'booking_cancelled'; END IF;

    IF pr.collection_final THEN
      IF pr.payment_channel <> 'stripe' THEN RETURN 'external_payment'; END IF;
      IF public.final_collection_reason(pr.booking_id,pr.environment) IS NOT NULL THEN RETURN public.final_collection_reason(pr.booking_id,pr.environment); END IF;
      summary:=public.booking_payment_summary(pr.booking_id,pr.environment);
      IF pr.amount_cents IS DISTINCT FROM (summary->>'balanceCents')::integer THEN RETURN 'amount_changed'; END IF;
    END IF;
    IF pr.kind = 'manual' THEN
      IF EXISTS (
        SELECT 1 FROM public.payment_requests other
         WHERE other.booking_id = pr.booking_id
           AND other.environment = pr.environment
           AND other.id <> pr.id
           AND other.status = 'pagado'
           AND other.paid_at IS NOT NULL
           AND other.paid_at >= pr.created_at
      ) THEN
        RETURN 'superseded_by_payment';
      END IF;

      IF EXISTS (
        SELECT 1 FROM public.payment_requests other
         WHERE other.booking_id = pr.booking_id
           AND other.environment = pr.environment
           AND other.id <> pr.id
           AND other.status = 'pendiente'
           AND other.retired_at IS NULL
           AND other.expires_at > now()
           AND (other.created_at, other.id) > (pr.created_at, pr.id)
      ) THEN
        RETURN 'duplicate_pending';
      END IF;

      summary := public.booking_payment_summary(pr.booking_id, pr.environment);
      IF pr.purpose = 'booking_deposit_confirmation'
         AND NOT COALESCE((summary->>'priceReliable')::boolean, false) THEN
        RETURN 'price_unconfirmed';
      END IF;
      IF COALESCE((summary->>'priceReliable')::boolean, false) THEN
        balance := (summary->>'balanceCents')::bigint;
        IF balance <= 0 THEN RETURN 'already_settled'; END IF;
        IF pr.amount_cents > balance THEN RETURN 'amount_exceeds_balance'; END IF;
      END IF;
    END IF;
  ELSIF pr.contact_id IS NOT NULL THEN
    SELECT * INTO c FROM public.contact_submissions WHERE id = pr.contact_id;
    IF NOT FOUND THEN RETURN 'contact_not_found'; END IF;
    IF c.status = 'cancelada' THEN RETURN 'contact_cancelled'; END IF;
  END IF;

  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.confirm_payment_request(
  _token text,
  _session_id text,
  _payment_intent_id text,
  _amount_cents integer,
  _currency text,
  _environment text,
  _payment_status text,
  _livemode boolean,
  _customer_email text DEFAULT NULL,
  _notifications jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  pr public.payment_requests%ROWTYPE;
  updated public.payment_requests%ROWTYPE;
  b public.bookings%ROWTYPE;
  c public.contact_submissions%ROWTYPE;
  duplicate public.payment_requests%ROWTYPE;
  target_exists boolean;
  note jsonb;
  reference text := COALESCE(_payment_intent_id, _session_id);
  result_ids jsonb;
  paid_before bigint := 0;
  paid_after bigint;
  other_environment_paid boolean := false;
  first_payment boolean;
  protected_status boolean := false;
  superseded boolean := false;
  review boolean := false;
  seat_action boolean := false;
  summary jsonb;
BEGIN
  SELECT * INTO pr FROM public.payment_requests WHERE token = _token;
  IF NOT FOUND THEN RETURN jsonb_build_object('applied', false, 'reason', 'not_found'); END IF;

  IF pr.booking_id IS NOT NULL THEN
    SELECT * INTO b FROM public.bookings WHERE id = pr.booking_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'destino_inexistente para payment_request %', pr.id; END IF;
  ELSE
    SELECT * INTO c FROM public.contact_submissions WHERE id = pr.contact_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'destino_inexistente para payment_request %', pr.id; END IF;
  END IF;
  SELECT * INTO pr FROM public.payment_requests WHERE token = _token FOR UPDATE;

  IF pr.payment_channel <> 'stripe' THEN RETURN jsonb_build_object('applied',false,'reason','external_payment'); END IF;
  IF pr.environment IS DISTINCT FROM _environment THEN
    RETURN jsonb_build_object('applied', false, 'reason', 'environment_mismatch');
  END IF;
  IF _livemode IS DISTINCT FROM (_environment = 'live') THEN
    RETURN jsonb_build_object('applied', false, 'reason', 'livemode_mismatch');
  END IF;
  IF _payment_status IS NULL OR _payment_status NOT IN ('paid', 'no_payment_required') THEN
    RETURN jsonb_build_object('applied', false, 'reason', 'payment_status_not_final');
  END IF;
  IF pr.stripe_session_id IS NOT NULL AND pr.stripe_session_id IS DISTINCT FROM _session_id THEN
    RETURN jsonb_build_object('applied', false, 'reason', 'session_mismatch');
  END IF;
  IF lower(pr.currency) IS DISTINCT FROM lower(_currency) THEN
    RETURN jsonb_build_object('applied', false, 'reason', 'currency_mismatch');
  END IF;
  IF _amount_cents IS DISTINCT FROM pr.amount_cents THEN
    RETURN jsonb_build_object('applied', false, 'reason',
      CASE WHEN _amount_cents > pr.amount_cents THEN 'amount_over' ELSE 'amount_under' END);
  END IF;

  IF _payment_intent_id IS NOT NULL THEN
    SELECT * INTO duplicate FROM public.payment_requests
     WHERE stripe_payment_intent_id = _payment_intent_id AND status = 'pagado' AND id <> pr.id
     LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object('applied', false, 'reason', 'duplicate_payment', 'payment_request_id', duplicate.id);
    END IF;
  END IF;

  SELECT COALESCE(sum(amount_cents), 0),
         COALESCE(bool_or(environment <> _environment), false)
    INTO paid_before, other_environment_paid
    FROM public.payment_requests
   WHERE status = 'pagado' AND id <> pr.id
     AND ((pr.booking_id IS NOT NULL AND booking_id = pr.booking_id)
       OR (pr.contact_id IS NOT NULL AND contact_id = pr.contact_id));

  SELECT COALESCE(sum(amount_cents), 0) INTO paid_before
    FROM public.payment_requests
   WHERE status = 'pagado' AND id <> pr.id AND environment = _environment
     AND ((pr.booking_id IS NOT NULL AND booking_id = pr.booking_id)
       OR (pr.contact_id IS NOT NULL AND contact_id = pr.contact_id));
  paid_after := paid_before + _amount_cents;
  first_payment := paid_before = 0 AND NOT pr.collection_final;

  result_ids := jsonb_build_object(
    'payment_request_id', pr.id, 'booking_id', pr.booking_id, 'contact_id', pr.contact_id,
    'concept', pr.concept, 'customer_email', COALESCE(pr.customer_email, _customer_email),
    'currency', pr.currency, 'first_booking_payment', first_payment,
    'additional_payment', NOT first_payment, 'paid_cents', paid_after
  );

  IF pr.status = 'pagado' THEN
    FOR note IN SELECT * FROM jsonb_array_elements(COALESCE(_notifications, '[]'::jsonb)) LOOP
      INSERT INTO public.notification_log(
        kind, channel, recipient, subject, status, dedupe_key, provider_idempotency_key,
        payload, payment_request_id, booking_id, contact_id
      ) VALUES (
        note->>'kind', 'email',
        NULLIF(array_to_string(ARRAY(SELECT jsonb_array_elements_text(note->'recipients')), ', '), ''),
        note->>'subject', 'pendiente', note->>'dedupe_key', note->>'dedupe_key',
        jsonb_build_object('html', note->>'html', 'recipients', note->'recipients'),
        pr.id, pr.booking_id, pr.contact_id
      ) ON CONFLICT (dedupe_key) DO NOTHING;
    END LOOP;
    seat_action := pr.booking_id IS NOT NULL AND first_payment
      AND NOT other_environment_paid AND b.status NOT IN ('cancelada', 'incidencia_plazas');
    IF pr.booking_id IS NOT NULL THEN summary := public.booking_payment_summary(pr.booking_id, pr.environment); END IF;
    RETURN result_ids || jsonb_build_object(
      'applied', false, 'reason', 'already_paid', 'review_required', pr.review_required,
      'seat_action_required', seat_action, 'summary', summary
    );
  END IF;

  -- A completed Checkout can race with expiry, cancellation or retirement.
  -- Preserve real payment evidence, but mark it for review and never reactivate the booking.
  IF pr.status NOT IN ('pendiente', 'cancelado', 'retirado') THEN
    RETURN result_ids || jsonb_build_object('applied', false, 'reason', 'status_not_payable', 'status', pr.status);
  END IF;

  protected_status := pr.booking_id IS NOT NULL AND b.status IN ('cancelada', 'incidencia_plazas');
  superseded := pr.booking_id IS NOT NULL AND pr.kind = 'manual' AND EXISTS (
    SELECT 1 FROM public.payment_requests other
     WHERE other.booking_id = pr.booking_id AND other.environment = pr.environment
       AND other.id <> pr.id AND other.status = 'pagado'
       AND other.paid_at IS NOT NULL AND other.paid_at >= pr.created_at
  );
  review := pr.status <> 'pendiente' OR pr.retired_at IS NOT NULL OR pr.expires_at <= now()
    OR protected_status OR other_environment_paid OR superseded;

  UPDATE public.payment_requests
     SET status = 'pagado', paid_at = now(), payment_reference = reference,
         stripe_session_id = COALESCE(stripe_session_id, _session_id),
         stripe_payment_intent_id = COALESCE(_payment_intent_id, stripe_payment_intent_id),
         customer_email = COALESCE(customer_email, _customer_email),
         review_required = review, last_error = NULL
   WHERE id = pr.id
  RETURNING * INTO updated;

  IF updated.booking_id IS NOT NULL THEN
    UPDATE public.bookings
       SET status = CASE
             WHEN first_payment AND NOT other_environment_paid AND NOT protected_status THEN 'confirmada'
             ELSE status END,
           paid_amount_cents = CASE WHEN other_environment_paid THEN NULL ELSE paid_after END,
           payment_environment = CASE WHEN other_environment_paid THEN NULL ELSE _environment END,
           paid_at = COALESCE(paid_at, updated.paid_at),
           payment_reference = COALESCE(payment_reference, reference)
     WHERE id = updated.booking_id;
    GET DIAGNOSTICS target_exists = ROW_COUNT;
    seat_action := first_payment AND NOT other_environment_paid AND NOT protected_status;
  ELSE
    UPDATE public.contact_submissions
       SET status = CASE WHEN status NOT IN ('cancelada', 'incidencia_plazas') THEN 'confirmada' ELSE status END,
           paid_amount_cents = paid_after,
           paid_at = COALESCE(paid_at, updated.paid_at),
           payment_reference = COALESCE(payment_reference, reference)
     WHERE id = updated.contact_id;
    GET DIAGNOSTICS target_exists = ROW_COUNT;
  END IF;
  IF NOT target_exists THEN RAISE EXCEPTION 'destino_inexistente para payment_request %', updated.id; END IF;

  IF updated.booking_id IS NOT NULL THEN
    summary := public.booking_payment_summary(updated.booking_id, updated.environment);
    review := review OR COALESCE((summary->>'reviewRequired')::boolean, false);
    IF review IS DISTINCT FROM updated.review_required THEN
      UPDATE public.payment_requests SET review_required = review WHERE id = updated.id RETURNING * INTO updated;
    END IF;
  END IF;

  FOR note IN SELECT * FROM jsonb_array_elements(COALESCE(_notifications, '[]'::jsonb)) LOOP
    INSERT INTO public.notification_log(
      kind, channel, recipient, subject, status, dedupe_key, provider_idempotency_key,
      payload, payment_request_id, booking_id, contact_id
    ) VALUES (
      note->>'kind', 'email',
      NULLIF(array_to_string(ARRAY(SELECT jsonb_array_elements_text(note->'recipients')), ', '), ''),
      note->>'subject', 'pendiente', note->>'dedupe_key', note->>'dedupe_key',
      jsonb_build_object('html', note->>'html', 'recipients', note->'recipients'),
      updated.id, updated.booking_id, updated.contact_id
    ) ON CONFLICT (dedupe_key) DO NOTHING;
  END LOOP;

  RETURN result_ids || jsonb_build_object(
    'applied', true, 'paid_at', updated.paid_at, 'review_required', review,
    'seat_action_required', seat_action, 'summary', summary
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.trg_payment_paid()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  cid uuid := NEW.contact_id;
  first_payment boolean;
BEGIN
  IF NEW.status = 'pagado' AND OLD.status IS DISTINCT FROM 'pagado' THEN
    BEGIN
      IF cid IS NULL AND NEW.booking_id IS NOT NULL THEN
        SELECT contact_id INTO cid FROM public.bookings WHERE id = NEW.booking_id;
      END IF;
      SELECT NOT EXISTS (
        SELECT 1 FROM public.payment_requests other
         WHERE other.id <> NEW.id AND other.status = 'pagado' AND other.environment = NEW.environment
           AND ((NEW.booking_id IS NOT NULL AND other.booking_id = NEW.booking_id)
             OR (NEW.contact_id IS NOT NULL AND other.contact_id = NEW.contact_id))
      ) INTO first_payment;
      PERFORM public.advance_contact(
        cid,
        'ganado',
        CASE WHEN first_payment AND NOT NEW.collection_final AND NEW.booking_id IS NOT NULL THEN 'Enviar dossier' ELSE NULL END,
        'Pago recibido: ' || left(NEW.concept, 160),
        NEW.booking_id
      );
    EXCEPTION WHEN others THEN
      RAISE WARNING 'advance_contact pago: %', SQLERRM;
    END;
  END IF;
  RETURN NEW;
END;
$function$;
CREATE OR REPLACE FUNCTION public.protect_collection_evidence() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.payment_channel<>'stripe' AND (NEW.status,NEW.amount_cents,NEW.booking_id,NEW.environment,NEW.payment_channel,NEW.external_key,NEW.received_by,NEW.paid_at,NEW.payment_reference) IS DISTINCT FROM (OLD.status,OLD.amount_cents,OLD.booking_id,OLD.environment,OLD.payment_channel,OLD.external_key,OLD.received_by,OLD.paid_at,OLD.payment_reference) THEN RAISE EXCEPTION 'immutable_external_payment'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER protect_collection_evidence BEFORE UPDATE ON public.payment_requests FOR EACH ROW EXECUTE FUNCTION public.protect_collection_evidence();
CREATE OR REPLACE FUNCTION public.prepare_manual_checkout(_token text, _generation integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  pr public.payment_requests%ROWTYPE;
  b public.bookings%ROWTYPE;
  reason text;
BEGIN
  SELECT * INTO pr FROM public.payment_requests WHERE token = _token;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_found'); END IF;
  IF pr.kind <> 'manual' THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_manual'); END IF;
  IF pr.booking_id IS NOT NULL THEN
    SELECT * INTO b FROM public.bookings WHERE id = pr.booking_id FOR UPDATE;
  END IF;
  SELECT * INTO pr FROM public.payment_requests WHERE token = _token FOR UPDATE;
  IF pr.checkout_generation IS DISTINCT FROM _generation THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'stale_generation');
  END IF;
  IF pr.stripe_session_id IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'session_exists');
  END IF;
  reason := public.payment_request_block_reason(pr.id);
  IF reason IS NOT NULL THEN RETURN jsonb_build_object('ok', false, 'reason', reason); END IF;
  UPDATE public.payment_requests SET checkout_created_at=coalesce(checkout_created_at,now()) WHERE id=pr.id;
  RETURN jsonb_build_object('ok', true);
END;
$function$;

