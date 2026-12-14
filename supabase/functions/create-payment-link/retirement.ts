import { createStripeClient, type StripeEnv } from "../_shared/stripe.ts";

export const RETIREMENT_REASONS = [
  "expired",
  "superseded_by_payment",
  "duplicate_pending",
  "amount_exceeds_balance",
  "booking_cancelled",
  "already_settled",
  "admin_retired",
] as const;

export type RetirementReason = typeof RETIREMENT_REASONS[number];

export type RetireDeps = {
  retrieveSession?: (environment: StripeEnv, id: string) => Promise<any>;
  retrievePaymentIntent?: (environment: StripeEnv, id: string) => Promise<{ status?: string }>;
  expireSession?: (environment: StripeEnv, id: string) => Promise<unknown>;
};

const PI_REVIEW = new Set(["succeeded", "processing", "requires_capture", "requires_action"]);

/** Admin-only caller authenticates first. Provider state is verified before retirement. */
export async function retirePaymentLink(
  db: any,
  input: { paymentRequestId: string; reason: RetirementReason },
  adminUserId: string,
  deps: RetireDeps = {},
): Promise<{ status: number; body: Record<string, unknown> }> {
  const { data: pr, error } = await db.from("payment_requests")
    .select("id, environment, status, stripe_session_id, stripe_payment_intent_id, retired_at, checkout_created_at")
    .eq("id", input.paymentRequestId).maybeSingle();
  if (error) return { status: 500, body: { error: "server_error" } };
  if (!pr) return { status: 404, body: { error: "not_found" } };

  if (!pr.stripe_session_id && pr.checkout_created_at && !pr.retired_at && pr.status === "pendiente") {
    return { status: 409, body: { error: "payment_status_unverified" } };
  }
  let sessionClear = !pr.stripe_session_id;
  if (pr.stripe_session_id && pr.status === "pendiente" && !pr.retired_at) {
    if (pr.environment !== "sandbox" && pr.environment !== "live") {
      return { status: 409, body: { error: "invalid_environment" } };
    }
    const environment = pr.environment as StripeEnv;
    let session: any;
    try {
      session = await (deps.retrieveSession
        ? deps.retrieveSession(environment, pr.stripe_session_id)
        : createStripeClient(environment).checkout.sessions.retrieve(pr.stripe_session_id));
    } catch {
      return { status: 503, body: { error: "payment_status_unverified" } };
    }

    if (session.status === "complete" || session.payment_status === "paid") {
      return { status: 409, body: { error: "payment_in_progress" } };
    }

    let paymentIntentStatus: string | null = null;
    if (session.payment_intent) {
      try {
        paymentIntentStatus = typeof session.payment_intent === "object"
          ? session.payment_intent.status ?? null
          : (await (deps.retrievePaymentIntent
              ? deps.retrievePaymentIntent(environment, String(session.payment_intent))
              : createStripeClient(environment).paymentIntents.retrieve(String(session.payment_intent)))).status ?? null;
      } catch {
        return { status: 503, body: { error: "payment_status_unverified" } };
      }
      if (paymentIntentStatus && PI_REVIEW.has(paymentIntentStatus)) {
        return { status: 409, body: { error: "payment_in_progress" } };
      }
    }

    if (session.status === "open") {
      try {
        await (deps.expireSession
          ? deps.expireSession(environment, session.id)
          : createStripeClient(environment).checkout.sessions.expire(session.id));
        sessionClear = true;
      } catch {
        // A race with completion or an uncertain provider state must keep the link intact.
        return { status: 409, body: { error: "checkout_review_required" } };
      }
    } else if (session.status === "expired") {
      sessionClear = true;
    } else {
      return { status: 409, body: { error: "checkout_review_required" } };
    }
  }

  const { data, error: rpcError } = await db.rpc("retire_verified_collection", {
    _payment_request_id: pr.id,
    _reason: input.reason,
    _session_clear: sessionClear,
    _admin_user_id: adminUserId,
    _expected_session_id: pr.stripe_session_id ?? null,
    _expected_checkout_created_at: pr.checkout_created_at ?? null,
  });
  if (rpcError) return { status: 500, body: { error: "server_error" } };
  if (!data?.ok) return { status: 409, body: { error: data?.reason ?? "checkout_review_required" } };
  return { status: 200, body: { ok: true, retired: true, alreadyRetired: Boolean(data.alreadyRetired) } };
}
