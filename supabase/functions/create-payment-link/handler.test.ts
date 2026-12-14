import { assert, assertEquals } from "jsr:@std/assert@1";
import { handleCreatePaymentLink } from "./handler.ts";
import { readBookingEmailContext } from "../_shared/bookingEmailContext.ts";
import { renderBookingEmail } from "../_shared/bookingEmail.ts";
import { hasMatchingDepositEvidence } from "../_shared/depositConfirmation.ts";
import { paymentLinkBody } from "../../../src/lib/depositConfirmation.ts";
import type { NotificationIntent } from "../_shared/email.ts";

const BID = "11111111-1111-4111-8111-111111111111";
const NOW = new Date("2027-05-01T10:00:00Z");

// In-memory mock: no real INSERT/UPDATE, no network, no email.
function memoryDb(seed: Record<string, any[]>) {
  const tables: Record<string, any[]> = { user_roles: [{ user_id: "admin", role: "admin" }], payment_requests: [], notification_log: [], ...structuredClone(seed) };
  const writes: string[] = [];
  const db = {
    tables, writes,
    auth: { getUser: async (t: string) => ({ data: { user: t === "ok" ? { id: "admin" } : null } }) },
    async rpc(name: string, args: any) {
      if (name !== "create_or_reuse_payment_request") throw new Error(`RPC inesperada: ${name}`);
      const b = tables.bookings.find((r) => r.id === args._booking_id);
      if (!b) return { data: { ok: false, reason: "not_found" }, error: null };
      if (b.status === "cancelada") return { data: { ok: false, reason: "booking_cancelled" }, error: null };
      const existing = tables.payment_requests.find((r) => r.booking_id === b.id && r.environment === args._environment && r.status === "pendiente");
      if (existing) {
        if (existing.amount_cents === args._amount_cents && existing.concept === args._concept && existing.purpose === args._purpose) {
          return { data: { ok: true, reused: true, request: existing }, error: null };
        }
        return { data: { ok: false, reason: existing.stripe_session_id ? "checkout_review_required" : "existing_pending" }, error: null };
      }
      writes.push("insert:payment_requests");
      const request = {
        id: crypto.randomUUID(), token: `tok-${crypto.randomUUID()}`, booking_id: b.id,
        amount_cents: args._amount_cents, concept: args._concept, customer_email: args._customer_email,
        environment: args._environment, purpose: args._purpose, kind: "manual", currency: "eur",
        status: "pendiente", expires_at: "2027-05-15T00:00:00Z",
      };
      tables.payment_requests.push(request);
      return { data: { ok: true, reused: false, request }, error: null };
    },
    from(table: string) {
      const rows = () => (tables[table] ??= []);
      const filters: [string, unknown][] = [];
      let mode: "select" | "insert" | "update" = "select";
      let payload: any = null;
      const match = () => rows().filter((r) => filters.every(([k, v]) => r[k] === v));
      const run = () => {
        if (mode === "insert") { writes.push(`insert:${table}`); const r = { id: crypto.randomUUID(), token: "tok", currency: "eur", status: "pendiente", kind: "manual", expires_at: "2027-05-15T00:00:00Z", ...payload }; rows().push(r); return { data: r, error: null }; }
        if (mode === "update") { writes.push(`update:${table}`); match().forEach((r) => Object.assign(r, payload)); return { data: null, error: null }; }
        return { data: match(), error: null };
      };
      const q: any = {
        select() { return q; }, order() { return q; }, limit() { return q; },
        eq(k: string, v: unknown) { filters.push([k, v]); return q; },
        insert(p: any) { mode = "insert"; payload = p; return q; },
        update(p: any) { mode = "update"; payload = p; return q; },
        maybeSingle: async () => { const r = run(); return { data: Array.isArray(r.data) ? r.data[0] ?? null : r.data, error: null }; },
        single: async () => { const r = run(); return { data: Array.isArray(r.data) ? r.data[0] : r.data, error: null }; },
        then(res: any, rej: any) { return Promise.resolve(run()).then(res, rej); },
      };
      return q;
    },
  };
  return db;
}

// Mock emitter: stores the intent the same way enqueueNotification does, then records provider outcome.
function mockSend(outcome: "enviado" | "fallido") {
  const sent: NotificationIntent[] = [];
  return { sent, fn: async (db: any, intent: NotificationIntent) => {
    sent.push(intent);
    const existing = db.tables.notification_log?.find((r: any) => r.dedupe_key === intent.dedupeKey);
    if (existing) return { status: existing.status };
    (db.tables.notification_log ??= []).push({
      id: crypto.randomUUID(), kind: intent.kind, dedupe_key: intent.dedupeKey, status: outcome, recipient: intent.recipients.join(", "),
      payment_request_id: intent.paymentRequestId, booking_id: intent.bookingId, subject: intent.subject,
      payload: { html: intent.html, text: intent.text, recipients: intent.recipients, ...(intent.presentation ? { presentation: intent.presentation } : {}) },
    });
    return { status: outcome, ...(outcome === "fallido" ? { error: "provider down" } : {}) };
  } };
}

const booking = (over: Record<string, unknown> = {}) => ({ id: BID, activity: "Barranco Ejemplo", contact: "c@example.com", email: "c@example.com", name: "Cliente", status: "contactada", preferred_date: "2027-05-18", number_of_people: "3", ...over });

function request(confirmDeposit: boolean, extra: Record<string, unknown> = {}) {
  const body = { ...paymentLinkBody({ target: "booking", id: BID, amountCents: 5400, concept: "Señal 30% · Barranco Ejemplo · 3 pax", environment: "sandbox", sendEmail: true, baseUrl: "https://naturalezasinlimites.es", confirmDeposit }), ...extra };
  return new Request("http://x", { method: "POST", headers: { Authorization: "Bearer ok" }, body: JSON.stringify(body) });
}

async function receiptFor(db: any) {
  const pr = db.tables.payment_requests[0];
  const ctx = await readBookingEmailContext(db, BID, { id: pr.id, amount_cents: pr.amount_cents, currency: "eur" }, true);
  assert(typeof ctx.activity === "string", "fixture activity must exist");
  return { ctx, mail: renderBookingEmail({ ...ctx, activity: ctx.activity, variant: "receipt", state: "fecha_pendiente" }) };
}

Deno.test("UI -> payload -> emitter -> evidence -> receipt: explicit kind=manual confirmation", async () => {
  const db = memoryDb({ bookings: [booking()] });
  const send = mockSend("enviado");
  const res = await (await handleCreatePaymentLink(request(true), { db, send: send.fn, now: () => NOW })).json();
  assertEquals(res.purpose, "booking_deposit_confirmation");
  assertEquals(db.tables.payment_requests[0].kind, "manual"); // kind untouched
  const intent = send.sent[0];
  assert(intent.dedupeKey.endsWith(":deposit_confirmation:2027-05-18"));
  assert(intent.subject.includes("Actividad confirmada"));
  assert(intent.text?.includes("Pagar la señal") || intent.html.includes("Pagar la señal"));
  assertEquals((intent.presentation as any).activity_date, "2027-05-18");
  assertEquals((intent.presentation as any).recipient, "c@example.com");
  const { ctx, mail } = await receiptFor(db);
  assertEquals(ctx.manualConfirmation, true);
  assert(mail.subject.includes("Reserva confirmada"));
  assert(!mail.text.includes("sigue pendiente de confirmación"));
});

Deno.test("generic and balance links never claim activity confirmation", async () => {
  for (const concept of ["Reserva Barranco Ejemplo", "Saldo restante"]) {
    const db = memoryDb({ bookings: [booking()] });
    const send = mockSend("enviado");
    await handleCreatePaymentLink(request(false, { concept }), { db, send: send.fn, now: () => NOW });
    assertEquals(send.sent[0].dedupeKey, `payment_link:${db.tables.payment_requests[0].id}`);
    assertEquals(send.sent[0].presentation, undefined);
    assert(!send.sent[0].subject.includes("Actividad confirmada"));
    const { ctx, mail } = await receiptFor(db);
    assertEquals(ctx.manualConfirmation, undefined);
    assert(mail.subject.includes("Reserva confirmada"));
    assert(!mail.subject.includes("Señal recibida"));
  }
  // Legacy client body without purpose and contacts default to generic.
  assertEquals("purpose" in paymentLinkBody({ target: "contact", id: BID, amountCents: 100, concept: "xx", environment: "sandbox", sendEmail: true, baseUrl: "https://a.es", confirmDeposit: true }), false);
});

Deno.test("failed send leaves no evidence; receipt stays generic", async () => {
  const db = memoryDb({ bookings: [booking()] });
  const res = await (await handleCreatePaymentLink(request(true), { db, send: mockSend("fallido").fn, now: () => NOW })).json();
  assertEquals(res.email.status, "fallido");
  const { ctx } = await receiptFor(db);
  assertEquals(ctx.manualConfirmation, undefined);
});

Deno.test("later date change invalidates evidence", async () => {
  const db = memoryDb({ bookings: [booking()] });
  await handleCreatePaymentLink(request(true), { db, send: mockSend("enviado").fn, now: () => NOW });
  db.tables.bookings[0].preferred_date = "2027-06-02";
  const { ctx, mail } = await receiptFor(db);
  assertEquals(ctx.manualConfirmation, undefined);
  assert(!mail.subject.includes("Señal recibida"));
});

Deno.test("server rejects invalid intents before creating anything", async () => {
  const cases: [Record<string, any[]>, Record<string, unknown>, number][] = [
    [{ bookings: [booking({ status: "cancelada" })] }, {}, 409],
    [{ bookings: [booking({ preferred_date: null })] }, {}, 409],
    [{ bookings: [booking({ preferred_date: "2027-04-01" })] }, {}, 409],
    [{ bookings: [booking()], activity_event_bookings: [{ id: "l", booking_id: BID }] }, {}, 409],
    [{ bookings: [booking()], payment_requests: [{ id: "old", booking_id: BID, kind: "senal", status: "pagado", environment: "sandbox" }] }, {}, 409],
    [{ bookings: [booking()] }, { sendEmail: false }, 409],
    [{ bookings: [booking()] }, { purpose: "inventado" }, 400],
  ];
  for (const [seed, extra, status] of cases) {
    const db = memoryDb(seed);
    const res = await handleCreatePaymentLink(request(true, extra), { db, send: mockSend("enviado").fn, now: () => NOW });
    assertEquals(res.status, status);
    assertEquals(db.writes, []);
  }
  const unauth = await handleCreatePaymentLink(new Request("http://x", { method: "POST", body: "{}" }), { db: memoryDb({}), now: () => NOW });
  assertEquals(unauth.status, 401);
});

Deno.test("an equivalent request is reused and its confirmation is sent once", async () => {
  const db = memoryDb({ bookings: [booking()] });
  const send = mockSend("enviado");
  await handleCreatePaymentLink(request(true), { db, send: send.fn, now: () => NOW });
  const original = { ...db.tables.notification_log[0] };
  const second = await handleCreatePaymentLink(request(true), { db, send: send.fn, now: () => NOW });
  assertEquals((await second.json()).reused, true);
  assertEquals(db.tables.payment_requests.length, 1);
  assertEquals(db.tables.notification_log.length, 1);
  assertEquals(db.tables.notification_log[0], original);
});

Deno.test("a generic link is not silently converted into a deposit confirmation", async () => {
  const db = memoryDb({ bookings: [booking()] });
  const send = mockSend("enviado");
  await handleCreatePaymentLink(request(false), { db, send: send.fn, now: () => NOW });
  const response = await handleCreatePaymentLink(request(true), { db, send: send.fn, now: () => NOW });
  assertEquals(response.status, 409);
  assertEquals((await response.json()).error, "existing_pending");
  assertEquals(db.tables.payment_requests.length, 1);
  assertEquals(db.tables.payment_requests[0].purpose, "generic");
});

Deno.test("evidence matcher requires exact payment, booking, recipient, date and amount", () => {
  const row = { kind: "enlace_pago", status: "enviado", recipient: "a@b.es", payment_request_id: "p", booking_id: "b", payload: { recipients: ["a@b.es"], presentation: { purpose: "booking_deposit_confirmation", payment_request_id: "p", booking_id: "b", recipient: "a@b.es", activity_date: "2027-05-18", amount_cents: 100 } } };
  const m = { paymentRequestId: "p", bookingId: "b", activityDate: "2027-05-18", amountCents: 100 };
  assert(hasMatchingDepositEvidence([row], m));
  assert(!hasMatchingDepositEvidence([{ ...row, status: "fallido" }], m));
  assert(!hasMatchingDepositEvidence([row], { ...m, amountCents: 200 }));
  assert(!hasMatchingDepositEvidence([row], { ...m, paymentRequestId: "q" }));
  assert(!hasMatchingDepositEvidence([{ ...row, payload: { recipients: ["a@b.es"] } }], m));
  assert(!hasMatchingDepositEvidence([row], { ...m, activityDate: null }));
});

Deno.test("confirmación de actividad sin email se prepara para el teléfono por WhatsApp", async () => {
  const db = memoryDb({ bookings: [booking({ email: null, contact: "685 60 95 42", phone: "685 60 95 42" })] });
  const send = mockSend("enviado");
  const res = await (await handleCreatePaymentLink(request(true), { db, send: send.fn, now: () => NOW })).json();
  assertEquals(res.email.status, "sin_email");
  assertEquals(send.sent.length, 0); // nada enviado por correo
  assertEquals(res.whatsapp.phone, "34685609542");
  assert(res.whatsapp.message.includes("está confirmada"));
  assert(res.whatsapp.message.includes("https://naturalezasinlimites.es/pago/"));
  assert(res.whatsapp.url.startsWith("https://wa.me/34685609542?text="));
  assertEquals(db.tables.payment_requests.length, 1);
  assertEquals(db.tables.bookings[0].status, "contactada");
});

Deno.test("crear o reenviar nunca degrada una reserva confirmada", async () => {
  const db = memoryDb({ bookings: [booking({ status: "confirmada" })] });
  const response = await handleCreatePaymentLink(request(false), { db, send: mockSend("enviado").fn, now: () => NOW });
  assertEquals(response.status, 200);
  assertEquals(db.tables.bookings[0].status, "confirmada");
});

Deno.test("sin email y sin teléfono la confirmación se rechaza sin crear cobro", async () => {
  const db = memoryDb({ bookings: [booking({ email: null, contact: null, phone: null })] });
  const res = await handleCreatePaymentLink(request(true), { db, send: mockSend("enviado").fn, now: () => NOW });
  assertEquals(res.status, 409);
  assert((await res.json()).error.includes("email ni un teléfono"));
  assertEquals(db.writes, []);
});

Deno.test("cobro genérico sin email deja también el enlace preparado para WhatsApp", async () => {
  const db = memoryDb({ bookings: [booking({ email: null, contact: "685 60 95 42", phone: "685 60 95 42" })] });
  const res = await (await handleCreatePaymentLink(request(false), { db, send: mockSend("enviado").fn, now: () => NOW })).json();
  assertEquals(res.email.status, "sin_email");
  assertEquals(res.whatsapp.phone, "34685609542");
  assert(res.whatsapp.message.includes("https://naturalezasinlimites.es/pago/"));
});
