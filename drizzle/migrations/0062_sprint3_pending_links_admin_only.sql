CREATE OR REPLACE FUNCTION public.admin_customer_link_pending_count() RETURNS integer
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'not_authorized'; END IF;
 RETURN (SELECT count(*)::integer FROM public.customer_link_requests WHERE status='pendiente');
END $$;
REVOKE ALL ON FUNCTION public.admin_customer_link_pending_count() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_customer_link_pending_count() TO authenticated;