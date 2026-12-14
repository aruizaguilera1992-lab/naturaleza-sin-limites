ALTER TABLE public.payment_requests ADD CONSTRAINT external_collection_evidence_valid CHECK (
 payment_channel='stripe' OR (collection_final AND external_key IS NOT NULL AND received_by IS NOT NULL AND booking_id IS NOT NULL AND status='pagado' AND paid_at IS NOT NULL AND lower(currency)='eur' AND amount_cents>0 AND stripe_session_id IS NULL AND stripe_payment_intent_id IS NULL)
);
CREATE OR REPLACE FUNCTION public.protect_collection_evidence() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN
  IF OLD.payment_channel<>'stripe' OR (OLD.collection_final AND OLD.status='pagado') THEN RAISE EXCEPTION 'immutable_collection_evidence'; END IF;
  RETURN OLD;
 END IF;
 IF current_user IN ('anon','authenticated') AND (NEW.collection_final OR NEW.payment_channel<>'stripe') THEN RAISE EXCEPTION 'collection_requires_server'; END IF;
 IF TG_OP='UPDATE' AND OLD.payment_channel<>'stripe' AND (NEW.id,NEW.token,NEW.status,NEW.amount_cents,NEW.total_cents,NEW.currency,NEW.concept,NEW.collection_final,NEW.booking_id,NEW.environment,NEW.payment_channel,NEW.external_key,NEW.received_by,NEW.paid_at,NEW.payment_reference) IS DISTINCT FROM (OLD.id,OLD.token,OLD.status,OLD.amount_cents,OLD.total_cents,OLD.currency,OLD.concept,OLD.collection_final,OLD.booking_id,OLD.environment,OLD.payment_channel,OLD.external_key,OLD.received_by,OLD.paid_at,OLD.payment_reference) THEN RAISE EXCEPTION 'immutable_external_payment'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER protect_collection_insert BEFORE INSERT ON public.payment_requests FOR EACH ROW EXECUTE FUNCTION public.protect_collection_evidence();
CREATE TRIGGER protect_collection_delete BEFORE DELETE ON public.payment_requests FOR EACH ROW EXECUTE FUNCTION public.protect_collection_evidence();
