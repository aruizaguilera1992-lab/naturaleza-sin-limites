BEGIN;

DO $test$
DECLARE
  b uuid;
  b2 uuid;
  event_id uuid;
  request_id uuid;
  old_id uuid;
  new_id uuid;
  v_token text;
  v_token2 text;
  outcome jsonb;
  summary jsonb;
  paid integer;
  link_state text;
  request_count integer;
BEGIN
  -- 90 € - 27 € - 63 € = 0; duplicate webhook never adds 63 € twice.
  INSERT INTO public.bookings(activity, contact, number_of_people, status)
  VALUES ('Prueba sintética 90', 'sin-contacto@example.invalid', '1', 'contactada') RETURNING id INTO b;
  INSERT INTO public.activity_sheets(booking_id, accepted_at, content)
  VALUES (b, now(), '{"pricePerPersonEuros":90}'::jsonb);

  INSERT INTO public.payment_requests(booking_id, amount_cents, total_cents, kind, concept, environment, stripe_session_id)
  VALUES (b, 2700, 9000, 'senal', 'Señal sintética', 'sandbox', 'cs_sprint1_90_deposit') RETURNING id, token INTO request_id, v_token;
  SELECT public.confirm_payment_request(v_token, 'cs_sprint1_90_deposit', 'pi_sprint1_90_deposit', 2700, 'eur', 'sandbox', 'paid', false) INTO outcome;
  ASSERT (outcome->>'applied')::boolean, 'primer pago no aplicado';
  SELECT public.booking_payment_summary(b, 'sandbox') INTO summary;
  ASSERT summary->>'totalCents' = '9000' AND summary->>'paidCents' = '2700' AND summary->>'balanceCents' = '6300', 'saldo tras señal incorrecto';

  INSERT INTO public.payment_requests(booking_id, amount_cents, kind, concept, environment, stripe_session_id)
  VALUES (b, 6300, 'manual', 'Saldo sintético', 'sandbox', 'cs_sprint1_90_balance') RETURNING id, token INTO request_id, v_token;
  SELECT public.confirm_payment_request(v_token, 'cs_sprint1_90_balance', 'pi_sprint1_90_balance', 6300, 'eur', 'sandbox', 'paid', false) INTO outcome;
  ASSERT (outcome->>'additional_payment')::boolean AND NOT (outcome->>'seat_action_required')::boolean, 'el saldo repite acción de plazas';
  SELECT public.confirm_payment_request(v_token, 'cs_sprint1_90_balance', 'pi_sprint1_90_balance', 6300, 'eur', 'sandbox', 'paid', false) INTO outcome;
  ASSERT outcome->>'reason' = 'already_paid', 'webhook duplicado no reconocido';
  SELECT public.booking_payment_summary(b, 'sandbox') INTO summary;
  ASSERT summary->>'paidCents' = '9000' AND summary->>'balanceCents' = '0' AND summary->>'economicState' = 'liquidada', '90-27-63 no queda liquidada';
  SELECT paid_amount_cents INTO paid FROM public.bookings WHERE id = b;
  ASSERT paid = 9000, 'acumulado heredado sobrescrito o duplicado';
  SELECT count(*) INTO request_count FROM public.contact_flow_calls WHERE booking_id = b AND action = 'Enviar dossier';
  ASSERT request_count = 1, 'recuento de acciones de dossier: ' || request_count::text;
  SELECT count(*) INTO request_count FROM public.contact_flow_calls WHERE booking_id = b;
  ASSERT request_count = 2, 'los pagos no conservaron su historial comercial';

  -- Private accepted 90 € with 10% discount and no deposit: net 81 €.
  INSERT INTO public.bookings(activity, contact, number_of_people, discount_percent, status)
  VALUES ('Prueba sintética privada', 'sin-contacto@example.invalid', '1', 10, 'confirmada') RETURNING id INTO b;
  INSERT INTO public.activity_sheets(booking_id, accepted_at, content)
  VALUES (b, now(), '{"pricePerPersonEuros":90}'::jsonb);
  SELECT public.booking_payment_summary(b, 'sandbox') INTO summary;
  ASSERT summary->>'grossCents' = '9000' AND summary->>'discountCents' = '900'
    AND summary->>'totalCents' = '8100' AND summary->>'paidCents' = '0'
    AND summary->>'balanceCents' = '8100' AND summary->>'economicState' = 'sin_pago', 'privada 90 con 10% no da 81';

  -- Creating a link does not degrade a confirmed private booking.
  SELECT public.create_or_reuse_payment_request(b, 8100, 'Saldo privado sintético', 'sandbox', NULL, 'generic') INTO outcome;
  ASSERT (outcome->>'ok')::boolean, 'no se creó saldo privado';
  ASSERT (SELECT status FROM public.bookings WHERE id = b) = 'confirmada', 'crear enlace degradó confirmada';
  new_id := (outcome->'request'->>'id')::uuid;
  SELECT public.create_or_reuse_payment_request(b, 8100, 'Saldo privado sintético', 'sandbox', NULL, 'generic') INTO outcome;
  ASSERT (outcome->>'ok')::boolean AND (outcome->>'reused')::boolean AND outcome->'request'->>'id' = new_id::text, 'doble clic no reutilizó';
  SELECT count(*) INTO request_count FROM public.payment_requests WHERE booking_id = b AND environment = 'sandbox' AND status = 'pendiente';
  ASSERT request_count = 1, 'doble clic creó dos solicitudes vigentes';
  SELECT public.create_or_reuse_payment_request(b, 8101, 'Exceso sintético', 'sandbox', NULL, 'generic') INTO outcome;
  ASSERT NOT (outcome->>'ok')::boolean AND outcome->>'reason' IN ('amount_exceeds_balance', 'existing_pending'), 'exceso no bloqueado';

  -- 270 € - 10% - 162 € paid = 81 €. Old 72.90 € link is blocked despite being lower.
  INSERT INTO public.bookings(activity, contact, number_of_people, discount_percent, status)
  VALUES ('Prueba sintética 270', 'sin-contacto@example.invalid', '3', 10, 'confirmada') RETURNING id INTO b;
  INSERT INTO public.activity_sheets(booking_id, accepted_at, content)
  VALUES (b, now(), '{"pricePerPersonEuros":90}'::jsonb);
  INSERT INTO public.payment_requests(booking_id, amount_cents, kind, concept, environment, created_at)
  VALUES (b, 7290, 'manual', 'Señal manual antigua sintética', 'sandbox', now() - interval '2 days') RETURNING id INTO old_id;
  INSERT INTO public.payment_requests(booking_id, amount_cents, kind, concept, environment, status, paid_at, created_at)
  VALUES (b, 16200, 'manual', 'Pago posterior sintético', 'sandbox', 'pagado', now() - interval '1 hour', now() - interval '2 hours');
  SELECT public.booking_payment_summary(b, 'sandbox') INTO summary;
  ASSERT summary->>'totalCents' = '24300' AND summary->>'paidCents' = '16200' AND summary->>'balanceCents' = '8100', '270 menos 10% y 162 no deja 81';
  ASSERT public.payment_request_block_reason(old_id) = 'superseded_by_payment', 'enlace 72,90 antiguo no bloqueado';
  SELECT public.create_or_reuse_payment_request(b, 8100, 'Saldo 81 sintético', 'sandbox', NULL, 'generic') INTO outcome;
  ASSERT (outcome->>'ok')::boolean AND NOT (outcome->>'reused')::boolean, 'no creó enlace por saldo actual';
  ASSERT public.payment_request_block_reason((outcome->'request'->>'id')::uuid) IS NULL, 'enlace nuevo por 81 bloqueado';

  -- Expired request is rejected both by public validation and final manual checkout preparation.
  UPDATE public.payment_requests SET expires_at = now() - interval '1 minute' WHERE id = old_id;
  ASSERT public.payment_request_block_reason(old_id) = 'expired', 'caducidad no bloquea';
  SELECT token INTO v_token FROM public.payment_requests WHERE id = old_id;
  SELECT public.prepare_manual_checkout(v_token, 0) INTO outcome;
  ASSERT NOT (outcome->>'ok')::boolean AND outcome->>'reason' = 'expired', 'Checkout manual ignoró caducidad';

  -- Unknown price: no deposit-confirmation charge; generic manual flow remains available.
  INSERT INTO public.bookings(activity, contact, number_of_people, status)
  VALUES ('Prueba sintética sin precio', 'sin-contacto@example.invalid', '2', 'contactada') RETURNING id INTO b2;
  SELECT public.booking_payment_summary(b2, 'sandbox') INTO summary;
  ASSERT NOT (summary->>'priceReliable')::boolean AND summary->>'totalCents' IS NULL AND summary->>'economicState' = 'revisar', 'precio desconocido no marcado';
  SELECT public.create_or_reuse_payment_request(b2, 2700, 'Señal sin precio sintética', 'sandbox', NULL, 'booking_deposit_confirmation') INTO outcome;
  ASSERT NOT (outcome->>'ok')::boolean AND outcome->>'reason' = 'price_unconfirmed', 'señal sin precio fiable no bloqueada';

  -- Cancellation and seat incident survive a late real Checkout webhook.
  INSERT INTO public.bookings(activity, contact, number_of_people, status)
  VALUES ('Prueba sintética cancelada', 'sin-contacto@example.invalid', '1', 'contactada') RETURNING id INTO b2;
  INSERT INTO public.activity_sheets(booking_id, accepted_at, content) VALUES (b2, now(), '{"pricePerPersonEuros":90}'::jsonb);
  INSERT INTO public.payment_requests(booking_id, amount_cents, kind, concept, environment, stripe_session_id)
  VALUES (b2, 2700, 'manual', 'Pago tardío sintético', 'sandbox', 'cs_sprint1_cancelled') RETURNING id, token INTO request_id, v_token;
  UPDATE public.bookings SET status = 'cancelada' WHERE id = b2;
  ASSERT public.payment_request_block_reason(request_id) = 'booking_cancelled', 'reserva cancelada no bloquea enlace';
  SELECT public.confirm_payment_request(v_token, 'cs_sprint1_cancelled', 'pi_sprint1_cancelled', 2700, 'eur', 'sandbox', 'paid', false) INTO outcome;
  ASSERT (outcome->>'applied')::boolean AND (outcome->>'review_required')::boolean AND NOT (outcome->>'seat_action_required')::boolean, 'pago tardío no quedó en revisión';
  ASSERT (SELECT status FROM public.bookings WHERE id = b2) = 'cancelada', 'pago tardío reactivó cancelada';

  INSERT INTO public.bookings(activity, contact, number_of_people, status)
  VALUES ('Prueba sintética incidencia', 'sin-contacto@example.invalid', '1', 'incidencia_plazas') RETURNING id INTO b2;
  INSERT INTO public.activity_sheets(booking_id, accepted_at, content) VALUES (b2, now(), '{"pricePerPersonEuros":90}'::jsonb);
  INSERT INTO public.payment_requests(booking_id, amount_cents, kind, concept, environment, stripe_session_id)
  VALUES (b2, 2700, 'manual', 'Pago incidencia sintético', 'sandbox', 'cs_sprint1_incident') RETURNING token INTO v_token;
  SELECT public.confirm_payment_request(v_token, 'cs_sprint1_incident', 'pi_sprint1_incident', 2700, 'eur', 'sandbox', 'paid', false) INTO outcome;
  ASSERT NOT (outcome->>'seat_action_required')::boolean, 'incidencia reactivó plazas';
  ASSERT (SELECT status FROM public.bookings WHERE id = b2) = 'incidencia_plazas', 'incidencia sobrescrita';

  -- First scheduled payment may request seats; additional and duplicate payments may not.
  INSERT INTO public.activity_events(category, slug, title, starts_at, price_cents, status)
  VALUES ('prueba', 'sintetica', 'Salida sintética', now() + interval '30 days', 9000, 'publicada') RETURNING id INTO event_id;
  INSERT INTO public.bookings(activity, contact, number_of_people, status)
  VALUES ('Prueba sintética plazas', 'sin-contacto@example.invalid', '3', 'pendiente_pago') RETURNING id INTO b2;
  INSERT INTO public.activity_event_bookings(event_id, booking_id, participants, state, hold_expires_at)
  VALUES (event_id, b2, 3, 'bloqueada', now() + interval '1 day');
  INSERT INTO public.payment_requests(booking_id, amount_cents, kind, concept, environment, stripe_session_id)
  VALUES (b2, 16200, 'manual', 'Primer pago plazas sintético', 'sandbox', 'cs_sprint1_seats_first') RETURNING token INTO v_token;
  SELECT public.confirm_payment_request(v_token, 'cs_sprint1_seats_first', 'pi_sprint1_seats_first', 16200, 'eur', 'sandbox', 'paid', false) INTO outcome;
  ASSERT (outcome->>'seat_action_required')::boolean, 'primer pago no permite confirmación original de plazas';
  INSERT INTO public.payment_requests(booking_id, amount_cents, kind, concept, environment, stripe_session_id)
  VALUES (b2, 8100, 'manual', 'Saldo plazas sintético', 'sandbox', 'cs_sprint1_seats_balance') RETURNING token INTO v_token2;
  SELECT public.confirm_payment_request(v_token2, 'cs_sprint1_seats_balance', 'pi_sprint1_seats_balance', 8100, 'eur', 'sandbox', 'paid', false) INTO outcome;
  ASSERT NOT (outcome->>'seat_action_required')::boolean, 'saldo repite plazas';
  SELECT public.confirm_payment_request(v_token2, 'cs_sprint1_seats_balance', 'pi_sprint1_seats_balance', 8100, 'eur', 'sandbox', 'paid', false) INTO outcome;
  ASSERT NOT (outcome->>'seat_action_required')::boolean, 'webhook duplicado repite plazas';
  SELECT state INTO link_state FROM public.activity_event_bookings WHERE booking_id = b2;
  ASSERT link_state = 'bloqueada', 'RPC económica cambió directamente las plazas';

  -- The original agreed deposit total survives a later outing tariff change.
  INSERT INTO public.activity_events(category, slug, title, starts_at, price_cents, status)
  VALUES ('prueba', 'tarifa-original', 'Tarifa original sintética', now() + interval '30 days', 4500, 'publicada') RETURNING id INTO event_id;
  INSERT INTO public.bookings(activity, contact, number_of_people, discount_percent, status)
  VALUES ('Prueba sintética precio pactado', 'sin-contacto@example.invalid', '2', 10, 'pendiente_pago') RETURNING id INTO b;
  INSERT INTO public.activity_event_bookings(event_id, booking_id, participants, state, hold_expires_at)
  VALUES (event_id, b, 2, 'bloqueada', now() + interval '1 day');
  INSERT INTO public.payment_requests(booking_id, amount_cents, total_cents, kind, concept, environment, status)
  VALUES (b, 2700, 9000, 'senal', 'Señal original sintética', 'sandbox', 'pagado');
  UPDATE public.activity_events SET price_cents = 6000 WHERE id = event_id;
  SELECT public.booking_payment_summary(b, 'sandbox') INTO summary;
  ASSERT summary->>'grossCents' = '9000' AND summary->>'discountCents' = '900'
    AND summary->>'totalCents' = '8100' AND summary->>'priceSource' = 'senal'
    AND summary->>'depositCents' = '2700', 'la tarifa posterior sobrescribió el total pactado o duplicó el descuento';

  -- Sandbox and live never share an accumulated total.
  INSERT INTO public.bookings(activity, contact, number_of_people, status)
  VALUES ('Prueba sintética entornos', 'sin-contacto@example.invalid', '1', 'contactada') RETURNING id INTO b2;
  INSERT INTO public.activity_sheets(booking_id, accepted_at, content) VALUES (b2, now(), '{"pricePerPersonEuros":90}'::jsonb);
  INSERT INTO public.payment_requests(booking_id, amount_cents, kind, concept, environment, stripe_session_id)
  VALUES (b2, 1000, 'manual', 'Prueba sandbox sintética', 'sandbox', 'cs_sprint1_env_sandbox') RETURNING token INTO v_token;
  SELECT public.confirm_payment_request(v_token, 'cs_sprint1_env_sandbox', 'pi_sprint1_env_sandbox', 1000, 'eur', 'sandbox', 'paid', false) INTO outcome;
  INSERT INTO public.payment_requests(booking_id, amount_cents, kind, concept, environment, stripe_session_id)
  VALUES (b2, 1000, 'manual', 'Prueba live sintética', 'live', 'cs_sprint1_env_live') RETURNING token INTO v_token;
  SELECT public.confirm_payment_request(v_token, 'cs_sprint1_env_live', 'pi_sprint1_env_live', 1000, 'eur', 'live', 'paid', true) INTO outcome;
  SELECT public.booking_payment_summary(b2, 'sandbox') INTO summary;
  ASSERT summary->>'paidCents' = '1000', 'sandbox mezcló live';
  SELECT public.booking_payment_summary(b2, 'live') INTO summary;
  ASSERT summary->>'paidCents' = '1000', 'live mezcló sandbox';
  ASSERT (SELECT paid_amount_cents FROM public.bookings WHERE id = b2) IS NULL, 'acumulado único mezcló entornos';

  -- Retirement requires an explicitly clear provider session and preserves history.
  INSERT INTO public.payment_requests(booking_id, amount_cents, kind, concept, environment, stripe_session_id)
  VALUES (b2, 5000, 'manual', 'Retirada sintética', 'sandbox', 'cs_sprint1_retire') RETURNING id INTO request_id;
  SELECT public.retire_payment_request(request_id, 'admin_retired', false, NULL) INTO outcome;
  ASSERT NOT (outcome->>'ok')::boolean AND outcome->>'reason' = 'checkout_review_required', 'sesión dudosa no bloqueó retirada';
  SELECT public.retire_payment_request(request_id, 'admin_retired', true, NULL) INTO outcome;
  ASSERT (outcome->>'ok')::boolean, 'retirada verificada falló';
  ASSERT (SELECT count(*) FROM public.payment_requests WHERE id = request_id) = 1, 'retirada borró historial';
  ASSERT (SELECT status FROM public.payment_requests WHERE id = request_id) = 'retirado', 'retirada no persistió';

  RAISE NOTICE 'Sprint 1: todas las comprobaciones económicas y de enlaces pasaron';
END;
$test$;

ROLLBACK;
