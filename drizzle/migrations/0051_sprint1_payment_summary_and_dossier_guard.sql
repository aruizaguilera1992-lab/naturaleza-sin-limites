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
  IF b.number_of_people ~ '^[1-9][0-9]{0,2}$' THEN people := b.number_of_people::integer; END IF;

  SELECT event_row.* INTO ev
    FROM public.activity_event_bookings AS link
    JOIN public.activity_events AS event_row ON event_row.id = link.event_id
   WHERE link.booking_id = b.id
   LIMIT 1;

  IF FOUND AND people IS NOT NULL AND ev.price_cents IS NOT NULL AND ev.price_cents > 0 THEN
    gross := ev.price_cents::bigint * people;
    reliable := true;
  ELSE
    SELECT * INTO sheet FROM public.activity_sheets
     WHERE booking_id = b.id AND accepted_at IS NOT NULL
     ORDER BY accepted_at DESC, created_at DESC LIMIT 1;
    sheet_price := sheet.content->>'pricePerPersonEuros';
    IF sheet.accepted_at IS NOT NULL AND people IS NOT NULL
       AND sheet_price ~ '^[0-9]+([.,][0-9]{1,2})?$'
       AND replace(sheet_price, ',', '.')::numeric > 0 THEN
      gross := round(replace(sheet_price, ',', '.')::numeric * 100)::bigint * people;
      reliable := true;
    ELSE
      SELECT * INTO deposit FROM public.payment_requests
       WHERE booking_id = b.id AND environment = _environment AND kind = 'senal'
         AND status IN ('pendiente', 'pagado') AND retired_at IS NULL
         AND total_cents IS NOT NULL AND total_cents > 0 AND total_cents >= amount_cents
       ORDER BY (status = 'pagado') DESC, created_at DESC LIMIT 1;
      IF FOUND THEN gross := deposit.total_cents; reliable := true; END IF;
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
    net := NULL; balance := NULL; review := true; economic := 'revisar';
  END IF;

  RETURN jsonb_build_object(
    'bookingId', b.id, 'environment', _environment, 'currency', 'eur',
    'grossCents', gross,
    'discountCents', CASE WHEN reliable THEN discount ELSE NULL END,
    'totalCents', net, 'paidCents', paid, 'balanceCents', balance,
    'priceReliable', reliable, 'economicState', economic,
    'reviewRequired', review, 'bookingStatus', b.status
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.booking_payment_summary(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_payment_summary(uuid, text) TO authenticated, service_role;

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
        CASE WHEN first_payment AND NEW.booking_id IS NOT NULL THEN 'Enviar dossier' ELSE NULL END,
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