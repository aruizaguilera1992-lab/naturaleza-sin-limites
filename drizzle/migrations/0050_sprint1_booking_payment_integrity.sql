ALTER TABLE public.payment_requests
  ADD COLUMN IF NOT EXISTS purpose text NOT NULL DEFAULT 'generic',
  ADD COLUMN IF NOT EXISTS retired_at timestamptz,
  ADD COLUMN IF NOT EXISTS retirement_reason text,
  ADD COLUMN IF NOT EXISTS retired_by uuid,
  ADD COLUMN IF NOT EXISTS review_required boolean NOT NULL DEFAULT false;

ALTER TABLE public.payment_requests
  ADD CONSTRAINT payment_requests_purpose_check
  CHECK (purpose IN ('generic', 'booking_deposit_confirmation')) NOT VALID;

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS payment_environment text;

ALTER TABLE public.bookings
  ADD CONSTRAINT bookings_payment_environment_check
  CHECK (payment_environment IS NULL OR payment_environment IN ('sandbox', 'live')) NOT VALID;

COMMENT ON COLUMN public.payment_requests.purpose IS
  'Finalidad administrativa explícita; kind=manual puede usarse para confirmar una señal privada.';
COMMENT ON COLUMN public.payment_requests.retired_at IS
  'Retirada administrativa segura; la fila se conserva como historial.';
COMMENT ON COLUMN public.bookings.payment_environment IS
  'Entorno del acumulado heredado paid_amount_cents; NULL si hay pagos en varios entornos.';

CREATE OR REPLACE FUNCTION public.booking_payment_summary(
  _booking_id uuid,
  _environment text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  b public.bookings%ROWTYPE;
  ev public.activity_events%ROWTYPE;
  sheet public.activity_sheets%ROWTYPE;
  deposit public.payment_requests%ROWTYPE;
  people integer;
  gross bigint;
  discount bigint := 0;
  net bigint;
  paid bigint := 0;
  balance bigint;
  reliable boolean := false;
  review boolean := false;
  mixed_currency boolean := false;
  economic text;
  sheet_price text;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;
  IF _environment NOT IN ('sandbox', 'live') THEN
    RAISE EXCEPTION 'invalid_environment';
  END IF;

  SELECT * INTO b FROM public.bookings WHERE id = _booking_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('priceReliable', false, 'economicState', 'revisar', 'reason', 'not_found');
  END IF;

  IF b.number_of_people ~ '^[1-9][0-9]{0,2}$' THEN
    people := b.number_of_people::integer;
  END IF;

  SELECT ev.* INTO ev
    FROM public.activity_event_bookings link
    JOIN public.activity_events ev ON ev.id = link.event_id
   WHERE link.booking_id = b.id
   LIMIT 1;

  IF FOUND AND people IS NOT NULL AND ev.price_cents IS NOT NULL AND ev.price_cents > 0 THEN
    gross := ev.price_cents::bigint * people;
    reliable := true;
  ELSE
    SELECT * INTO sheet
      FROM public.activity_sheets
     WHERE booking_id = b.id AND accepted_at IS NOT NULL
     ORDER BY accepted_at DESC, created_at DESC
     LIMIT 1;
    sheet_price := sheet.content->>'pricePerPersonEuros';
    IF sheet.accepted_at IS NOT NULL AND people IS NOT NULL
       AND sheet_price ~ '^[0-9]+([.,][0-9]{1,2})?$'
       AND replace(sheet_price, ',', '.')::numeric > 0 THEN
      gross := round(replace(sheet_price, ',', '.')::numeric * 100)::bigint * people;
      reliable := true;
    ELSE
      SELECT * INTO deposit
        FROM public.payment_requests
       WHERE booking_id = b.id
         AND environment = _environment
         AND kind = 'senal'
         AND status IN ('pendiente', 'pagado')
         AND retired_at IS NULL
         AND total_cents IS NOT NULL
         AND total_cents > 0
         AND total_cents >= amount_cents
       ORDER BY (status = 'pagado') DESC, created_at DESC
       LIMIT 1;
      IF FOUND THEN
        gross := deposit.total_cents;
        reliable := true;
      END IF;
    END IF;
  END IF;

  SELECT COALESCE(sum(amount_cents), 0),
         COALESCE(bool_or(lower(currency) <> 'eur'), false)
    INTO paid, mixed_currency
    FROM public.payment_requests
   WHERE booking_id = b.id AND environment = _environment AND status = 'pagado';

  IF reliable THEN
    IF b.discount_percent > 0 THEN
      discount := LEAST(gross, round(gross * b.discount_percent / 100.0)::bigint);
    ELSE
      discount := LEAST(gross, GREATEST(0, COALESCE(b.discount_cents, 0))::bigint);
    END IF;
    net := GREATEST(0, gross - discount);
    balance := net - paid;
    review := mixed_currency OR balance < 0;
    economic := CASE
      WHEN balance < 0 OR mixed_currency THEN 'revisar'
      WHEN balance = 0 THEN 'liquidada'
      WHEN paid > 0 THEN 'parcial'
      ELSE 'sin_pago'
    END;
  ELSE
    net := NULL;
    balance := NULL;
    review := true;
    economic := 'revisar';
  END IF;

  RETURN jsonb_build_object(
    'bookingId', b.id,
    'environment', _environment,
    'currency', 'eur',
    'grossCents', gross,
    'discountCents', CASE WHEN reliable THEN discount ELSE NULL END,
    'totalCents', net,
    'paidCents', paid,
    'balanceCents', balance,
    'priceReliable', reliable,
    'economicState', economic,
    'reviewRequired', review,
    'bookingStatus', b.status
  );
END;
$function$;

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
  SELECT * INTO pr FROM public.payment_requests WHERE id = _payment_request_id;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF pr.status = 'pagado' THEN RETURN 'already_paid'; END IF;
  IF pr.status <> 'pendiente' THEN RETURN 'status_not_payable'; END IF;
  IF pr.retired_at IS NOT NULL THEN RETURN 'retired'; END IF;
  IF pr.expires_at <= now() THEN RETURN 'expired'; END IF;

  IF pr.booking_id IS NOT NULL THEN
    SELECT * INTO b FROM public.bookings WHERE id = pr.booking_id;
    IF NOT FOUND THEN RETURN 'booking_not_found'; END IF;
    IF b.status = 'cancelada' THEN RETURN 'booking_cancelled'; END IF;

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

CREATE OR REPLACE FUNCTION public.validate_payment_request(_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  pr public.payment_requests%ROWTYPE;
  b public.bookings%ROWTYPE;
  reason text;
  summary jsonb;
BEGIN
  SELECT * INTO pr FROM public.payment_requests WHERE token = _token;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_found'); END IF;
  IF pr.booking_id IS NOT NULL THEN
    SELECT * INTO b FROM public.bookings WHERE id = pr.booking_id FOR UPDATE;
  END IF;
  SELECT * INTO pr FROM public.payment_requests WHERE token = _token FOR UPDATE;
  reason := public.payment_request_block_reason(pr.id);
  IF pr.booking_id IS NOT NULL THEN
    summary := public.booking_payment_summary(pr.booking_id, pr.environment);
  END IF;
  RETURN jsonb_build_object(
    'ok', reason IS NULL,
    'reason', reason,
    'paymentRequestId', pr.id,
    'summary', summary
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_or_reuse_payment_request(
  _booking_id uuid,
  _amount_cents integer,
  _concept text,
  _environment text,
  _customer_email text,
  _purpose text DEFAULT 'generic'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  b public.bookings%ROWTYPE;
  existing public.payment_requests%ROWTYPE;
  created public.payment_requests%ROWTYPE;
  summary jsonb;
  reason text;
  balance bigint;
BEGIN
  IF _amount_cents < 50 OR _amount_cents > 2000000
     OR _environment NOT IN ('sandbox', 'live')
     OR _purpose NOT IN ('generic', 'booking_deposit_confirmation')
     OR length(trim(_concept)) NOT BETWEEN 2 AND 160 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_parameters');
  END IF;

  SELECT * INTO b FROM public.bookings WHERE id = _booking_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_found'); END IF;
  IF b.status = 'cancelada' THEN RETURN jsonb_build_object('ok', false, 'reason', 'booking_cancelled'); END IF;

  summary := public.booking_payment_summary(b.id, _environment);
  IF COALESCE((summary->>'priceReliable')::boolean, false) THEN
    balance := (summary->>'balanceCents')::bigint;
    IF balance <= 0 THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'already_settled', 'summary', summary);
    END IF;
    IF _amount_cents > balance THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'amount_exceeds_balance', 'summary', summary);
    END IF;
  ELSIF _purpose = 'booking_deposit_confirmation' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'price_unconfirmed', 'summary', summary);
  END IF;

  SELECT * INTO existing
    FROM public.payment_requests
   WHERE booking_id = b.id AND environment = _environment AND status = 'pendiente'
   ORDER BY created_at DESC, id DESC
   LIMIT 1
   FOR UPDATE;

  IF FOUND THEN
    reason := public.payment_request_block_reason(existing.id);
    IF reason IS NULL THEN
      IF existing.kind = 'senal' THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'automatic_deposit_active', 'paymentRequestId', existing.id);
      END IF;
      IF existing.amount_cents = _amount_cents
         AND existing.concept = _concept
         AND existing.purpose = _purpose
         AND existing.currency = 'eur' THEN
        RETURN jsonb_build_object('ok', true, 'reused', true, 'request', to_jsonb(existing), 'summary', summary);
      END IF;
      RETURN jsonb_build_object(
        'ok', false,
        'reason', CASE WHEN existing.stripe_session_id IS NOT NULL THEN 'checkout_review_required' ELSE 'existing_pending' END,
        'paymentRequestId', existing.id,
        'summary', summary
      );
    ELSIF existing.stripe_session_id IS NOT NULL THEN
      RETURN jsonb_build_object(
        'ok', false, 'reason', 'checkout_review_required', 'obsoleteReason', reason,
        'paymentRequestId', existing.id, 'summary', summary
      );
    END IF;
  END IF;

  INSERT INTO public.payment_requests(
    booking_id, contact_id, amount_cents, total_cents, kind, purpose,
    currency, concept, customer_email, environment
  ) VALUES (
    b.id, NULL, _amount_cents,
    CASE WHEN COALESCE((summary->>'priceReliable')::boolean, false)
         THEN (summary->>'grossCents')::integer ELSE NULL END,
    'manual', _purpose, 'eur', _concept, _customer_email, _environment
  ) RETURNING * INTO created;

  RETURN jsonb_build_object('ok', true, 'reused', false, 'request', to_jsonb(created), 'summary', summary);
END;
$function$;

CREATE OR REPLACE FUNCTION public.retire_payment_request(
  _payment_request_id uuid,
  _reason text,
  _session_clear boolean,
  _admin_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  pr public.payment_requests%ROWTYPE;
BEGIN
  IF _reason NOT IN ('expired', 'superseded_by_payment', 'duplicate_pending', 'amount_exceeds_balance', 'booking_cancelled', 'already_settled', 'admin_retired') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_reason');
  END IF;
  SELECT * INTO pr FROM public.payment_requests WHERE id = _payment_request_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'not_found'); END IF;
  IF pr.retired_at IS NOT NULL OR pr.status = 'retirado' THEN
    RETURN jsonb_build_object('ok', true, 'alreadyRetired', true, 'paymentRequestId', pr.id);
  END IF;
  IF pr.status <> 'pendiente' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'status_not_retirable', 'status', pr.status);
  END IF;
  IF pr.stripe_session_id IS NOT NULL AND NOT COALESCE(_session_clear, false) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'checkout_review_required');
  END IF;

  UPDATE public.payment_requests
     SET status = 'retirado', retired_at = now(), retirement_reason = _reason,
         retired_by = _admin_user_id, last_error = NULL
   WHERE id = pr.id;
  RETURN jsonb_build_object('ok', true, 'alreadyRetired', false, 'paymentRequestId', pr.id);
END;
$function$;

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
  RETURN jsonb_build_object('ok', true);
END;
$function$;

CREATE OR REPLACE FUNCTION public.begin_checkout_generation(_token text, _expired_session_id text)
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
  IF pr.booking_id IS NOT NULL AND pr.kind = 'manual' THEN
    SELECT * INTO b FROM public.bookings WHERE id = pr.booking_id FOR UPDATE;
  END IF;
  SELECT * INTO pr FROM public.payment_requests WHERE token = _token FOR UPDATE;
  IF pr.kind = 'manual' THEN
    reason := public.payment_request_block_reason(pr.id);
    IF reason IS NOT NULL THEN RETURN jsonb_build_object('ok', false, 'reason', reason); END IF;
  ELSIF pr.status <> 'pendiente' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'status_not_payable', 'status', pr.status);
  END IF;

  IF _expired_session_id IS NOT NULL AND pr.stripe_session_id = _expired_session_id THEN
    UPDATE public.payment_requests
       SET checkout_generation = checkout_generation + 1,
           checkout_session_expired_at = now(), stripe_session_id = NULL
     WHERE id = pr.id RETURNING * INTO pr;
  END IF;
  RETURN jsonb_build_object('ok', true, 'generation', pr.checkout_generation, 'session_id', pr.stripe_session_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.record_checkout_session(
  _token text,
  _generation integer,
  _session_id text
)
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
  IF pr.booking_id IS NOT NULL AND pr.kind = 'manual' THEN
    SELECT * INTO b FROM public.bookings WHERE id = pr.booking_id FOR UPDATE;
  END IF;
  SELECT * INTO pr FROM public.payment_requests WHERE token = _token FOR UPDATE;
  IF pr.checkout_generation IS DISTINCT FROM _generation THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'stale_generation', 'session_id', pr.stripe_session_id);
  END IF;
  IF pr.stripe_session_id IS NOT NULL AND pr.stripe_session_id IS DISTINCT FROM _session_id THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'session_conflict', 'session_id', pr.stripe_session_id);
  END IF;
  IF pr.kind = 'manual' THEN
    reason := public.payment_request_block_reason(pr.id);
    IF reason IS NOT NULL THEN RETURN jsonb_build_object('ok', false, 'reason', reason); END IF;
  END IF;

  UPDATE public.payment_requests
     SET stripe_session_id = _session_id, checkout_created_at = now(), last_error = NULL
   WHERE id = pr.id;
  RETURN jsonb_build_object('ok', true, 'session_id', _session_id);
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
  first_payment := paid_before = 0;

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

REVOKE ALL ON FUNCTION public.booking_payment_summary(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.payment_request_block_reason(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_payment_request(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_or_reuse_payment_request(uuid, integer, text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.retire_payment_request(uuid, text, boolean, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prepare_manual_checkout(text, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.begin_checkout_generation(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_checkout_session(text, integer, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.confirm_payment_request(text, text, text, integer, text, text, text, boolean, text, jsonb) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.booking_payment_summary(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.payment_request_block_reason(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.validate_payment_request(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.create_or_reuse_payment_request(uuid, integer, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.retire_payment_request(uuid, text, boolean, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.prepare_manual_checkout(text, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.begin_checkout_generation(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_checkout_session(text, integer, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.confirm_payment_request(text, text, text, integer, text, text, text, boolean, text, jsonb) TO service_role;