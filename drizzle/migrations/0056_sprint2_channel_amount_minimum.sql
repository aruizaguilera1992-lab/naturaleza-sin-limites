ALTER TABLE public.payment_requests
 ADD CONSTRAINT payment_requests_channel_amount_check
 CHECK (amount_cents >= 1 AND (payment_channel IN ('bizum','efectivo') OR (payment_channel = 'stripe' AND amount_cents >= 50)));
ALTER TABLE public.payment_requests DROP CONSTRAINT IF EXISTS payment_requests_amount_cents_check;
COMMENT ON CONSTRAINT payment_requests_channel_amount_check ON public.payment_requests IS 'Mínimo Stripe 50 céntimos; Bizum y efectivo recibidos desde 1 céntimo. Evidencia externa y permisos sin cambios.';