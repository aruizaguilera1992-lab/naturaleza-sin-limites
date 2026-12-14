CREATE OR REPLACE FUNCTION public.retire_verified_collection(_payment_request_id uuid,_reason text,_session_clear boolean,_admin_user_id uuid,_expected_session_id text,_expected_checkout_created_at timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE pr public.payment_requests;
BEGIN
 IF NOT coalesce(public.has_role(_admin_user_id,'admin'),false) THEN RAISE EXCEPTION 'not_authorized'; END IF;
 SELECT * INTO pr FROM public.payment_requests WHERE id=_payment_request_id;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','not_found'); END IF;
 IF pr.booking_id IS NOT NULL THEN PERFORM 1 FROM public.bookings WHERE id=pr.booking_id FOR UPDATE; END IF;
 SELECT * INTO pr FROM public.payment_requests WHERE id=_payment_request_id FOR UPDATE;
 IF pr.retired_at IS NOT NULL THEN RETURN jsonb_build_object('ok',true,'alreadyRetired',true); END IF;
 IF pr.stripe_session_id IS DISTINCT FROM _expected_session_id OR pr.checkout_created_at IS DISTINCT FROM _expected_checkout_created_at OR (pr.stripe_session_id IS NULL AND pr.checkout_created_at IS NOT NULL) THEN RETURN jsonb_build_object('ok',false,'reason','checkout_review_required'); END IF;
 RETURN public.retire_payment_request(pr.id,_reason,_session_clear,_admin_user_id);
END $$;
REVOKE ALL ON FUNCTION public.retire_verified_collection(uuid,text,boolean,uuid,text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.retire_verified_collection(uuid,text,boolean,uuid,text,timestamptz) TO service_role;
