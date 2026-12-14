import { PGlite } from "npm:@electric-sql/pglite@0.3.14";
import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
for (const legacyMinimum of [true, false]) Deno.test(`sprint 2: final collections, external partials, locks, environments and admin permissions (legacy minimum: ${legacyMinimum})`, async () => {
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
        preferred_date date DEFAULT '2026-12-20', event_id uuid, number_of_people text, discount_percent integer NOT NULL DEFAULT 0,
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

    if (legacyMinimum) await db.exec('ALTER TABLE public.payment_requests ADD CONSTRAINT payment_requests_amount_cents_check CHECK(amount_cents>=50)');
    for (const file of ['0050_sprint1_booking_payment_integrity','0051_sprint1_payment_summary_and_dossier_guard','0052_sprint1_original_deposit_price_precedence','0053_sprint2_final_collections','0054_sprint2_verified_retirement_lock','0055_sprint2_collection_evidence_protection','0056_sprint2_channel_amount_minimum']) await db.exec(await Deno.readTextFile(`drizzle/migrations/${file}.sql`));
    const admin='10000000-0000-4000-8000-000000000001';
    await db.exec(`CREATE OR REPLACE FUNCTION public.has_role(uuid,public.app_role) RETURNS boolean LANGUAGE sql AS 'SELECT $1 = ''${admin}''::uuid';`);
    const call = async (sql:string,args:unknown[]=[]) => (await db.query<{r:any}>(`SELECT ${sql} AS r`,args)).rows[0].r;
    const booking = async (gross:number,discount=0,status='confirmada') => {
      const id=crypto.randomUUID();
      await db.query(`INSERT INTO bookings(id,activity,contact,number_of_people,discount_percent,status) VALUES($1,'Actividad ficticia','example.test','1',$2,$3)`,[id,discount,status]);
      await db.query(`INSERT INTO activity_sheets(booking_id,accepted_at,content) VALUES($1,now(),$2::jsonb)`,[id,JSON.stringify({pricePerPersonEuros:gross/100})]);
      return id;
    };
    const paid = async (id:string,amount:number,env='sandbox') => db.query(`INSERT INTO payment_requests(booking_id,amount_cents,concept,status,paid_at,environment) VALUES($1,$2,'Previo','pagado',now()-interval '1 day',$3)`,[id,amount,env]);
    const final = (id:string,env='sandbox',user=admin) => call('prepare_final_collection($1,$2,$3)',[id,env,user]);
    const reason = (id:string,env='sandbox') => call('final_collection_reason($1,$2)',[id,env]);
    const external = (id:string,amount:number,key=crypto.randomUUID(),channel='bizum',env='sandbox',user=admin,date='2026-12-14T12:00:00Z') => call('record_external_collection($1,$2,$3,$4,$5,$6,$7,$8)',[id,env,channel,amount,date,'',key,user]);
    const centsBooking=await booking(9000);
    assertEquals((await external(centsBooking,8975,crypto.randomUUID(),'efectivo')).summary.balanceCents,25);
    assertEquals((await final(centsBooking)).reason,'stripe_minimum');
    await assertRejects(()=>db.query(`INSERT INTO payment_requests(booking_id,amount_cents,concept,payment_channel) VALUES($1,25,'Stripe 25','stripe')`,[centsBooking]), Error, 'payment_requests_channel_amount_check');
    const lastQuarter=await external(centsBooking,25,crypto.randomUUID(),'efectivo');
    assertEquals(lastQuarter.ok,true);assertEquals(lastQuarter.summary.paidCents,9000);assertEquals(lastQuarter.summary.balanceCents,0);
    assertEquals(await reason(centsBooking),'already_settled');
    const cent=await booking(100);
    assertEquals((await external(cent,1,crypto.randomUUID(),'bizum')).summary.balanceCents,99);
    assertEquals((await external(cent,0,crypto.randomUUID(),'efectivo')).reason,'invalid_parameters');
    await assertRejects(()=>db.query(`INSERT INTO payment_requests(booking_id,amount_cents,concept) VALUES($1,0,'Stripe cero')`,[cent]));
    const b90=await booking(9000);await paid(b90,2700);
    const f=await final(b90);assertEquals(f.request.amount_cents,6300);
    const repeat=await final(b90);assertEquals(repeat.request.id,f.request.id);assertEquals(repeat.reused,true);
    assertEquals((await external(b90,2000)).reason,'existing_pending');
    await call('prepare_manual_checkout($1,0)',[f.request.token]);
    assertEquals((await call('retire_verified_collection($1,$2,true,$3,NULL,NULL)',[f.request.id,'admin_retired',admin])).ok,false);
    await db.query(`UPDATE payment_requests SET stripe_session_id='cs_local' WHERE id=$1`,[f.request.id]);
    const started=(await db.query<{t:string}>(`SELECT checkout_created_at::text t FROM payment_requests WHERE id=$1`,[f.request.id])).rows[0].t;
    assertEquals((await call('retire_verified_collection($1,$2,true,$3,$4,$5)',[f.request.id,'admin_retired',admin,'cs_local',started])).ok,true);
    const partialKey=crypto.randomUUID();
    const doubles=await Promise.all([external(b90,2000,partialKey),external(b90,2000,partialKey)]);
    assertEquals(doubles[0].summary.balanceCents,4300);assertEquals(doubles[1].reused,true);
    assertEquals((await external(b90,2000,partialKey)).reused,true);
    assertEquals((await external(b90,2100,partialKey)).reason,'idempotency_conflict');
    assertEquals((await external(b90,4400)).reason,'amount_exceeds_balance');
    const saldo=await final(b90);assertEquals(saldo.request.amount_cents,4300);
    const confirm=await call(`confirm_payment_request($1,$2,$3,4300,'eur','sandbox','paid',false,NULL,'[]'::jsonb)`,[saldo.request.token,'cs_local_2','pi_local_2']);
    assertEquals(confirm.applied,true);assertEquals(confirm.seat_action_required,false);assertEquals(confirm.summary.balanceCents,0);
    assertEquals((await final(b90)).reason,'already_settled');
    assertEquals((await call(`confirm_payment_request($1,$2,$3,4300,'eur','sandbox','paid',false,NULL,'[]'::jsonb)`,[saldo.request.token,'cs_local_2','pi_local_2'])).reason,'already_paid');
    const private81=await booking(9000,10);const full=await final(private81);assertEquals(full.request.amount_cents,8100);
    const settled=await call(`confirm_payment_request($1,$2,$3,8100,'eur','sandbox','paid',false,NULL,'[]'::jsonb)`,[full.request.token,'cs_private','pi_private']);assertEquals(settled.seat_action_required,false);assertEquals(settled.additional_payment,true);
    const old=await booking(27000,10);await paid(old,16200);
    await db.query(`INSERT INTO payment_requests(booking_id,amount_cents,concept) VALUES($1,7290,'Enlace viejo')`,[old]);
    assertEquals((await final(old)).reason,'existing_pending');
    const oldPr=(await db.query<{id:string}>(`SELECT id FROM payment_requests WHERE booking_id=$1 AND status='pendiente'`,[old])).rows[0].id;
    assertEquals((await call('retire_verified_collection($1,$2,true,$3,NULL,NULL)',[oldPr,'admin_retired',admin])).ok,true);
    assertEquals((await final(old)).request.amount_cents,8100);
    const mixed=await booking(9000);const k=crypto.randomUUID();
    assertEquals((await external(mixed,3000,k)).summary.balanceCents,6000);
    assertEquals((await external(mixed,3000,k)).reused,true);
    assertEquals((await external(mixed,6000,crypto.randomUUID(),'efectivo')).summary.balanceCents,0);
    assertEquals(await reason(mixed),'already_settled');
    await assertRejects(()=>db.query(`UPDATE payment_requests SET amount_cents=1 WHERE booking_id=$1 AND payment_channel='bizum'`,[mixed]));
    await assertRejects(()=>db.query(`DELETE FROM payment_requests WHERE booking_id=$1 AND payment_channel='efectivo'`,[mixed]));
    assertEquals((await call(`booking_payment_summary($1,'live')`,[mixed])).paidCents,0);
    assertEquals((await final(await booking(9000,0,'cancelada'))).reason,'booking_cancelled');
    assertEquals((await final(await booking(9000,0,'nueva'))).reason,'booking_unconfirmed');
    assertEquals((await final(await booking(9000,0,'incidencia_plazas'))).reason,'seat_incident');
    const unknown=await booking(0);assertEquals(await reason(unknown),'price_unconfirmed');
    const reviewed=await booking(9000);await db.query(`INSERT INTO payment_requests(booking_id,amount_cents,concept,review_required) VALUES($1,100,'Revisión',true)`,[reviewed]);assertEquals(await reason(reviewed),'payment_review');
    const seat=await booking(9000);const eid=crypto.randomUUID();await db.query(`INSERT INTO activity_events(id,category,slug,title,starts_at,status,price_cents) VALUES($1,'ferratas','local','Salida ficticia',now(),'publicada',9000)`,[eid]);await db.query(`INSERT INTO activity_event_bookings(event_id,booking_id,participants,state) VALUES($1,$2,1,'bloqueada')`,[eid,seat]);assertEquals(await reason(seat),'seats_unconfirmed');
    await assertRejects(()=>final(private81,'sandbox','20000000-0000-4000-8000-000000000002'));
  } finally {await db.close();}
});
