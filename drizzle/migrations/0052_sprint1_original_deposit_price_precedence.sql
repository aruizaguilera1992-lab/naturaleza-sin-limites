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
  price_source text := 'ninguna';
  unit_cents bigint;
  agreed_deposit bigint;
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

  -- The original official-rate deposit is the agreed commercial snapshot.
  -- Later edits to the outing tariff must not rewrite that agreement.
  SELECT * INTO deposit
    FROM public.payment_requests
   WHERE booking_id = b.id
     AND environment = _environment
     AND kind = 'senal'
     AND status IN ('pendiente', 'pagado')
     AND retired_at IS NULL
     AND total_cents IS NOT NULL
     AND total_cents > 0
     AND amount_cents = round(total_cents * 0.3)
   ORDER BY created_at ASC, id ASC
   LIMIT 1;
  IF FOUND THEN
    gross := deposit.total_cents;
    agreed_deposit := deposit.amount_cents;
    reliable := true;
    price_source := 'senal';
  ELSE
    SELECT event_row.* INTO ev
      FROM public.activity_event_bookings AS link
      JOIN public.activity_events AS event_row ON event_row.id = link.event_id
     WHERE link.booking_id = b.id
     LIMIT 1;
    IF FOUND AND people IS NOT NULL AND ev.price_cents IS NOT NULL AND ev.price_cents > 0 THEN
      gross := ev.price_cents::bigint * people;
      unit_cents := ev.price_cents;
      reliable := true;
      price_source := 'salida';
    ELSE
      SELECT * INTO sheet FROM public.activity_sheets
       WHERE booking_id = b.id AND accepted_at IS NOT NULL
       ORDER BY accepted_at DESC, created_at DESC LIMIT 1;
      sheet_price := sheet.content->>'pricePerPersonEuros';
      IF sheet.accepted_at IS NOT NULL AND people IS NOT NULL
         AND sheet_price ~ '^[0-9]+([.,][0-9]{1,2})?$'
         AND replace(sheet_price, ',', '.')::numeric > 0 THEN
        unit_cents := round(replace(sheet_price, ',', '.')::numeric * 100)::bigint;
        gross := unit_cents * people;
        reliable := true;
        price_source := 'ficha';
      END IF;
    END IF;
  END IF;

  SELECT COALESCE(sum(amount_cents), 0), COALESCE(bool_or(lower(currency) <> 'eur'), false)
    INTO paid, mixed_currency FROM public.payment_requests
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
    economic := CASE WHEN balance < 0 OR mixed_currency THEN 'revisar'
      WHEN balance = 0 THEN 'liquidada' WHEN paid > 0 THEN 'parcial' ELSE 'sin_pago' END;
  ELSE
    net := NULL;
    balance := NULL;
    review := true;
    economic := 'revisar';
  END IF;

  RETURN jsonb_build_object(
    'bookingId', b.id, 'environment', _environment, 'currency', 'eur',
    'grossCents', gross,
    'discountCents', CASE WHEN reliable THEN discount ELSE NULL END,
    'discountPercent', CASE WHEN reliable AND b.discount_percent > 0 THEN b.discount_percent ELSE 0 END,
    'totalCents', net, 'paidCents', paid, 'balanceCents', balance,
    'unitCents', unit_cents, 'depositCents', agreed_deposit,
    'participants', people, 'priceSource', price_source,
    'priceReliable', reliable, 'economicState', economic,
    'reviewRequired', review, 'bookingStatus', b.status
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

REVOKE ALL ON FUNCTION public.booking_payment_summary(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_payment_summary(uuid, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.payment_request_block_reason(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.payment_request_block_reason(uuid) TO authenticated, service_role;