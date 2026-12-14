import { PGlite } from "npm:@electric-sql/pglite@0.3.14";
import { assert, assertEquals, assertRejects } from "jsr:@std/assert@1";

const ADMIN = "10000000-0000-4000-8000-000000000001";
const CLIENT_A = "20000000-0000-4000-8000-000000000001";
const CLIENT_B = "20000000-0000-4000-8000-000000000002";
const CLIENT_C = "20000000-0000-4000-8000-000000000003";
const UNVERIFIED = "20000000-0000-4000-8000-000000000004";
const CONTACT_A = "30000000-0000-4000-8000-000000000001";
const CONTACT_B = "30000000-0000-4000-8000-000000000002";
const CONTACT_WITHOUT_EMAIL = "30000000-0000-4000-8000-000000000003";
const CONTACT_UNVERIFIED = "30000000-0000-4000-8000-000000000004";

Deno.test("sprint 3: fechas date, pagos elegibles, dos clientes, CRM y revocación", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE TABLE auth.users(id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb DEFAULT '{}'::jsonb);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
      CREATE TYPE public.app_role AS ENUM ('admin');
      CREATE FUNCTION public.has_role(uuid, public.app_role) RETURNS boolean LANGUAGE sql AS $$SELECT $1 = '${ADMIN}'::uuid$$;
      CREATE TABLE public.contact_flow_calls(contact_id uuid, action text, booking_id uuid);
      CREATE FUNCTION public.advance_contact(uuid, text, text, text, uuid) RETURNS void LANGUAGE plpgsql AS 'BEGIN INSERT INTO public.contact_flow_calls VALUES ($1, $3, $5); END';
      CREATE TABLE public.bookings(
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), activity text NOT NULL, contact text NOT NULL DEFAULT '',
        preferred_date date, event_id uuid, number_of_people text, discount_percent integer NOT NULL DEFAULT 0,
        discount_cents integer NOT NULL DEFAULT 0, status text NOT NULL DEFAULT 'nueva', paid_amount_cents integer,
        paid_at timestamptz, payment_reference text, contact_id uuid, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE public.contact_submissions(
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), status text NOT NULL DEFAULT 'nueva', paid_amount_cents integer,
        paid_at timestamptz, payment_reference text
      );
      CREATE TABLE public.payment_requests(
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), booking_id uuid, contact_id uuid,
        token text NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
        amount_cents integer NOT NULL, total_cents integer, kind text NOT NULL DEFAULT 'manual', currency text NOT NULL DEFAULT 'eur',
        concept text NOT NULL, customer_email text, status text NOT NULL DEFAULT 'pendiente', environment text NOT NULL DEFAULT 'sandbox',
        stripe_session_id text, stripe_payment_intent_id text, payment_reference text, paid_at timestamptz,
        expires_at timestamptz NOT NULL DEFAULT now() + interval '14 days', checkout_generation integer NOT NULL DEFAULT 0,
        checkout_session_expired_at timestamptz, checkout_created_at timestamptz, last_error text,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE public.activity_sheets(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), booking_id uuid, accepted_at timestamptz, content jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now());
      CREATE TABLE public.activity_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), category text NOT NULL, slug text NOT NULL, title text NOT NULL, starts_at timestamptz NOT NULL, price_cents integer, status text NOT NULL);
      CREATE TABLE public.activity_event_bookings(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid NOT NULL, booking_id uuid NOT NULL, participants integer NOT NULL, state text NOT NULL, hold_expires_at timestamptz);
      CREATE TABLE public.notification_log(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text, channel text, recipient text, subject text, status text, dedupe_key text UNIQUE, provider_idempotency_key text, payload jsonb, payment_request_id uuid, booking_id uuid, contact_id uuid);
      INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
        ('${ADMIN}','admin.local',now(),'{}'),
        ('${CLIENT_A}','a.local',now(),'{"full_name":"Titular A"}'),
        ('${CLIENT_B}','b.local',now(),'{"full_name":"Titular B"}'),
        ('${CLIENT_C}','c.local',now(),'{"full_name":"Titular C"}'),
        ('${UNVERIFIED}','unverified.local',NULL,'{}');
      INSERT INTO public.contact_submissions(id) VALUES ('${CONTACT_A}'),('${CONTACT_B}'),('${CONTACT_WITHOUT_EMAIL}'),('${CONTACT_UNVERIFIED}');
    `);
    for (const file of [
      "0050_sprint1_booking_payment_integrity", "0051_sprint1_payment_summary_and_dossier_guard",
      "0052_sprint1_original_deposit_price_precedence", "0053_sprint2_final_collections",
      "0054_sprint2_verified_retirement_lock", "0055_sprint2_collection_evidence_protection",
      "0056_sprint2_channel_amount_minimum", "0057_sprint3_customer_accounts", "0058_sprint3_final_collection_customer_guard",
      "0059_sprint3_profile_phone_update", "0060_sprint3_revoke_direct_customer_table_access",
      "0061_sprint3_customer_dates_and_payment_guards", "0062_sprint3_pending_links_admin_only",
      "0063_sprint3_preserve_private_initial_deposit",
    ]) await db.exec(await Deno.readTextFile(`drizzle/migrations/${file}.sql`));

    const asUser = async (user: string | null) => db.exec(user ? `SELECT set_config('test.uid','${user}',false)` : `SELECT set_config('test.uid','',false)`);
    const call = async <T = any>(sql: string, args: unknown[] = []) => (await db.query<{ r: T }>(`SELECT ${sql} AS r`, args)).rows[0].r;
    const makeBooking = async (contact: string | null, date: string | null, amount = 9000, status = "confirmada", withPrice = true) => {
      const id = crypto.randomUUID();
      await db.query(`INSERT INTO public.bookings(id,activity,preferred_date,number_of_people,status,contact_id) VALUES($1,'Actividad',$2,'1',$4,$3)`, [id, date, contact, status]);
      if (withPrice) await db.query(`INSERT INTO public.activity_sheets(booking_id,accepted_at,content) VALUES($1,now(),$2::jsonb)`, [id, JSON.stringify({ pricePerPersonEuros: amount / 100 })]);
      return id;
    };
    const pendingPayment = async (booking: string, token: string, amount = 1000) => {
      await db.query(`INSERT INTO public.payment_requests(booking_id,token,amount_cents,concept,environment,expires_at) VALUES($1,$2,$3,'Pendiente','sandbox',now()+interval '2 days')`, [booking, token, amount]);
    };
    const requestLink = async (user: string) => {
      await asUser(user);
      assertEquals((await call(`public.get_my_customer_account()`)).ok, true);
      return await call(`public.request_customer_contact_link()`);
    };

    await asUser(ADMIN);
    await db.query(`INSERT INTO public.customer_contact_links(contact_id,user_id) VALUES($1,$2)`, [CONTACT_UNVERIFIED, UNVERIFIED]);
    const unverifiedBooking = await makeBooking(CONTACT_UNVERIFIED, "2099-12-20");
    await pendingPayment(unverifiedBooking, "unverified-payment");
    await asUser(UNVERIFIED);
    assertEquals((await call(`public.get_my_customer_account()`)).reason, "email_unverified");
    assertEquals((await call(`public.get_my_customer_bookings('sandbox')`)).reason, "email_unverified");
    assertEquals((await call(`public.request_customer_contact_link()`)).reason, "email_unverified");
    assertEquals((await call(`public.request_customer_payment_link($1,'sandbox')`, [unverifiedBooking])).reason, "email_unverified");
    await assertRejects(() => call(`public.booking_payment_summary($1,'sandbox')`, [unverifiedBooking]), Error, "not_authorized");
    await assertRejects(() => call(`public.payment_request_block_reason((SELECT id FROM public.payment_requests WHERE token='unverified-payment'))`), Error, "not_authorized");
    await asUser(null);
    assertEquals((await call(`public.get_my_customer_account()`)).reason, "not_authenticated");
    assertEquals((await call(`public.get_my_customer_bookings('sandbox')`)).reason, "not_authenticated");

    const requestA = (await requestLink(CLIENT_A)).requestId;
    const requestB = (await requestLink(CLIENT_B)).requestId;
    assertEquals((await requestLink(CLIENT_A)).reused, true);
    await asUser(CLIENT_B);
    await assertRejects(() => call(`public.admin_customer_link_pending_count()`), Error, "not_authorized");
    await asUser(ADMIN);
    assertEquals(await call(`public.admin_customer_link_pending_count()`), 2);
    await asUser(CLIENT_A);
    assertEquals((await call(`public.update_my_customer_profile('Nombre propio','+34 600 000 000',ARRAY['barranquismo','espeleologia'])`)).ok, true);
    assertEquals((await call(`public.update_my_customer_profile('','',ARRAY['barranquismo'])`)).reason, "invalid");
    assertEquals((await call(`public.update_my_customer_profile('Nombre','',ARRAY['marketing'])`)).reason, "invalid");

    const denied = (await requestLink(CLIENT_C)).requestId;
    await asUser(ADMIN);
    assertEquals((await call(`public.admin_decide_customer_link($1,$2,false)`, [denied, CONTACT_WITHOUT_EMAIL])).status, "denegada");
    assertEquals((await call(`public.admin_decide_customer_link($1,$2,true)`, [requestA, CONTACT_A])).ok, true);
    assertEquals((await call(`public.admin_decide_customer_link($1,$2,true)`, [requestB, CONTACT_B])).ok, true);
    assertEquals((await requestLink(CLIENT_A)).reason, "already_linked");
    const secondC = (await requestLink(CLIENT_C)).requestId;
    await asUser(ADMIN);
    assertEquals((await call(`public.admin_decide_customer_link($1,$2,true)`, [secondC, CONTACT_B])).reason, "contact_already_linked");
    assertEquals((await call(`public.admin_decide_customer_link($1,$2,true)`, [secondC, CONTACT_WITHOUT_EMAIL])).ok, true);
    assertEquals(await call(`public.admin_customer_link_pending_count()`), 0);

    const upcomingA = await makeBooking(CONTACT_A, "2099-12-20");
    const pastA = await makeBooking(CONTACT_A, "2020-01-10");
    const noDateA = await makeBooking(CONTACT_A, null);
    const ownB = await makeBooking(CONTACT_B, "2099-12-21");
    await makeBooking(null, "2099-12-22");
    const outingA = crypto.randomUUID();
    const eventId = crypto.randomUUID();
    await db.query(`INSERT INTO public.activity_events(id,category,slug,title,starts_at,price_cents,status) VALUES($1,'espeleologia','prueba','Salida','2099-12-21T10:30:00+02:00',9000,'publicada')`, [eventId]);
    await db.query(`INSERT INTO public.bookings(id,activity,preferred_date,event_id,number_of_people,status,contact_id) VALUES($1,'Salida',NULL,$2,'1','confirmada',$3)`, [outingA, eventId, CONTACT_A]);
    await db.query(`INSERT INTO public.activity_event_bookings(event_id,booking_id,participants,state) VALUES($1,$2,1,'confirmada')`, [eventId, outingA]);
    const initialDepositA = await makeBooking(CONTACT_A, "2099-12-23");
    await db.query(`INSERT INTO public.payment_requests(booking_id,token,amount_cents,total_cents,kind,concept,environment,expires_at) VALUES($1,'initial-deposit',2700,9000,'senal','Señal inicial','sandbox',now()+interval '2 days')`, [initialDepositA]);
    const cancelledA = await makeBooking(CONTACT_A, "2099-12-24", 9000, "cancelada");
    const incidentA = await makeBooking(CONTACT_A, "2099-12-25", 9000, "incidencia_plazas");
    const settledA = await makeBooking(CONTACT_A, "2020-01-11");
    const reviewA = await makeBooking(CONTACT_A, "2020-01-12");
    const unreliableA = await makeBooking(CONTACT_A, "2099-12-26", 9000, "confirmada", false);
    for (const [booking, token] of [[cancelledA,"cancelled-payment"],[incidentA,"incident-payment"],[settledA,"settled-payment"],[reviewA,"review-payment"],[unreliableA,"unreliable-payment"]]) await pendingPayment(booking, token);
    await db.query(`INSERT INTO public.payment_requests(booking_id,amount_cents,concept,status,paid_at,environment,created_at) VALUES($1,2700,'Señal','pagado',now()-interval '2 days','sandbox',now()-interval '2 days')`, [upcomingA]);
    await db.query(`INSERT INTO public.payment_requests(booking_id,amount_cents,concept,status,paid_at,environment,created_at) VALUES($1,5000,'Otro entorno','pagado',now(),'live',now())`, [upcomingA]);
    await db.query(`INSERT INTO public.payment_requests(booking_id,amount_cents,concept,status,paid_at,environment) VALUES($1,9000,'Liquidada','pagado',now(),'sandbox')`, [settledA]);
    await db.query(`INSERT INTO public.payment_requests(booking_id,amount_cents,concept,status,paid_at,environment) VALUES($1,10000,'Exceso','pagado',now(),'sandbox')`, [reviewA]);
    await db.query(`INSERT INTO public.payment_requests(booking_id,token,amount_cents,concept,environment,expires_at,created_at) VALUES($1,'expired-own',1000,'Caducado','sandbox',now()-interval '1 day',now()-interval '3 days')`, [pastA]);
    await db.query(`INSERT INTO public.payment_requests(booking_id,token,amount_cents,concept,environment,expires_at,created_at) VALUES($1,'valid-own',6300,'Saldo','sandbox',now()+interval '2 days',now())`, [upcomingA]);
    await db.query(`INSERT INTO public.payment_requests(booking_id,token,amount_cents,concept,environment,expires_at) VALUES($1,'other-client',1000,'Ajeno','sandbox',now()+interval '2 days')`, [ownB]);
    await db.query(`INSERT INTO public.payment_requests(booking_id,token,amount_cents,concept,environment,expires_at) VALUES($1,'other-environment',1000,'Live','live',now()+interval '2 days')`, [upcomingA]);

    await asUser(CLIENT_A);
    const mine = await call(`public.get_my_customer_bookings('sandbox')`);
    assert(mine.bookings.every((booking: any) => booking.id !== ownB));
    const byId = (id: string, rows = mine.bookings) => rows.find((booking: any) => booking.id === id);
    const current = byId(upcomingA);
    assertEquals(current.date, "2099-12-20");
    assertEquals(current.summary.totalCents, 9000);
    assertEquals(current.summary.paidCents, 2700);
    assertEquals(current.summary.balanceCents, 6300);
    assertEquals(current.payment.token, "valid-own");
    assertEquals(byId(pastA).payment, null);
    assertEquals(byId(noDateA).date, null);
    assertEquals(byId(noDateA).summary.balanceCents, 9000);
    assertEquals(byId(outingA).date, "2099-12-21T08:30:00.000Z");
    assertEquals(byId(outingA).summary.balanceCents, 9000);
    assertEquals(byId(initialDepositA).payment.token, "initial-deposit");
    assertEquals(byId(initialDepositA).payment.amountCents, 2700);
    for (const [id, reason] of [[cancelledA,"booking_cancelled"],[incidentA,"seat_incident"],[settledA,"no_balance"],[reviewA,"review_required"],[unreliableA,"price_unconfirmed"]]) {
      assertEquals(byId(id).payment, null);
      assertEquals((await call(`public.request_customer_payment_link($1,'sandbox')`, [id])).reason, reason);
    }
    const live = await call(`public.get_my_customer_bookings('live')`);
    assertEquals(byId(upcomingA, live.bookings).summary.paidCents, 5000);
    assertEquals(byId(upcomingA, live.bookings).summary.balanceCents, 4000);
    assertEquals(byId(upcomingA, live.bookings).payment.token, "other-environment");
    await assertRejects(() => call(`public.booking_payment_summary($1,'sandbox')`, [ownB]), Error, "not_authorized");
    await assertRejects(() => call(`public.payment_request_block_reason((SELECT id FROM public.payment_requests WHERE token='other-client'))`), Error, "not_authorized");
    const beforeRequests = (await db.query<{ n: number }>(`SELECT count(*)::int n FROM public.payment_requests`)).rows[0].n;
    assertEquals((await call(`public.request_customer_payment_link($1,'sandbox')`, [upcomingA])).reason, "existing_link");
    assertEquals((await call(`public.request_customer_payment_link($1,'sandbox')`, [pastA])).ok, true);
    assertEquals((await call(`public.request_customer_payment_link($1,'sandbox')`, [pastA])).reused, true);
    assertEquals((await call(`public.request_customer_payment_link($1,'live')`, [pastA])).ok, true);
    assertEquals((await call(`public.request_customer_payment_link($1,'sandbox')`, [ownB])).reason, "not_available");
    assertEquals((await db.query<{ n: number }>(`SELECT count(*)::int n FROM public.payment_requests`)).rows[0].n, beforeRequests);
    assertEquals((await db.query<{ n: number }>(`SELECT count(*)::int n FROM public.customer_payment_link_requests`)).rows[0].n, 2);

    await asUser(CLIENT_B);
    const other = await call(`public.get_my_customer_bookings('sandbox')`);
    assertEquals(other.bookings.map((booking: any) => booking.id), [ownB]);
    assertEquals(other.bookings[0].payment.token, "other-client");

    await asUser(ADMIN);
    const adminView = await call(`public.admin_get_contact_customer_account($1)`, [CONTACT_A]);
    assertEquals(adminView.linked.email, "a.local");
    assertEquals(adminView.paymentRequests.filter((request: any) => request.bookingId === pastA).map((request: any) => request.environment).sort(), ["live", "sandbox"]);
    assertEquals(JSON.stringify(adminView).includes("admin_notes"), false);
    const linkId = adminView.linked.linkId;
    assertEquals((await call(`public.admin_revoke_customer_link($1)`, [linkId])).ok, true);
    assertEquals((await db.query<{ n: number }>(`SELECT count(*)::int n FROM public.customer_payment_link_requests WHERE user_id='${CLIENT_A}' AND status='pendiente'`)).rows[0].n, 0);
    await db.query(`UPDATE public.customer_contact_links SET revoked_at=now() WHERE user_id='${CLIENT_B}' AND revoked_at IS NULL`);
    await db.query(`INSERT INTO public.customer_contact_links(contact_id,user_id,linked_by) VALUES($1,$2,$3)`, [CONTACT_A, CLIENT_B, ADMIN]);
    const nextHolder = await call(`public.admin_get_contact_customer_account($1)`, [CONTACT_A]);
    assertEquals(nextHolder.linked.email, "b.local");
    assertEquals(nextHolder.paymentRequests, []);
    await asUser(CLIENT_A);
    assertEquals((await call(`public.get_my_customer_bookings('sandbox')`)).bookings, []);
    assertEquals((await call(`public.get_my_customer_account()`)).linkStatus, "desvinculada");
    await assertRejects(() => call(`public.booking_payment_summary($1,'sandbox')`, [upcomingA]), Error, "not_authorized");
    assertEquals((await call(`public.request_customer_payment_link($1,'sandbox')`, [pastA])).reason, "not_available");

    await asUser(CLIENT_B);
    await assertRejects(() => call(`public.admin_get_contact_customer_account($1)`, [CONTACT_B]), Error, "not_authorized");
    await assertRejects(() => call(`public.admin_revoke_customer_link($1)`, [linkId]), Error, "not_authorized");
    for (const table of ["customer_profiles", "customer_link_requests", "customer_contact_links", "customer_payment_link_requests"]) {
      assertEquals((await db.query<{ allowed: boolean }>(`SELECT has_table_privilege('authenticated','public.${table}','SELECT') allowed`)).rows[0].allowed, false);
      assertEquals((await db.query<{ allowed: boolean }>(`SELECT has_table_privilege('anon','public.${table}','SELECT') allowed`)).rows[0].allowed, false);
    }
  } finally { await db.close(); }
});
