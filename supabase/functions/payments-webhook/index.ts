import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import type { ServerDatabase } from "../_shared/databaseTypes.ts";

import { type StripeEnv, verifyWebhook } from "../_shared/stripe.ts";
import {
  businessRecipients,
  dispatchPendingForPayment,
  enqueueNotification,
  escapeHtml,
  formatAmount,
  layout,
  listLayout,
  type NotificationIntent,
  sendTrackedNotification,
  toRpcNotification,
} from "../_shared/email.ts";
import { PLAN_CATALOG } from "../_shared/planCatalog.ts";
import { isTrustedSiteOrigin } from "../_shared/siteOrigins.ts";
import { renderBookingEmail, type BookingEmailData } from "../_shared/bookingEmail.ts";
import { readBookingEmailContext } from "../_shared/bookingEmailContext.ts";

let _supabase: SupabaseClient<ServerDatabase> | null = null;

function getSupabase() {
  if (!_supabase) {
    _supabase = createClient<ServerDatabase>(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
  }
  return _supabase;
}

type CustomerVariant = "confirmada" | "fecha_pendiente" | "pago_recibido";

function customerIntent(opts: {
  paymentRequestId: string; concept: string; amount: string; reference: string;
  email: string; variant: CustomerVariant; context?: Partial<BookingEmailData>;
}): NotificationIntent {
  const confirmed = opts.variant === "confirmada";
  return {
    kind: confirmed ? "pago_confirmado_cliente" : "pago_recibido_cliente",
    dedupeKey: `${confirmed ? "payment_confirmed_customer" : "payment_received_customer"}:${opts.paymentRequestId}`,
    recipients: [opts.email],
    ...renderBookingEmail({ ...opts.context, variant: "receipt", state: opts.variant, activity: opts.context?.activity ?? opts.concept }),
  };
}

function businessIntent(opts: {
  paymentRequestId: string; concept: string; amount: string; reference: string;
  customerEmail: string | null; env: StripeEnv; type: string; additionalPayment?: boolean; context?: Partial<BookingEmailData>;
}): NotificationIntent {
  return {
    kind: "pago_confirmado_negocio",
    dedupeKey: `payment_confirmed_business:${opts.paymentRequestId}`,
    recipients: businessRecipients(),
    ...renderBookingEmail({ ...opts.context, variant: "payment_admin", state: !opts.additionalPayment && opts.type === "reserva con fecha solicitada" ? "fecha_pendiente" : "pago_recibido", activity: opts.context?.activity ?? opts.concept, email: opts.customerEmail, reference: opts.reference, sandbox: opts.env === "sandbox" }),
  };
}

/**
 * Plans and packs bought directly from the web. The order row already exists
 * (created when the checkout opened); here it is confirmed and the customer
 * gets the onboarding email.
 */
// deno-lint-ignore no-explicit-any
async function fulfillPlanOrder(session: any, env: StripeEnv) {
  if (session?.livemode !== (env === "live") ||
      !["paid", "no_payment_required"].includes(session?.payment_status)) {
    console.log("Plan session not settled yet", session?.id);
    return;
  }
  const supabase = getSupabase();
  const sessionId: string = session.id;
  const priceId: string | undefined = session?.metadata?.plan_price_id;
  const plan = priceId ? PLAN_CATALOG[priceId] : undefined;
  const amountCents: number | null = typeof session.amount_total === "number"
    ? session.amount_total
    : null;
  const currency = String(session.currency ?? "eur").toLowerCase();
  const email: string | null = session.customer_details?.email ??
    session?.metadata?.customer_email ?? null;
  const name: string | null = session?.metadata?.customer_name ?? null;
  const subscriptionId: string | null = typeof session.subscription === "string"
    ? session.subscription
    : null;

  const { data: order, error } = await supabase
    .from("plan_orders")
    .update({
      status: subscriptionId ? "activo" : "pagado",
      amount_cents: amountCents,
      currency,
      ...(subscriptionId ? { stripe_subscription_id: subscriptionId } : {}),
      ...(email ? { customer_email: email } : {}),
    })
    .eq("stripe_session_id", sessionId)
    .eq("environment", env)
    .select("id, customer_email, customer_name, product_name, status, portal_token")
    .maybeSingle();

  if (error) {
    console.error("plan_orders update failed", error);
    throw new Error("plan_order_update_failed"); // Stripe retries.
  }
  if (!order) {
    console.log("No plan order for session", sessionId);
    return;
  }

  const productName = (order.product_name as string) ?? plan?.name ?? "Tu plan";
  const amount = amountCents !== null ? formatAmount(amountCents, currency) : "-";
  const recipient = (order.customer_email as string | null) ?? email;
  const greetName = (order.customer_name as string | null) ?? name;
  const isSubscription = Boolean(subscriptionId);

  // Self-service management link (billing portal) for subscriptions.
  let portalBlock = "";
  if (isSubscription && order.portal_token) {
    let origin: string | null = null;
    try {
      origin = session?.return_url ? new URL(session.return_url).origin : null;
      // Only trusted origins may appear in emailed links.
      if (origin && !isTrustedSiteOrigin(origin)) origin = "https://naturalezasinlimites.es";
    } catch {
      origin = null;
    }
    if (origin) {
      const portalUrl = `${origin}/mi-suscripcion/${order.portal_token}`;
      portalBlock =
        `<p>Puedes consultar tus facturas, cambiar la tarjeta o cancelar tu suscripción cuando quieras desde este enlace personal: <a href="${portalUrl}">gestionar mi suscripción</a>.</p>`;
    }
  }

  if (recipient) {
    await sendTrackedNotification(supabase, {
      kind: "plan_confirmado_cliente",
      dedupeKey: `plan_customer:${sessionId}`,
      recipients: [recipient],
      subject: `Alta confirmada · ${productName}`,
      html: layout("¡Bienvenido a Vértigo Sapiens!", `
        <p>${greetName ? `Hola ${escapeHtml(greetName)},` : "Hola,"}</p>
        <p>Hemos recibido tu pago y tu alta queda <strong>confirmada</strong>.</p>
        <p><strong>${escapeHtml(productName)}</strong><br/>Importe: <strong>${escapeHtml(amount)}</strong>${
        isSubscription ? "<br/>Renovación: mensual, puedes cancelarla cuando quieras." : ""
      }</p>
        <p>${escapeHtml(plan?.onboarding ?? "En breve te escribimos con los siguientes pasos.")}</p>
        ${portalBlock}
        <p>Cualquier duda, responde a este correo o escríbenos por WhatsApp al <strong>+34 685 60 95 42</strong>.</p>
      `),
    });
  }

  const subject = `Nueva alta: ${productName}`;
  await sendTrackedNotification(supabase, {
    kind: "plan_confirmado_negocio",
    dedupeKey: `plan_business:${sessionId}`,
    recipients: businessRecipients(),
    subject,
    html: listLayout(subject, [
      `Producto: ${productName}`,
      `Importe: ${amount}`,
      `Tipo: ${isSubscription ? "suscripción" : "pago único"}`,
      `Cliente: ${greetName ?? "-"}`,
      `Email: ${recipient ?? "-"}`,
      `Teléfono: ${session?.metadata?.customer_phone ?? "-"}`,
      `Entorno: ${env}`,
    ]),
  });
}

const SUBSCRIPTION_STATUS: Record<string, string> = {
  active: "activo",
  trialing: "activo",
  past_due: "pago_fallido",
  unpaid: "impagado",
  canceled: "cancelado",
  incomplete: "pendiente",
  incomplete_expired: "caducado",
  paused: "pausado",
};

// deno-lint-ignore no-explicit-any
async function updateSubscription(subscription: any, env: StripeEnv, canceled = false) {
  const item = subscription.items?.data?.[0];
  const periodEnd = item?.current_period_end ?? subscription.current_period_end;
  const rawStatus = canceled ? "canceled" : String(subscription.status ?? "active");
  const { data, error } = await getSupabase()
    .from("plan_orders")
    .update({
      status: SUBSCRIPTION_STATUS[rawStatus] ?? rawStatus,
      cancel_at_period_end: subscription.cancel_at_period_end === true,
      current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
      ...(item?.price?.lookup_key ? { price_id: item.price.lookup_key } : {}),
    })
    .eq("stripe_subscription_id", subscription.id)
    .eq("environment", env)
    .select("id");
  if (error) {
    console.error("subscription update failed", error);
    throw new Error("subscription_update_failed");
  }
  // The subscription event can arrive before checkout.session.completed links
  // the subscription id: fail so Stripe retries once the order is linked.
  if ((data ?? []).length === 0 && subscription.metadata?.plan_price_id) {
    throw new Error("plan_order_not_linked_yet");
  }
}

/**
 * Monthly renewals and failed charges. Keeps the order row truthful so the
 * admin panel shows whether the plan is really being paid every month.
 */
// deno-lint-ignore no-explicit-any
async function handleInvoice(invoice: any, env: StripeEnv, paid: boolean) {
  const subscriptionId: string | null = typeof invoice.subscription === "string"
    ? invoice.subscription
    : invoice?.parent?.subscription_details?.subscription ?? null;
  if (!subscriptionId) return;

  const supabase = getSupabase();
  const amountCents: number | null = typeof invoice.amount_paid === "number" && paid
    ? invoice.amount_paid
    : typeof invoice.amount_due === "number"
    ? invoice.amount_due
    : null;

  const { data: order, error } = await supabase
    .from("plan_orders")
    .update({
      last_invoice_status: paid ? "pagada" : "fallida",
      last_invoice_at: new Date().toISOString(),
      last_invoice_amount_cents: amountCents,
      ...(paid ? {} : { status: "pago_fallido" }),
    })
    .eq("stripe_subscription_id", subscriptionId)
    .eq("environment", env)
    .select("id, product_name, customer_email, status")
    .maybeSingle();

  if (error) {
    console.error("invoice update failed", error);
    throw new Error("invoice_update_failed");
  }
  if (paid && order && ["pago_fallido", "impagado"].includes(order.status as string)) {
    await supabase.from("plan_orders").update({ status: "activo" }).eq("id", order.id);
  }
  if (!order) return;

  if (!paid) {
    const subject = `Cobro fallido: ${order.product_name}`;
    await sendTrackedNotification(supabase, {
      kind: "cobro_fallido_negocio",
      dedupeKey: `invoice_failed:${invoice.id}`,
      recipients: businessRecipients(),
      subject,
      html: listLayout(subject, [
        `Producto: ${order.product_name}`,
        `Cliente: ${order.customer_email ?? "-"}`,
        `Importe: ${amountCents !== null ? formatAmount(amountCents, String(invoice.currency ?? "eur")) : "-"}`,
        `Entorno: ${env}`,
        "El proveedor reintentará el cobro automáticamente.",
      ]),
    });
  }
}

// deno-lint-ignore no-explicit-any
async function fulfill(session: any, env: StripeEnv) {
  const token = session?.metadata?.payment_request_token;
  if (!token) {
    if (session?.metadata?.plan_order === "1") {
      await fulfillPlanOrder(session, env);
      return;
    }
    console.log("Session without payment_request_token, ignoring");
    return;
  }
  const supabase = getSupabase();

  const sessionId: string | null = typeof session.id === "string" ? session.id : null;
  const paymentStatus: string | null = typeof session.payment_status === "string"
    ? session.payment_status
    : null;
  const paymentIntentId: string | null =
    typeof session.payment_intent === "string" ? session.payment_intent : null;
  const reference: string = paymentIntentId ?? sessionId ?? "";
  const amountCents: number | null = typeof session.amount_total === "number"
    ? session.amount_total
    : null;
  const currency: string = String(session.currency ?? "eur").toLowerCase();
  const livemode: boolean = session.livemode === true;
  const customerEmail: string | null = session.customer_details?.email ?? null;

  if (!sessionId || amountCents === null || !paymentStatus) {
    console.error("Session missing id/amount/payment_status, not confirming", session?.id);
    return;
  }
  if (paymentStatus === "unpaid" || !["paid", "no_payment_required"].includes(paymentStatus)) {
    console.log("Payment status not final, ignoring:", paymentStatus);
    return;
  }

  // Look up concept/target so notification intents can be created durably in
  // the SAME transaction as the confirmation.
  const { data: pr, error: prError } = await supabase
    .from("payment_requests")
    .select("id, concept, booking_id, customer_email, environment, collection_final")
    .eq("token", token)
    .maybeSingle();
  if (prError) {
    console.error("payment_requests read failed", prError);
    throw new Error("read_failed"); // Stripe retries.
  }
  if (!pr) {
    console.log("Unknown payment_request token");
    return;
  }

  // Does this booking hold seats on a scheduled outing?
  let hasEvent = false;
  if (pr.booking_id) {
    const { data: link, error: linkError } = await supabase
      .from("activity_event_bookings")
      .select("id")
      .eq("booking_id", pr.booking_id)
      .maybeSingle();
    if (linkError) {
      console.error("event link read failed", linkError);
      throw new Error("read_failed");
    }
    hasEvent = Boolean(link);
  }

  let hasPriorPayment = false;
  if (pr.booking_id) {
    const { data: prior, error: priorError } = await supabase
      .from("payment_requests")
      .select("id")
      .eq("booking_id", pr.booking_id)
      .eq("environment", pr.environment)
      .eq("status", "pagado")
      .neq("id", pr.id)
      .limit(1);
    if (priorError) {
      console.error("prior payment read failed", priorError);
      throw new Error("read_failed");
    }
    hasPriorPayment = Boolean(prior?.length);
  }

  hasPriorPayment = hasPriorPayment || Boolean(pr.collection_final);
  const context = await readBookingEmailContext(supabase, pr.booking_id ?? null, { id: pr.id, amount_cents: amountCents, currency, environment: pr.environment }, true);
  const base = {
    context,
    paymentRequestId: pr.id as string,
    concept: (pr.concept as string) ?? "Actividad",
    amount: formatAmount(amountCents, currency),
    reference,
  };
  const email = (pr.customer_email as string | null) ?? customerEmail;
  const intents: NotificationIntent[] = [
    businessIntent({
      ...base,
      customerEmail: email,
      env,
      type: pr.booking_id ? (hasEvent ? "reserva en salida programada" : "reserva con fecha solicitada") : "contacto",
      additionalPayment: hasPriorPayment,
    }),
  ];
  // Seat-confirmed email for scheduled outings is only queued AFTER the seats
  // are confirmed below; other payments get a truthful "payment received".
  if (email && (!hasEvent || hasPriorPayment)) {
    intents.push(customerIntent({
      ...base,
      email,
      // Additional payments acknowledge money only: never repeat the activity,
      // seat or dossier confirmation produced by the first payment.
      variant: hasPriorPayment ? "pago_recibido" : pr.booking_id ? "fecha_pendiente" : "pago_recibido",
    }));
  }

  // Atomic confirmation: validates session, payment status, livemode,
  // environment, currency and the EXACT amount, updates payment_requests +
  // booking/contact, and persists the notification intents. Any failure rolls
  // the whole thing back.
  const { data: result, error } = await supabase.rpc("confirm_payment_request", {
    _token: token,
    _session_id: sessionId,
    _payment_intent_id: paymentIntentId,
    _amount_cents: amountCents,
    _currency: currency,
    _environment: env,
    _payment_status: paymentStatus,
    _livemode: livemode,
    _customer_email: customerEmail,
    _notifications: intents.map(toRpcNotification),
  });

  if (error) {
    console.error("confirm_payment_request failed", error);
    throw new Error("confirm_failed"); // Stripe will retry.
  }

  // deno-lint-ignore no-explicit-any
  const outcome = result as any;
  const reason: string | undefined = outcome?.reason;

  if (!outcome?.applied && reason !== "already_paid") {
    console.error("Payment not applied:", reason);
    await supabase
      .from("payment_requests")
      .update({ last_error: `webhook: ${reason ?? "desconocido"}` })
      .eq("token", token);
    return;
  }

  // Applied OR already_paid: intents are durable, so a repeated event repairs
  // pending notifications without resending accepted ones.
  const paymentRequestId: string = outcome.payment_request_id ?? pr.id;

  // Turn the temporary seat hold on a scheduled outing into a confirmed seat.
  const confirmedBookingId: string | null = outcome.booking_id ?? pr.booking_id ?? null;
  if (confirmedBookingId && hasEvent && outcome.seat_action_required) {
    const { data: seats, error: seatError } = await supabase.rpc("confirm_event_seats", {
      _booking_id: confirmedBookingId,
    });
    // deno-lint-ignore no-explicit-any
    const seatOutcome = seats as any;
    if (seatError || !seatOutcome?.ok) {
      const why = seatError?.message ?? seatOutcome?.reason ?? "desconocido";
      console.error("confirm_event_seats failed (payment kept)", why);
      await supabase
        .from("payment_requests")
        .update({ last_error: `plazas: ${why}` })
        .eq("id", paymentRequestId);
      const { error: incidentError } = await supabase.from("bookings")
        .update({ status: "incidencia_plazas" })
        .eq("id", confirmedBookingId).eq("status", "confirmada");
      if (incidentError) throw new Error("seat_incident_status_failed");
      const subject = `INCIDENCIA: pago recibido sin plaza · ${base.concept}`;
      await enqueueNotification(supabase, {
        kind: "incidencia_plazas_negocio",
        dedupeKey: `seat_incident_business:${paymentRequestId}`,
        recipients: businessRecipients(),
        subject,
        paymentRequestId,
        bookingId: confirmedBookingId,
        html: listLayout(subject, [
          `Concepto: ${base.concept}`,
          `Importe: ${base.amount}`,
          `Cliente: ${email ?? "-"}`,
          `Motivo: ${why}`,
          `Entorno: ${env}`,
          "Revisa la reserva y contacta con el cliente (no se le ha confirmado la plaza).",
        ]),
      });
    } else {
      console.log("confirm_event_seats", JSON.stringify(seatOutcome));
      const { error: recoveredError } = await supabase.from("bookings")
        .update({ status: "confirmada" })
        .eq("id", confirmedBookingId).eq("status", "incidencia_plazas");
      if (recoveredError) throw new Error("seat_recovery_status_failed");
      const { error: clearedError } = await supabase.from("payment_requests")
        .update({ last_error: null }).eq("id", paymentRequestId).like("last_error", "plazas:%");
      if (clearedError) throw new Error("seat_recovery_error_clear_failed");
      if (email) {
        await enqueueNotification(supabase, {
          ...customerIntent({ ...base, email, variant: "confirmada" }),
          paymentRequestId,
          bookingId: confirmedBookingId,
        });
      }
    }
  }
  try {
    const results = await dispatchPendingForPayment(supabase, paymentRequestId);
    console.log("Notification dispatch", JSON.stringify(results));
  } catch (e) {
    // Payment stays confirmed; the intent stays pending and is retried by a
    // later event or from the admin panel.
    console.error("Notification dispatch failed (payment kept confirmed)", e);
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const rawEnv = new URL(req.url).searchParams.get("env");
  if (rawEnv !== "sandbox" && rawEnv !== "live") {
    console.error("Webhook with invalid env:", rawEnv);
    return new Response(JSON.stringify({ received: true, ignored: "invalid env" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }
  const env: StripeEnv = rawEnv;

  try {
    const event = await verifyWebhook(req, env);
    if ((event as { livemode?: boolean }).livemode !== (env === "live")) {
      return new Response("Environment mismatch", { status: 400 });
    }
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        await fulfill(event.data.object, env);
        break;
      case "checkout.session.async_payment_failed":
        console.log("Async payment failed for session", event.data.object?.id);
        if (event.data.object?.metadata?.plan_order === "1") {
          await getSupabase().from("plan_orders").update({ status: "pago_fallido" })
            .eq("stripe_session_id", event.data.object.id).eq("environment", env)
            .eq("status", "pendiente");
        }
        break;
      case "customer.subscription.created":
      case "customer.subscription.updated":
        await updateSubscription(event.data.object, env);
        break;
      case "customer.subscription.deleted":
        await updateSubscription(event.data.object, env, true);
        break;
      case "invoice.paid":
        await handleInvoice(event.data.object, env, true);
        break;
      case "invoice.payment_failed":
        await handleInvoice(event.data.object, env, false);
        break;
      default:
        console.log("Unhandled event:", event.type);
    }
    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Webhook error:", e);
    return new Response("Webhook error", { status: 400 });
  }
});
