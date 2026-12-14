import { PGlite } from "npm:@electric-sql/pglite@0.3.14";

// Real SQL against a disposable local database: no project rows, network,
// provider sessions, emails or charges. The scenario script also rolls back.
Deno.test("sprint 1: balances, obsolete links, idempotency and protected bookings", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon;
      CREATE ROLE authenticated;
      CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS 'SELECT NULL::uuid';
      CREATE TYPE public.app_role AS ENUM ('admin');
      CREATE FUNCTION public.has_role(uuid, public.app_role) RETURNS boolean LANGUAGE sql AS 'SELECT true';
      CREATE TABLE public.contact_flow_calls(contact_id uuid, action text, booking_id uuid);
      CREATE FUNCTION public.advance_contact(uuid, text, text, text, uuid) RETURNS void
        LANGUAGE plpgsql AS 'BEGIN INSERT INTO public.contact_flow_calls VALUES ($1, $3, $5); END';

      CREATE TABLE public.bookings(
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), activity text NOT NULL, contact text NOT NULL,
        number_of_people text, discount_percent integer NOT NULL DEFAULT 0,
        discount_cents integer NOT NULL DEFAULT 0, status text NOT NULL DEFAULT 'nueva',
        paid_amount_cents integer, paid_at timestamptz, payment_reference text, contact_id uuid,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE public.contact_submissions(
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), status text NOT NULL DEFAULT 'nueva',
        paid_amount_cents integer, paid_at timestamptz, payment_reference text
      );
      CREATE TABLE public.payment_requests(
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), booking_id uuid, contact_id uuid,
        token text NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
        amount_cents integer NOT NULL, total_cents integer, kind text NOT NULL DEFAULT 'manual',
        currency text NOT NULL DEFAULT 'eur', concept text NOT NULL, customer_email text,
        status text NOT NULL DEFAULT 'pendiente', environment text NOT NULL DEFAULT 'sandbox',
        stripe_session_id text, stripe_payment_intent_id text, payment_reference text,
        paid_at timestamptz, expires_at timestamptz NOT NULL DEFAULT now() + interval '14 days',
        checkout_generation integer NOT NULL DEFAULT 0, checkout_session_expired_at timestamptz,
        checkout_created_at timestamptz, last_error text,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE public.activity_sheets(
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), booking_id uuid, accepted_at timestamptz,
        content jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE public.activity_events(
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), category text NOT NULL, slug text NOT NULL,
        title text NOT NULL, starts_at timestamptz NOT NULL, price_cents integer, status text NOT NULL
      );
      CREATE TABLE public.activity_event_bookings(
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid NOT NULL, booking_id uuid NOT NULL,
        participants integer NOT NULL, state text NOT NULL, hold_expires_at timestamptz
      );
      CREATE TABLE public.notification_log(
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text, channel text, recipient text,
        subject text, status text, dedupe_key text UNIQUE, provider_idempotency_key text,
        payload jsonb, payment_request_id uuid, booking_id uuid, contact_id uuid
      );
    `);
    await db.exec(await Deno.readTextFile("drizzle/migrations/0050_sprint1_booking_payment_integrity.sql"));
    await db.exec(await Deno.readTextFile("drizzle/migrations/0051_sprint1_payment_summary_and_dossier_guard.sql"));
    await db.exec(await Deno.readTextFile("drizzle/migrations/0052_sprint1_original_deposit_price_precedence.sql"));
    await db.exec("CREATE TRIGGER payment_requests_paid AFTER UPDATE OF status ON public.payment_requests FOR EACH ROW EXECUTE FUNCTION public.trg_payment_paid();");
    await db.exec(await Deno.readTextFile("supabase/tests/sprint1_payment_integrity.sql"));
  } finally {
    await db.close();
  }
});
