import { PGlite } from "npm:@electric-sql/pglite@0.3.14";
import { assert, assertEquals } from "jsr:@std/assert@1";

const ADMIN = "10000000-0000-4000-8000-000000000001";
const CLIENT_A = "20000000-0000-4000-8000-000000000001";
const CLIENT_B = "20000000-0000-4000-8000-000000000002";
const CLIENT_C = "20000000-0000-4000-8000-000000000003";
const CONTACT_A = "30000000-0000-4000-8000-000000000001";
const CONTACT_B = "30000000-0000-4000-8000-000000000002";

Deno.test("sprint 4: asistencia expresa, libro inmutable, conciliación, entornos, revocación y canje", async () => {
  const db = new PGlite();
  try {
    await db.exec("BEGIN");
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
        ('${ADMIN}','admin.local',now(),'{}'),('${CLIENT_A}','a.local',now(),'{}'),
        ('${CLIENT_B}','b.local',now(),'{}'),('${CLIENT_C}','c.local',now(),'{}');
      INSERT INTO public.contact_submissions(id) VALUES ('${CONTACT_A}'),('${CONTACT_B}');
    `);
    for (const file of [
      "0050_sprint1_booking_payment_integrity", "0051_sprint1_payment_summary_and_dossier_guard",
      "0052_sprint1_original_deposit_price_precedence", "0053_sprint2_final_collections",
      "0054_sprint2_verified_retirement_lock", "0055_sprint2_collection_evidence_protection",
      "0056_sprint2_channel_amount_minimum", "0057_sprint3_customer_accounts", "0058_sprint3_final_collection_customer_guard",
      "0059_sprint3_profile_phone_update", "0060_sprint3_revoke_direct_customer_table_access",
      "0061_sprint3_customer_dates_and_payment_guards", "0062_sprint3_pending_links_admin_only",
      "0063_sprint3_preserve_private_initial_deposit", "0065_sprint4_loyalty_ledger", "0066_sprint4_loyalty_admin_alias", "0067_sprint4_redemption_next_booking",
      "0068_sprint4_document_immutable_ledger", "0069_sprint4_isolate_loyalty_environments",
    ]) await db.exec(await Deno.readTextFile(`drizzle/migrations/${file}.sql`));

    const asUser = async (user: string | null) => db.exec(user ? `SELECT set_config('test.uid','${user}',false)` : `SELECT set_config('test.uid','',false)`);
    const call = async <T = any>(sql: string, args: unknown[] = []) => (await db.query<{ r: T }>(`SELECT ${sql} AS r`, args)).rows[0].r;
    const makePrivate = async (contact: string, total = 9000, people = 1, status = "confirmada") => {
      const id = crypto.randomUUID();
      await db.query(`INSERT INTO public.bookings(id,activity,preferred_date,number_of_people,status,contact_id) VALUES($1,'Privada',$2,$3,$4,$5)`, [id, "2020-01-10", String(people), status, contact]);
      await db.query(`INSERT INTO public.activity_sheets(booking_id,accepted_at,content) VALUES($1,now(),$2::jsonb)`, [id, JSON.stringify({ pricePerPersonEuros: total / people / 100 })]);
      return id;
    };
    const pay = async (booking: string, amounts: number[], environment = "sandbox", total?: number) => {
      for (const [index, amount] of amounts.entries()) await db.query(
        `INSERT INTO public.payment_requests(booking_id,amount_cents,total_cents,kind,concept,status,paid_at,environment)
         VALUES($1,$2,$3,$4,'Pago temporal','pagado',now(),$5)`,
        [booking, amount, index === 0 ? total ?? null : null, index === 0 && total ? "senal" : "manual", environment],
      );
    };
    const close = async (booking: string, environment = "sandbox") => await call(`public.admin_confirm_loyalty_attendance($1,$2,true,true)`, [booking, environment]);
    const balance = async (holder: string, environment = "sandbox") => await call(`public.loyalty_available_balance($1,$2)`, [holder, environment]);
    let savepoint = 0;
    const expectError = async (operation: () => Promise<unknown>, message: string) => {
      const name = `expected_error_${++savepoint}`;
      await db.exec(`SAVEPOINT ${name}`);
      try {
        await operation();
        assert(false, `Se esperaba el error ${message}`);
      } catch (error) {
        assert(String(error).includes(message), `Error inesperado: ${String(error)}`);
      } finally {
        await db.exec(`ROLLBACK TO SAVEPOINT ${name}; RELEASE SAVEPOINT ${name}`);
      }
    };

    await asUser(ADMIN);
    await db.query(`INSERT INTO public.customer_profiles(user_id,full_name) VALUES($1,'Titular A'),($2,'Titular B')`, [CLIENT_A, CLIENT_B]);
    await db.query(`INSERT INTO public.customer_contact_links(contact_id,user_id,linked_by) VALUES($1,$2,$3),($4,$5,$3)`, [CONTACT_A, CLIENT_A, ADMIN, CONTACT_B, CLIENT_B]);

    const family = await makePrivate(CONTACT_A, 27000, 3);
    await pay(family, [8100, 18900], "sandbox", 27000);
    assertEquals(await balance(CLIENT_A), 0, "no hay abono retrospectivo automático");
    const concurrentClosures = await Promise.all([close(family), close(family)]);
    assert(concurrentClosures.every((result) => result.status === "acreditado"));
    assertEquals((await close(family)).reused, true);
    assertEquals((await db.query<{ n: number }>(`SELECT count(*)::int n FROM public.loyalty_ledger WHERE booking_id=$1 AND kind='abono_asistencia'`, [family])).rows[0].n, 1);
    assertEquals(await balance(CLIENT_A), 10, "señal + resto y tres participantes abonan solo 10");
    assertEquals((await call(`public.admin_confirm_loyalty_attendance($1,'sandbox',false,true)`, [family])).reason, "explicit_confirmation_required");

    const pending = await makePrivate(CONTACT_A);
    await pay(pending, [2700], "sandbox", 9000);
    assertEquals(await close(pending), { ok: true, status: "pendiente", reason: "payment_pending" });
    assertEquals(await balance(CLIENT_A), 10);
    await pay(pending, [6300]);
    assertEquals((await call(`public.admin_reconcile_loyalty_credit($1,'sandbox')`, [pending])).status, "acreditado");
    assertEquals((await call(`public.admin_reconcile_loyalty_credit($1,'sandbox')`, [pending])).reused, true);
    assertEquals(await balance(CLIENT_A), 20);

    const privateSettled = await makePrivate(CONTACT_A);
    await pay(privateSettled, [9000]);
    assertEquals((await close(privateSettled)).status, "acreditado", "una privada también se cierra expresamente");
    assertEquals(await balance(CLIENT_A), 30);

    const liveOnly = await makePrivate(CONTACT_A);
    await pay(liveOnly, [9000], "live");
    assertEquals((await close(liveOnly)).reason, "payment_pending");
    assertEquals((await call(`public.admin_reconcile_loyalty_credit($1,'live')`, [liveOnly])).reason, "environment_conflict");
    assertEquals(await balance(CLIENT_A), 30);

    const pastTarget = await makePrivate(CONTACT_A);
    assertEquals((await call(`public.admin_redeem_loyalty($1,$2,'sandbox','Beneficio manual concedido',true,true)`, [CONTACT_A, pastTarget])).reason, "target_not_upcoming");
    const targetA = await makePrivate(CONTACT_A, 9000, 1, "confirmada");
    await db.query(`UPDATE public.bookings SET preferred_date='2099-12-20' WHERE id=$1`, [targetA]);
    assertEquals(await balance(CLIENT_A, "live"), 0, "los puntos de pruebas no forman saldo real");
    assertEquals((await call(`public.admin_redeem_loyalty($1,$2,'live','Beneficio manual concedido',true,true)`, [CONTACT_A, targetA])).reason, "insufficient_balance", "no se financia un canje real con puntos de pruebas");
    const liveAdmin = await call(`public.admin_get_contact_loyalty($1,'live')`, [CONTACT_A]);
    assertEquals(liveAdmin.balance, 0);
    assertEquals(liveAdmin.entries.length, 0, "el historial admin real no muestra movimientos sandbox");
    assert(liveAdmin.bookings.every((b: any) => b.creditEntryId === null && b.attendanceConfirmedAt === null));
    await asUser(CLIENT_A);
    const liveCustomer = await call(`public.get_my_loyalty('live')`);
    assertEquals(liveCustomer.balance, 0);
    assertEquals(liveCustomer.entries.length, 0, "el cliente tampoco ve movimientos de otro entorno");
    await asUser(ADMIN);
    const insufficient = await call(`public.admin_redeem_loyalty($1,$2,'sandbox','Beneficio manual concedido',true,true)`, [CONTACT_A, targetA]);
    assertEquals(insufficient.ok, true, "30 puntos bastan para el primer canje");
    assertEquals(insufficient.balance, 0);
    const secondTargetA = await makePrivate(CONTACT_A);
    await db.query(`UPDATE public.bookings SET preferred_date='2099-12-21' WHERE id=$1`, [secondTargetA]);
    assertEquals((await call(`public.admin_redeem_loyalty($1,$2,'sandbox','Beneficio manual concedido',true,true)`, [CONTACT_A, secondTargetA])).reason, "insufficient_balance");
    assertEquals((await call(`public.admin_redeem_loyalty($1,$2,'sandbox','Beneficio manual concedido',true,true)`, [CONTACT_A, targetA])).reused, true, "reintentar el mismo canje no descuenta dos veces");
    assertEquals((await call(`public.admin_redeem_loyalty($1,$2,'sandbox','Beneficio manual concedido',true,true)`, [CONTACT_B, targetA])).reason, "cross_holder_redemption");
    assertEquals((await call(`public.admin_redeem_loyalty($1,$2,'sandbox','Beneficio manual concedido',false,true)`, [CONTACT_A, secondTargetA])).reason, "explicit_benefit_confirmation_required");
    assertEquals((await call(`public.admin_redeem_loyalty($1,$2,'sandbox','Beneficio manual concedido',true,true)`, [CONTACT_A, family])).reason, "same_booking_redemption");

    const adjustmentKey = crypto.randomUUID();
    assertEquals((await call(`public.admin_adjust_loyalty($1,20,'Corrección documentada de cierre','sandbox',$2)`, [CONTACT_A, adjustmentKey])).balance, 20);
    assertEquals((await call(`public.admin_adjust_loyalty($1,20,'Corrección documentada de cierre','sandbox',$2)`, [CONTACT_A, adjustmentKey])).reused, true);
    assertEquals((await call(`public.admin_adjust_loyalty($1,-30,'Ajuste superior al saldo','sandbox',$2)`, [CONTACT_A, crypto.randomUUID()])).reason, "insufficient_balance");

    await db.query(`UPDATE public.bookings SET status='cancelada' WHERE id=$1`, [family]);
    assertEquals(await balance(CLIENT_A), 10, "un abono cancelado no puede gastarse antes de anularlo");
    const familyCredit = (await db.query<{ id: string }>(`SELECT id FROM public.loyalty_ledger WHERE booking_id=$1 AND kind='abono_asistencia'`, [family])).rows[0].id;
    assertEquals((await call(`public.admin_reverse_loyalty_credit($1,'cancelacion_reserva','Cancelación comprobada en la reserva',false)`, [familyCredit])).ok, true);
    assertEquals((await call(`public.admin_reverse_loyalty_credit($1,'cancelacion_reserva','Cancelación comprobada en la reserva',false)`, [familyCredit])).reused, true);
    assertEquals(await balance(CLIENT_A), 10, "la anulación se registra una sola vez sin doble negativo");

    assertEquals((await call(`public.admin_reverse_loyalty_credit((SELECT id FROM public.loyalty_ledger WHERE booking_id=$1 AND kind='abono_asistencia'),'devolucion_total','Devolución total comprobada fuera del sistema',false)`, [pending])).reason, "refund_confirmation_required");
    assertEquals((await call(`public.admin_reverse_loyalty_credit((SELECT id FROM public.loyalty_ledger WHERE booking_id=$1 AND kind='abono_asistencia'),'devolucion_total','Devolución total comprobada fuera del sistema',true)`, [pending])).ok, true);

    const futureEvent = crypto.randomUUID();
    const futureBooking = await makePrivate(CONTACT_B);
    await db.query(`INSERT INTO public.activity_events(id,category,slug,title,starts_at,price_cents,status) VALUES($1,'espeleologia','prueba','Futura','2099-12-20T10:00:00+01:00',9000,'publicada')`, [futureEvent]);
    await db.query(`UPDATE public.bookings SET event_id=$1 WHERE id=$2`, [futureEvent, futureBooking]);
    await db.query(`INSERT INTO public.activity_event_bookings(event_id,booking_id,participants,state) VALUES($1,$2,1,'confirmada')`, [futureEvent, futureBooking]);
    await pay(futureBooking, [9000]);
    assertEquals((await close(futureBooking)).reason, "date_not_reached", "la fecha real de la salida prevalece sobre la privada pasada");

    const pastEvent = crypto.randomUUID();
    const eventBooking = await makePrivate(CONTACT_B);
    await db.query(`INSERT INTO public.activity_events(id,category,slug,title,starts_at,price_cents,status) VALUES($1,'espeleologia','prueba','Realizada','2020-01-10T10:00:00+01:00',9000,'publicada')`, [pastEvent]);
    await db.query(`UPDATE public.bookings SET event_id=$1 WHERE id=$2`, [pastEvent, eventBooking]);
    await db.query(`INSERT INTO public.activity_event_bookings(event_id,booking_id,participants,state) VALUES($1,$2,1,'confirmada')`, [pastEvent, eventBooking]);
    await pay(eventBooking, [9000]);
    assertEquals((await close(eventBooking)).status, "acreditado");
    await db.query(`UPDATE public.activity_events SET status='cancelada' WHERE id=$1`, [pastEvent]);
    const eventCredit = (await db.query<{ id: string }>(`SELECT id FROM public.loyalty_ledger WHERE booking_id=$1 AND kind='abono_asistencia'`, [eventBooking])).rows[0].id;
    assert((await call(`public.loyalty_credit_invalid($1)`, [eventCredit])));
    assertEquals((await call(`public.admin_reverse_loyalty_credit($1,'cancelacion_salida','Salida cancelada comprobada por el guía',false)`, [eventCredit])).ok, true);

    await asUser(CLIENT_A);
    const mine = await call(`public.get_my_loyalty('sandbox')`);
    assertEquals(mine.linked, true);
    assert(!JSON.stringify(mine).includes("reason"), "el historial propio no expone motivos internos");
    assert(!JSON.stringify(mine).includes("actor"), "el historial propio no expone actores internos");
    await expectError(() => call(`public.admin_get_contact_loyalty($1,'sandbox')`, [CONTACT_A]), "not_authorized");
    await expectError(() => call(`public.admin_redeem_loyalty($1,$2,'sandbox','Intento no administrador',true,true)`, [CONTACT_A, targetA]), "not_authorized");
    await asUser(null);
    assertEquals((await call(`public.get_my_loyalty('sandbox')`)).reason, "not_authenticated");
    for (const table of ["loyalty_attendances", "loyalty_ledger"]) {
      assertEquals((await db.query<{ allowed: boolean }>(`SELECT has_table_privilege('authenticated','public.${table}','SELECT') allowed`)).rows[0].allowed, false);
      assertEquals((await db.query<{ allowed: boolean }>(`SELECT has_table_privilege('anon','public.${table}','SELECT') allowed`)).rows[0].allowed, false);
    }

    await asUser(ADMIN);
    const adminView = await call(`public.admin_get_contact_loyalty($1,'sandbox')`, [CONTACT_A]);
    assertEquals(adminView.linked, true);
    assert(adminView.bookings.some((booking: any) => booking.state === "anulada"));
    await expectError(() => db.query(`UPDATE public.loyalty_ledger SET points=99 WHERE id=$1`, [familyCredit]), "immutable_loyalty_ledger");
    await expectError(() => db.query(`DELETE FROM public.loyalty_ledger WHERE id=$1`, [familyCredit]), "immutable_loyalty_ledger");

    const link = (await db.query<{ id: string }>(`SELECT id FROM public.customer_contact_links WHERE contact_id=$1 AND revoked_at IS NULL`, [CONTACT_A])).rows[0].id;
    assertEquals((await call(`public.admin_revoke_customer_link($1)`, [link])).ok, true);
    await asUser(CLIENT_A);
    const revoked = await call(`public.get_my_loyalty('sandbox')`);
    assertEquals(revoked.linked, false);
    assertEquals(revoked.entries, []);
    await asUser(ADMIN);
    await db.query(`INSERT INTO public.customer_profiles(user_id,full_name) VALUES($1,'Nuevo titular')`, [CLIENT_C]);
    await db.query(`INSERT INTO public.customer_contact_links(contact_id,user_id,linked_by) VALUES($1,$2,$3)`, [CONTACT_A, CLIENT_C, ADMIN]);
    await asUser(CLIENT_C);
    const relinked = await call(`public.get_my_loyalty('sandbox')`);
    assertEquals(relinked.balance, 0, "la revinculación no transfiere el saldo anterior");
    assertEquals(relinked.entries, []);
    await asUser(ADMIN);
    assertEquals((await call(`public.admin_reconcile_loyalty_credit($1,'sandbox')`, [liveOnly])).reason, "holder_not_linked");

    await db.exec("ROLLBACK");
  } finally { await db.close(); }
});
