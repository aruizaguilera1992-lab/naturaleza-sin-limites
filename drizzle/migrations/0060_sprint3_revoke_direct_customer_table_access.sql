REVOKE ALL ON TABLE public.customer_profiles FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.customer_link_requests FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.customer_contact_links FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.customer_payment_link_requests FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.customer_profiles TO service_role;
GRANT ALL ON TABLE public.customer_link_requests TO service_role;
GRANT ALL ON TABLE public.customer_contact_links TO service_role;
GRANT ALL ON TABLE public.customer_payment_link_requests TO service_role;