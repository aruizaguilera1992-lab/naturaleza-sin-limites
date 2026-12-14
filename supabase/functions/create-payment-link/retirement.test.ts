import { assertEquals } from "jsr:@std/assert@1";
import { retirePaymentLink } from "./retirement.ts";

const ID = "11111111-1111-4111-8111-111111111111";

function fakeDb(request: Record<string, unknown>) {
  const calls: { sessionClear?: boolean; updates: number } = { updates: 0 };
  return {
    calls,
    db: {
      from: () => ({
        select: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: request, error: null }) }),
        }),
      }),
      rpc: async (name: string, args: any) => {
        assertEquals(name, "retire_verified_collection");
        calls.sessionClear = args._session_clear;
        calls.updates++;
        return { data: { ok: true, alreadyRetired: false }, error: null };
      },
    },
  };
}

Deno.test("retirada sin Checkout queda registrada sin proveedor", async () => {
  const { db, calls } = fakeDb({ id: ID, environment: "sandbox", status: "pendiente", stripe_session_id: null, retired_at: null });
  const result = await retirePaymentLink(db, { paymentRequestId: ID, reason: "admin_retired" }, "admin");
  assertEquals(result.status, 200);
  assertEquals(calls.sessionClear, true);
});

Deno.test("Checkout abierto se cierra antes de retirar", async () => {
  const { db, calls } = fakeDb({ id: ID, environment: "sandbox", status: "pendiente", stripe_session_id: "cs_open", retired_at: null });
  const expired: string[] = [];
  const result = await retirePaymentLink(db, { paymentRequestId: ID, reason: "expired" }, "admin", {
    retrieveSession: async () => ({ id: "cs_open", status: "open", payment_status: "unpaid", payment_intent: null }),
    expireSession: async (_env, id) => { expired.push(id); },
  });
  assertEquals(result.status, 200);
  assertEquals(expired, ["cs_open"]);
  assertEquals(calls.sessionClear, true);
});

Deno.test("pago en proceso bloquea la retirada y no cierra la sesión", async () => {
  const { db, calls } = fakeDb({ id: ID, environment: "sandbox", status: "pendiente", stripe_session_id: "cs_processing", retired_at: null });
  let expireCalls = 0;
  const result = await retirePaymentLink(db, { paymentRequestId: ID, reason: "superseded_by_payment" }, "admin", {
    retrieveSession: async () => ({ id: "cs_processing", status: "open", payment_status: "unpaid", payment_intent: "pi_processing" }),
    retrievePaymentIntent: async () => ({ status: "processing" }),
    expireSession: async () => { expireCalls++; },
  });
  assertEquals(result.status, 409);
  assertEquals(result.body.error, "payment_in_progress");
  assertEquals(expireCalls, 0);
  assertEquals(calls.updates, 0);
});

Deno.test("estado de proveedor dudoso bloquea la retirada", async () => {
  const { db, calls } = fakeDb({ id: ID, environment: "sandbox", status: "pendiente", stripe_session_id: "cs_unknown", retired_at: null });
  const result = await retirePaymentLink(db, { paymentRequestId: ID, reason: "duplicate_pending" }, "admin", {
    retrieveSession: async () => { throw new Error("mock indisponible"); },
  });
  assertEquals(result.status, 503);
  assertEquals(result.body.error, "payment_status_unverified");
  assertEquals(calls.updates, 0);
});

Deno.test("Checkout creado sin respuesta bloquea retirada antes de llamar proveedor",async()=>{const {db,calls}=fakeDb({id:ID,environment:"sandbox",status:"pendiente",stripe_session_id:null,checkout_created_at:"2026-12-14T10:00:00Z"});const result=await retirePaymentLink(db,{paymentRequestId:ID,reason:"admin_retired"},"admin");assertEquals(result.status,409);assertEquals(calls.updates,0);});
