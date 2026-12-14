import { DEPOSIT_RATE } from "@/lib/deposit";

export type PaymentEnvironment = "sandbox" | "live";
export type EconomicState = "sin_pago" | "parcial" | "liquidada" | "revisar";

export type PaymentRequest = {
  id: string;
  booking_id: string | null;
  contact_id: string | null;
  token: string;
  amount_cents: number;
  currency: string;
  concept: string;
  status: string;
  paid_at: string | null;
  payment_reference: string | null;
  created_at: string;
  environment: PaymentEnvironment;
  expires_at: string;
  payment_channel?: "stripe" | "bizum" | "efectivo";
  collection_final?: boolean;
  stripe_session_id?: string | null;
  checkout_created_at?: string | null;
  kind?: string;
  purpose?: "generic" | "booking_deposit_confirmation";
  total_cents?: number | null;
  last_error?: string | null;
  retired_at?: string | null;
  retirement_reason?: string | null;
  retired_by?: string | null;
  review_required?: boolean;
};

/** Contrato público del RPC homónimo; todos los importes están en céntimos. */
export type BookingPaymentSummary = {
  bookingId: string;
  environment: PaymentEnvironment;
  currency: string;
  grossCents: number | null;
  discountCents: number | null;
  discountPercent: number;
  totalCents: number | null;
  paidCents: number;
  balanceCents: number | null;
  unitCents: number | null;
  depositCents: number | null;
  participants: number | null;
  priceSource: "senal" | "salida" | "ficha" | "ninguna";
  priceReliable: boolean;
  economicState: EconomicState;
  reviewRequired: boolean;
  bookingStatus: string;
};

export function paymentsForEnvironment(
  payments: PaymentRequest[],
  environment: PaymentEnvironment | null,
) {
  return payments.filter((payment) => payment.environment === environment);
}

export const ECONOMIC_STATE_LABELS: Record<EconomicState, string> = {
  sin_pago: "Sin pago",
  parcial: "Pago parcial",
  liquidada: "Liquidada",
  revisar: "Revisar",
};

export const formatPaymentAmount = (cents: number, currency = "eur") =>
  new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(cents / 100);

const BLOCK_LABELS: Record<string, string> = {
  receipt_booking_mismatch: "El recibo no pertenece a esta reserva. Cierra Cobros y vuelve a abrir la reserva correcta.",
  invalid_environment: "Entorno no válido",
  environment_disabled: "Pagos deshabilitados en este entorno",
  environment_origin_mismatch: "El enlace no corresponde a este entorno",
  booking_unconfirmed: "La reserva no está confirmada",
  date_unconfirmed: "Fecha pendiente de confirmar",
  seats_unconfirmed: "Plazas no confirmadas o bloqueadas",
  seat_incident: "Incidencia de plazas pendiente",
  payment_review: "Cobro o importe en revisión",
  existing_pending: "Retira antes los enlaces pendientes para cambiar de canal o importe",
  checkout_review_required: "Hay una sesión Stripe activa o dudosa; verifica y retira el enlace antes de continuar",
  payment_status_unverified: "No se pudo verificar la sesión Stripe; no se ha retirado el enlace",
  amount_changed: "El saldo ha cambiado; retira el enlace y prepara uno nuevo",
  idempotency_conflict: "Este registro ya se utilizó con otros datos; comprueba el historial",
  stripe_minimum: "Saldo inferior al mínimo de Stripe (0,50 €); registra el dinero recibido por otro canal",
  invalid_parameters: "Importe o fecha de recepción no válidos",
  expired: "Caducado",
  superseded_by_payment: "Superado por un pago posterior",
  duplicate_pending: "Sustituido por una solicitud más reciente",
  amount_exceeds_balance: "Supera el saldo pendiente",
  booking_cancelled: "Reserva cancelada",
  contact_cancelled: "Contacto cancelado",
  already_settled: "Reserva liquidada",
  price_unconfirmed: "Precio a confirmar",
  retired: "Retirado por administración",
  admin_retired: "Retirado por administración",
  status_not_payable: "Estado no compatible con el pago",
  automatic_without_event: "Señal antigua sin salida programada",
  not_found: "Solicitud no encontrada",
  booking_not_found: "Reserva no encontrada",
  contact_not_found: "Contacto no encontrado",
};

export const paymentBlockLabel = (reason?: string | null) =>
  reason ? BLOCK_LABELS[reason] ?? "Enlace no disponible; requiere revisión" : null;

export type RetirementReason =
  | "expired"
  | "superseded_by_payment"
  | "duplicate_pending"
  | "amount_exceeds_balance"
  | "booking_cancelled"
  | "already_settled"
  | "admin_retired";

export const RETIREMENT_REASON_LABELS: Record<RetirementReason, string> = {
  expired: "Enlace caducado",
  superseded_by_payment: "Superado por un pago posterior",
  duplicate_pending: "Solicitud duplicada o sustituida",
  amount_exceeds_balance: "Importe superior al saldo",
  booking_cancelled: "Reserva cancelada",
  already_settled: "Reserva liquidada",
  admin_retired: "Retirada administrativa",
};

export function suggestedRetirementReason(reason?: string | null): RetirementReason {
  return reason && reason in RETIREMENT_REASON_LABELS ? reason as RetirementReason : "admin_retired";
}

export function isPaymentLinkUsable(
  payment: Pick<PaymentRequest, "status" | "kind" | "retired_at">,
  blockReason?: string | null,
  automaticDepositAvailable = true,
) {
  return payment.status === "pendiente" && !payment.retired_at && !blockReason &&
    (payment.kind !== "senal" || automaticDepositAvailable);
}

/** Solo una tarifa fiable y sin pagos ni señales vigentes permite proponer la señal inicial. */
export function suggestedDepositFromSummary(
  summary: BookingPaymentSummary | null | undefined,
  payments: PaymentRequest[],
  blockReasons: Record<string, string | null>,
) {
  if (!summary?.priceReliable || summary.totalCents === null || summary.paidCents > 0) return null;
  const depositAlreadyExists = payments.some((payment) =>
    payment.kind === "senal" &&
    (payment.status === "pagado" || isPaymentLinkUsable(payment, blockReasons[payment.id]))
  );
  if (depositAlreadyExists) return null;
  const amount = Math.round(summary.totalCents * DEPOSIT_RATE);
  return amount >= 50 && amount <= (summary.balanceCents ?? 0) ? amount : null;
}
