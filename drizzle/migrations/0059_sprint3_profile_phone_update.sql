CREATE OR REPLACE FUNCTION public.update_my_customer_profile(_full_name text,_phone text,_interests text[]) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); name text:=trim(coalesce(_full_name,'')); phone_value text:=nullif(trim(coalesce(_phone,'')),''); clean text[];
BEGIN
 IF uid IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','not_authenticated'); END IF;
 IF NOT public.customer_email_verified(uid) THEN RETURN jsonb_build_object('ok',false,'reason','email_unverified'); END IF;
 SELECT array_agg(DISTINCT value ORDER BY value) INTO clean FROM unnest(coalesce(_interests,'{}'::text[])) value;
 clean:=coalesce(clean,'{}'::text[]);
 IF char_length(name) NOT BETWEEN 2 AND 120 OR (phone_value IS NOT NULL AND phone_value !~ '^\+?[0-9][0-9 () ./-]{7,28}$')
   OR cardinality(clean)>5 OR EXISTS(SELECT 1 FROM unnest(clean) i WHERE i NOT IN ('barranquismo','vias-ferratas','espeleologia','escalada','vertigo-sapiens'))
 THEN RETURN jsonb_build_object('ok',false,'reason','invalid'); END IF;
 INSERT INTO public.customer_profiles(user_id,full_name,phone,interests,updated_at) VALUES(uid,name,phone_value,clean,now())
 ON CONFLICT(user_id) DO UPDATE SET full_name=name,phone=phone_value,interests=clean,updated_at=now();
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.update_my_customer_profile(text,text,text[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.update_my_customer_profile(text,text,text[]) TO authenticated;