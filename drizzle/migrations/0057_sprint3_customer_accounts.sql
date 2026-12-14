CREATE TABLE public.customer_profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  phone text,
  interests text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customer_profile_name_length CHECK (char_length(full_name) <= 120),
  CONSTRAINT customer_profile_phone_length CHECK (phone IS NULL OR char_length(phone) <= 30),
  CONSTRAINT customer_profile_interests_limit CHECK (cardinality(interests) <= 5)
);
GRANT ALL ON public.customer_profiles TO service_role;
ALTER TABLE public.customer_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY customer_profiles_admin ON public.customer_profiles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.customer_link_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.contact_submissions(id) ON DELETE CASCADE,
  requested_name text NOT NULL,
  requested_phone text,
  status text NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente','vinculada','denegada','desvinculada')),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  decided_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX customer_one_pending_link ON public.customer_link_requests(user_id) WHERE status='pendiente';
CREATE INDEX customer_link_requests_pending ON public.customer_link_requests(created_at) WHERE status='pendiente';
GRANT ALL ON public.customer_link_requests TO service_role;
ALTER TABLE public.customer_link_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY customer_link_requests_admin ON public.customer_link_requests FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.customer_contact_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id uuid NOT NULL REFERENCES public.contact_submissions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  linked_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  linked_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoked_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX customer_one_active_contact ON public.customer_contact_links(contact_id) WHERE revoked_at IS NULL;
CREATE UNIQUE INDEX customer_one_active_user ON public.customer_contact_links(user_id) WHERE revoked_at IS NULL;
GRANT ALL ON public.customer_contact_links TO service_role;
ALTER TABLE public.customer_contact_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY customer_contact_links_admin ON public.customer_contact_links FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE TABLE public.customer_payment_link_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  environment text NOT NULL CHECK (environment IN ('sandbox','live')),
  status text NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pendiente','atendida')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX customer_one_pending_payment_request ON public.customer_payment_link_requests(booking_id,user_id,environment) WHERE status='pendiente';
GRANT ALL ON public.customer_payment_link_requests TO service_role;
ALTER TABLE public.customer_payment_link_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY customer_payment_requests_admin ON public.customer_payment_link_requests FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

CREATE FUNCTION public.customer_email_verified(_user_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,auth AS $$
  SELECT EXISTS(SELECT 1 FROM auth.users WHERE id=_user_id AND email_confirmed_at IS NOT NULL)
$$;
REVOKE ALL ON FUNCTION public.customer_email_verified(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.customer_email_verified(uuid) TO service_role;

CREATE FUNCTION public.customer_can_access_booking(_booking_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS(SELECT 1 FROM public.bookings b JOIN public.customer_contact_links l ON l.contact_id=b.contact_id
    WHERE b.id=_booking_id AND l.user_id=auth.uid() AND l.revoked_at IS NULL)
$$;
REVOKE ALL ON FUNCTION public.customer_can_access_booking(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.customer_can_access_booking(uuid) TO service_role;

CREATE FUNCTION public.customer_can_access_payment(_payment_request_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT EXISTS(SELECT 1 FROM public.payment_requests p JOIN public.bookings b ON b.id=p.booking_id
    JOIN public.customer_contact_links l ON l.contact_id=b.contact_id
    WHERE p.id=_payment_request_id AND l.user_id=auth.uid() AND l.revoked_at IS NULL)
$$;
REVOKE ALL ON FUNCTION public.customer_can_access_payment(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.customer_can_access_payment(uuid) TO service_role;

CREATE FUNCTION public.get_my_customer_account() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,auth AS $$
DECLARE uid uuid:=auth.uid(); p public.customer_profiles; state text; linked_at timestamptz; requested_at timestamptz;
BEGIN
 IF uid IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','not_authenticated'); END IF;
 IF NOT public.customer_email_verified(uid) THEN RETURN jsonb_build_object('ok',false,'reason','email_unverified'); END IF;
 INSERT INTO public.customer_profiles(user_id,full_name)
 SELECT uid,left(coalesce(nullif(u.raw_user_meta_data->>'full_name',''),nullif(u.raw_user_meta_data->>'name',''),''),120)
 FROM auth.users u WHERE u.id=uid ON CONFLICT(user_id) DO NOTHING;
 SELECT * INTO p FROM public.customer_profiles WHERE user_id=uid;
 SELECT l.linked_at,'vinculada' INTO linked_at,state FROM public.customer_contact_links l WHERE l.user_id=uid AND l.revoked_at IS NULL;
 IF state IS NULL THEN SELECT r.status,r.created_at INTO state,requested_at FROM public.customer_link_requests r WHERE r.user_id=uid ORDER BY r.created_at DESC LIMIT 1; END IF;
 RETURN jsonb_build_object('ok',true,'profile',jsonb_build_object('fullName',p.full_name,'phone',p.phone,'interests',p.interests),
   'email',(SELECT lower(email) FROM auth.users WHERE id=uid),'linkStatus',coalesce(state,'sin_solicitud'),
   'linkedAt',linked_at,'requestedAt',requested_at);
END $$;
REVOKE ALL ON FUNCTION public.get_my_customer_account() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_my_customer_account() TO authenticated;

CREATE FUNCTION public.update_my_customer_profile(_full_name text,_phone text,_interests text[]) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); name text:=trim(coalesce(_full_name,'')); phone text:=nullif(trim(coalesce(_phone,'')),''); clean text[];
BEGIN
 IF uid IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','not_authenticated'); END IF;
 IF NOT public.customer_email_verified(uid) THEN RETURN jsonb_build_object('ok',false,'reason','email_unverified'); END IF;
 SELECT array_agg(DISTINCT value ORDER BY value) INTO clean FROM unnest(coalesce(_interests,'{}'::text[])) value;
 clean:=coalesce(clean,'{}'::text[]);
 IF char_length(name) NOT BETWEEN 2 AND 120 OR (phone IS NOT NULL AND phone !~ '^\+?[0-9][0-9 () ./-]{7,28}$')
   OR cardinality(clean)>5 OR EXISTS(SELECT 1 FROM unnest(clean) i WHERE i NOT IN ('barranquismo','vias-ferratas','espeleologia','escalada','vertigo-sapiens'))
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid'); END IF;
 INSERT INTO public.customer_profiles(user_id,full_name,phone,interests,updated_at) VALUES(uid,name,phone,clean,now())
 ON CONFLICT(user_id) DO UPDATE SET full_name=name,phone=phone,interests=clean,updated_at=now();
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.update_my_customer_profile(text,text,text[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.update_my_customer_profile(text,text,text[]) TO authenticated;

CREATE FUNCTION public.request_customer_contact_link() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); p public.customer_profiles; existing uuid;
BEGIN
 IF uid IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','not_authenticated'); END IF;
 IF NOT public.customer_email_verified(uid) THEN RETURN jsonb_build_object('ok',false,'reason','email_unverified'); END IF;
 SELECT * INTO p FROM public.customer_profiles WHERE user_id=uid;
 IF NOT FOUND OR char_length(trim(p.full_name))<2 THEN RETURN jsonb_build_object('ok',false,'reason','profile_incomplete'); END IF;
 IF EXISTS(SELECT 1 FROM public.customer_contact_links WHERE user_id=uid AND revoked_at IS NULL) THEN RETURN jsonb_build_object('ok',false,'reason','already_linked'); END IF;
 SELECT id INTO existing FROM public.customer_link_requests WHERE user_id=uid AND status='pendiente';
 IF existing IS NOT NULL THEN RETURN jsonb_build_object('ok',true,'reused',true,'requestId',existing); END IF;
 INSERT INTO public.customer_link_requests(user_id,requested_name,requested_phone) VALUES(uid,p.full_name,p.phone) RETURNING id INTO existing;
 RETURN jsonb_build_object('ok',true,'reused',false,'requestId',existing);
END $$;
REVOKE ALL ON FUNCTION public.request_customer_contact_link() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.request_customer_contact_link() TO authenticated;

CREATE FUNCTION public.get_my_customer_bookings(_environment text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); b public.bookings; pr public.payment_requests; rows jsonb:='[]'::jsonb; summary jsonb; payment jsonb;
 reason text; date_value text; event_ok boolean;
BEGIN
 IF uid IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','not_authenticated'); END IF;
 IF NOT public.customer_email_verified(uid) THEN RETURN jsonb_build_object('ok',false,'reason','email_unverified'); END IF;
 IF _environment NOT IN ('sandbox','live') THEN RETURN jsonb_build_object('ok',false,'reason','invalid_environment'); END IF;
 IF NOT EXISTS(SELECT 1 FROM public.customer_contact_links WHERE user_id=uid AND revoked_at IS NULL) THEN RETURN jsonb_build_object('ok',true,'bookings','[]'::jsonb); END IF;
 FOR b IN SELECT x.* FROM public.bookings x JOIN public.customer_contact_links l ON l.contact_id=x.contact_id
   WHERE l.user_id=uid AND l.revoked_at IS NULL ORDER BY x.created_at DESC LOOP
  summary:=public.booking_payment_summary(b.id,_environment);
  SELECT coalesce(e.starts_at::text,b.preferred_date) INTO date_value FROM public.activity_event_bookings eb
   JOIN public.activity_events e ON e.id=eb.event_id WHERE eb.booking_id=b.id LIMIT 1;
  date_value:=coalesce(date_value,b.preferred_date);
  payment:=NULL;
  FOR pr IN SELECT * FROM public.payment_requests WHERE booking_id=b.id AND environment=_environment AND status='pendiente'
    AND retired_at IS NULL AND expires_at>now() ORDER BY created_at DESC,id DESC LOOP
   reason:=public.payment_request_block_reason(pr.id);
   event_ok:=true;
   IF pr.kind='senal' THEN
    SELECT eb.state='bloqueada' AND eb.hold_expires_at>now() AND e.starts_at>now() AND e.status IN ('publicada','completa')
      INTO event_ok FROM public.activity_event_bookings eb JOIN public.activity_events e ON e.id=eb.event_id WHERE eb.booking_id=b.id LIMIT 1;
    event_ok:=coalesce(event_ok,false);
   END IF;
   IF reason IS NULL AND event_ok THEN
    payment:=jsonb_build_object('token',pr.token,'amountCents',pr.amount_cents,'currency',pr.currency,'expiresAt',pr.expires_at,'environment',pr.environment);
    EXIT;
   END IF;
  END LOOP;
  rows:=rows||jsonb_build_array(jsonb_build_object('id',b.id,'activity',b.activity,'date',date_value,
    'people',b.number_of_people,'status',b.status,'summary',summary,'payment',payment));
 END LOOP;
 RETURN jsonb_build_object('ok',true,'bookings',rows);
END $$;
REVOKE ALL ON FUNCTION public.get_my_customer_bookings(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_my_customer_bookings(text) TO authenticated;

CREATE FUNCTION public.request_customer_payment_link(_booking_id uuid,_environment text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); existing uuid; pr public.payment_requests;
BEGIN
 IF uid IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','not_authenticated'); END IF;
 IF NOT public.customer_email_verified(uid) THEN RETURN jsonb_build_object('ok',false,'reason','email_unverified'); END IF;
 IF _environment NOT IN ('sandbox','live') OR NOT public.customer_can_access_booking(_booking_id) THEN RETURN jsonb_build_object('ok',false,'reason','not_available'); END IF;
 FOR pr IN SELECT * FROM public.payment_requests WHERE booking_id=_booking_id AND environment=_environment AND status='pendiente' AND retired_at IS NULL AND expires_at>now() LOOP
  IF public.payment_request_block_reason(pr.id) IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','existing_link'); END IF;
 END LOOP;
 SELECT id INTO existing FROM public.customer_payment_link_requests WHERE booking_id=_booking_id AND user_id=uid AND environment=_environment AND status='pendiente';
 IF existing IS NULL THEN INSERT INTO public.customer_payment_link_requests(booking_id,user_id,environment) VALUES(_booking_id,uid,_environment) RETURNING id INTO existing; END IF;
 RETURN jsonb_build_object('ok',true,'requestId',existing);
END $$;
REVOKE ALL ON FUNCTION public.request_customer_payment_link(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.request_customer_payment_link(uuid,text) TO authenticated;

CREATE FUNCTION public.admin_get_contact_customer_account(_contact_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,auth AS $$
DECLARE linked jsonb; latest jsonb; pending jsonb; payments jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
 SELECT jsonb_build_object('linkId',l.id,'linkedAt',l.linked_at,'email',u.email,'fullName',p.full_name,'phone',p.phone,'interests',p.interests)
 INTO linked FROM public.customer_contact_links l JOIN auth.users u ON u.id=l.user_id LEFT JOIN public.customer_profiles p ON p.user_id=l.user_id
 WHERE l.contact_id=_contact_id AND l.revoked_at IS NULL;
 SELECT jsonb_build_object('status',r.status,'createdAt',r.created_at,'decidedAt',r.decided_at) INTO latest
 FROM public.customer_link_requests r WHERE r.contact_id=_contact_id ORDER BY r.created_at DESC LIMIT 1;
 SELECT coalesce(jsonb_agg(jsonb_build_object('requestId',r.id,'userId',r.user_id,'email',u.email,'requestedName',r.requested_name,
   'requestedPhone',r.requested_phone,'createdAt',r.created_at) ORDER BY r.created_at),'[]'::jsonb) INTO pending
 FROM public.customer_link_requests r JOIN auth.users u ON u.id=r.user_id WHERE r.status='pendiente';
 SELECT coalesce(jsonb_agg(jsonb_build_object('requestId',r.id,'bookingId',b.id,'activity',b.activity,'environment',r.environment,'createdAt',r.created_at) ORDER BY r.created_at),'[]'::jsonb) INTO payments
 FROM public.customer_payment_link_requests r JOIN public.bookings b ON b.id=r.booking_id WHERE b.contact_id=_contact_id AND r.status='pendiente';
 RETURN jsonb_build_object('ok',true,'linked',linked,'latest',latest,'pendingRequests',pending,'paymentRequests',payments);
END $$;
REVOKE ALL ON FUNCTION public.admin_get_contact_customer_account(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_get_contact_customer_account(uuid) TO authenticated;

CREATE FUNCTION public.admin_decide_customer_link(_request_id uuid,_contact_id uuid,_approve boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE admin uuid:=auth.uid(); r public.customer_link_requests; link_id uuid;
BEGIN
 IF admin IS NULL OR NOT public.has_role(admin,'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
 SELECT * INTO r FROM public.customer_link_requests WHERE id=_request_id FOR UPDATE;
 IF NOT FOUND OR r.status<>'pendiente' THEN RETURN jsonb_build_object('ok',false,'reason','not_pending'); END IF;
 IF NOT _approve THEN
  UPDATE public.customer_link_requests SET status='denegada',contact_id=_contact_id,decided_at=now(),decided_by=admin WHERE id=r.id;
  RETURN jsonb_build_object('ok',true,'status','denegada');
 END IF;
 IF EXISTS(SELECT 1 FROM public.customer_contact_links WHERE user_id=r.user_id AND revoked_at IS NULL) THEN RETURN jsonb_build_object('ok',false,'reason','account_already_linked'); END IF;
 IF EXISTS(SELECT 1 FROM public.customer_contact_links WHERE contact_id=_contact_id AND revoked_at IS NULL) THEN RETURN jsonb_build_object('ok',false,'reason','contact_already_linked'); END IF;
 BEGIN
  INSERT INTO public.customer_contact_links(contact_id,user_id,linked_by) VALUES(_contact_id,r.user_id,admin) RETURNING id INTO link_id;
 EXCEPTION WHEN unique_violation THEN RETURN jsonb_build_object('ok',false,'reason','link_conflict');
 END;
 UPDATE public.customer_link_requests SET status='vinculada',contact_id=_contact_id,decided_at=now(),decided_by=admin WHERE id=r.id;
 RETURN jsonb_build_object('ok',true,'status','vinculada','linkId',link_id);
END $$;
REVOKE ALL ON FUNCTION public.admin_decide_customer_link(uuid,uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_decide_customer_link(uuid,uuid,boolean) TO authenticated;

CREATE FUNCTION public.admin_revoke_customer_link(_link_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE admin uuid:=auth.uid(); l public.customer_contact_links;
BEGIN
 IF admin IS NULL OR NOT public.has_role(admin,'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
 SELECT * INTO l FROM public.customer_contact_links WHERE id=_link_id AND revoked_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','not_active'); END IF;
 UPDATE public.customer_contact_links SET revoked_at=now(),revoked_by=admin WHERE id=l.id;
 UPDATE public.customer_link_requests SET status='desvinculada',decided_at=now(),decided_by=admin
 WHERE id=(SELECT r.id FROM public.customer_link_requests r WHERE r.user_id=l.user_id AND r.contact_id=l.contact_id AND r.status='vinculada' ORDER BY r.created_at DESC LIMIT 1);
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.admin_revoke_customer_link(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_revoke_customer_link(uuid) TO authenticated;

CREATE FUNCTION public.admin_resolve_customer_payment_request(_request_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE admin uuid:=auth.uid();
BEGIN
 IF admin IS NULL OR NOT public.has_role(admin,'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
 UPDATE public.customer_payment_link_requests SET status='atendida',resolved_at=now(),resolved_by=admin WHERE id=_request_id AND status='pendiente';
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'reason','not_pending'); END IF;
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.admin_resolve_customer_payment_request(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_resolve_customer_payment_request(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.booking_payment_summary(_booking_id uuid,_environment text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE b public.bookings%ROWTYPE; ev public.activity_events%ROWTYPE; sheet public.activity_sheets%ROWTYPE; deposit public.payment_requests%ROWTYPE;
 people integer; gross bigint; discount bigint:=0; net bigint; paid bigint:=0; balance bigint; reliable boolean:=false; review boolean:=false;
 mixed_currency boolean:=false; economic text; sheet_price text; price_source text:='ninguna'; unit_cents bigint; agreed_deposit bigint;
BEGIN
 IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(),'admin'::public.app_role) AND NOT public.customer_can_access_booking(_booking_id) THEN RAISE EXCEPTION 'not_authorized'; END IF;
 IF _environment NOT IN ('sandbox','live') THEN RAISE EXCEPTION 'invalid_environment'; END IF;
 SELECT * INTO b FROM public.bookings WHERE id=_booking_id;
 IF NOT FOUND THEN RETURN jsonb_build_object('priceReliable',false,'economicState','revisar','reason','not_found'); END IF;
 IF b.number_of_people ~ '^[1-9][0-9]{0,2}$' THEN people:=b.number_of_people::integer; END IF;
 SELECT * INTO deposit FROM public.payment_requests WHERE booking_id=b.id AND environment=_environment AND kind='senal'
  AND status IN ('pendiente','pagado') AND retired_at IS NULL AND total_cents IS NOT NULL AND total_cents>0 AND amount_cents=round(total_cents*0.3)
  ORDER BY created_at ASC,id ASC LIMIT 1;
 IF FOUND THEN gross:=deposit.total_cents; agreed_deposit:=deposit.amount_cents; reliable:=true; price_source:='senal';
 ELSE
  SELECT event_row.* INTO ev FROM public.activity_event_bookings link JOIN public.activity_events event_row ON event_row.id=link.event_id WHERE link.booking_id=b.id LIMIT 1;
  IF FOUND AND people IS NOT NULL AND ev.price_cents IS NOT NULL AND ev.price_cents>0 THEN gross:=ev.price_cents::bigint*people; unit_cents:=ev.price_cents; reliable:=true; price_source:='salida';
  ELSE
   SELECT * INTO sheet FROM public.activity_sheets WHERE booking_id=b.id AND accepted_at IS NOT NULL ORDER BY accepted_at DESC,created_at DESC LIMIT 1;
   sheet_price:=sheet.content->>'pricePerPersonEuros';
   IF sheet.accepted_at IS NOT NULL AND people IS NOT NULL AND sheet_price ~ '^[0-9]+([.,][0-9]{1,2})?$' AND replace(sheet_price,',','.')::numeric>0 THEN
    unit_cents:=round(replace(sheet_price,',','.')::numeric*100)::bigint; gross:=unit_cents*people; reliable:=true; price_source:='ficha'; END IF;
  END IF;
 END IF;
 SELECT coalesce(sum(amount_cents),0),coalesce(bool_or(lower(currency)<>'eur'),false) INTO paid,mixed_currency FROM public.payment_requests WHERE booking_id=b.id AND environment=_environment AND status='pagado';
 IF reliable THEN
  IF b.discount_percent>0 THEN discount:=least(gross,round(gross*b.discount_percent/100.0)::bigint); ELSE discount:=least(gross,greatest(0,coalesce(b.discount_cents,0))::bigint); END IF;
  net:=greatest(0,gross-discount); balance:=net-paid; review:=mixed_currency OR balance<0;
  economic:=CASE WHEN balance<0 OR mixed_currency THEN 'revisar' WHEN balance=0 THEN 'liquidada' WHEN paid>0 THEN 'parcial' ELSE 'sin_pago' END;
 ELSE net:=NULL; balance:=NULL; review:=true; economic:='revisar'; END IF;
 RETURN jsonb_build_object('bookingId',b.id,'environment',_environment,'currency','eur','grossCents',gross,
  'discountCents',CASE WHEN reliable THEN discount ELSE NULL END,'discountPercent',CASE WHEN reliable AND b.discount_percent>0 THEN b.discount_percent ELSE 0 END,
  'totalCents',net,'paidCents',paid,'balanceCents',balance,'unitCents',unit_cents,'depositCents',agreed_deposit,'participants',people,'priceSource',price_source,
  'priceReliable',reliable,'economicState',economic,'reviewRequired',review,'bookingStatus',b.status);
END $function$;
REVOKE ALL ON FUNCTION public.booking_payment_summary(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.booking_payment_summary(uuid,text) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.payment_request_block_reason(_payment_request_id uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE pr public.payment_requests%ROWTYPE; b public.bookings%ROWTYPE; c public.contact_submissions%ROWTYPE; summary jsonb; balance bigint;
BEGIN
 IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(),'admin'::public.app_role) AND NOT public.customer_can_access_payment(_payment_request_id) THEN RAISE EXCEPTION 'not_authorized'; END IF;
 SELECT * INTO pr FROM public.payment_requests WHERE id=_payment_request_id;
 IF NOT FOUND THEN RETURN 'not_found'; END IF;
 IF pr.status='pagado' THEN RETURN 'already_paid'; END IF;
 IF pr.retired_at IS NOT NULL OR pr.status='retirado' THEN RETURN 'retired'; END IF;
 IF pr.status<>'pendiente' THEN RETURN 'status_not_payable'; END IF;
 IF pr.expires_at<=now() THEN RETURN 'expired'; END IF;
 IF pr.booking_id IS NOT NULL THEN
  SELECT * INTO b FROM public.bookings WHERE id=pr.booking_id;
  IF NOT FOUND THEN RETURN 'booking_not_found'; END IF;
  IF b.status='cancelada' THEN RETURN 'booking_cancelled'; END IF;
  IF pr.collection_final THEN
   IF pr.payment_channel<>'stripe' THEN RETURN 'external_payment'; END IF;
   IF public.final_collection_reason(pr.booking_id,pr.environment) IS NOT NULL THEN RETURN public.final_collection_reason(pr.booking_id,pr.environment); END IF;
   summary:=public.booking_payment_summary(pr.booking_id,pr.environment);
   IF pr.amount_cents IS DISTINCT FROM (summary->>'balanceCents')::integer THEN RETURN 'amount_changed'; END IF;
  END IF;
  IF pr.kind='manual' THEN
   IF EXISTS(SELECT 1 FROM public.payment_requests other WHERE other.booking_id=pr.booking_id AND other.environment=pr.environment AND other.id<>pr.id AND other.status='pagado' AND other.paid_at IS NOT NULL AND other.paid_at>=pr.created_at) THEN RETURN 'superseded_by_payment'; END IF;
   IF EXISTS(SELECT 1 FROM public.payment_requests other WHERE other.booking_id=pr.booking_id AND other.environment=pr.environment AND other.id<>pr.id AND other.status='pendiente' AND other.retired_at IS NULL AND other.expires_at>now() AND (other.created_at,other.id)>(pr.created_at,pr.id)) THEN RETURN 'duplicate_pending'; END IF;
   summary:=public.booking_payment_summary(pr.booking_id,pr.environment);
   IF pr.purpose='booking_deposit_confirmation' AND NOT coalesce((summary->>'priceReliable')::boolean,false) THEN RETURN 'price_unconfirmed'; END IF;
   IF coalesce((summary->>'priceReliable')::boolean,false) THEN balance:=(summary->>'balanceCents')::bigint; IF balance<=0 THEN RETURN 'already_settled'; END IF; IF pr.amount_cents>balance THEN RETURN 'amount_exceeds_balance'; END IF; END IF;
  END IF;
 ELSIF pr.contact_id IS NOT NULL THEN
  SELECT * INTO c FROM public.contact_submissions WHERE id=pr.contact_id;
  IF NOT FOUND THEN RETURN 'contact_not_found'; END IF;
  IF c.status='cancelada' THEN RETURN 'contact_cancelled'; END IF;
 END IF;
 RETURN NULL;
END $function$;
REVOKE ALL ON FUNCTION public.payment_request_block_reason(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.payment_request_block_reason(uuid) TO authenticated,service_role;
