import type { BookingPaymentSummary, PaymentEnvironment } from "@/lib/bookingPayments";

export type CustomerProfile = {
  fullName: string;
  phone: string | null;
  interests: string[];
};

export type CustomerAccount = {
  ok: true;
  profile: CustomerProfile;
  email: string;
  linkStatus: "sin_solicitud" | "pendiente" | "vinculada" | "denegada" | "desvinculada";
  linkedAt: string | null;
  requestedAt: string | null;
};

export type CustomerPaymentLink = {
  token: string;
  amountCents: number;
  currency: string;
  expiresAt: string;
  environment: PaymentEnvironment;
};

export type CustomerBooking = {
  id: string;
  activity: string;
  date: string | null;
  people: string | null;
  status: string;
  summary: BookingPaymentSummary;
  payment: CustomerPaymentLink | null;
};

export const CUSTOMER_INTERESTS = [
  ["barranquismo", "Barranquismo"],
  ["vias-ferratas", "Vías ferratas"],
  ["espeleologia", "Espeleología"],
  ["escalada", "Iniciación a la escalada"],
  ["vertigo-sapiens", "Vértigo Sapiens"],
] as const;

export const CUSTOMER_BOOKING_STATUS: Record<string, string> = {
  nueva: "Solicitud recibida",
  pendiente_pago: "Pendiente de pago",
  confirmada: "Confirmada",
  incidencia_plazas: "En revisión",
  cancelada: "Cancelada",
};

export type CustomerPaymentBlock = "booking_cancelled" | "seat_incident" | "review_required" | "price_unconfirmed" | "no_balance";

export function customerPaymentBlockReason(booking: Pick<CustomerBooking, "status" | "summary">): CustomerPaymentBlock | null {
  if (booking.status === "cancelada") return "booking_cancelled";
  if (booking.status === "incidencia_plazas") return "seat_incident";
  const summary = booking.summary;
  if (!summary?.priceReliable) return "price_unconfirmed";
  if (summary.reviewRequired || summary.economicState === "revisar") return "review_required";
  if (summary.balanceCents === null || summary.balanceCents <= 0) return "no_balance";
  return null;
}

export const CUSTOMER_PAYMENT_BLOCK_COPY: Record<CustomerPaymentBlock, string> = {
  booking_cancelled: "Esta reserva está cancelada: no se puede pagar ni solicitar otro enlace.",
  seat_incident: "Estamos revisando las plazas: no realices otro pago ni solicites otro enlace.",
  review_required: "Estamos revisando el importe: no realices otro pago ni solicites otro enlace.",
  price_unconfirmed: "El precio todavía no está confirmado: no se puede pagar ni solicitar otro enlace.",
  no_balance: "Esta reserva no tiene saldo pendiente.",
};

export function customerBookingTimestamp(value: string | null): number | null {
  if (!value) return null;
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]), 23, 59, 59)
    : new Date(value);
  const timestamp = date.getTime();
  return Number.isFinite(timestamp) ? timestamp : null;
}

export function isUpcomingCustomerBooking(booking: Pick<CustomerBooking, "date" | "status">, now = Date.now()): boolean {
  if (booking.status === "cancelada") return false;
  const timestamp = customerBookingTimestamp(booking.date);
  return timestamp !== null && timestamp >= now;
}

export function formatCustomerBookingDate(value: string | null): string {
  const timestamp = customerBookingTimestamp(value);
  if (timestamp === null) return value?.trim() || "Fecha a acordar";
  const dateOnly = value ? /^\d{4}-\d{2}-\d{2}$/.test(value) : false;
  return new Date(timestamp).toLocaleDateString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    ...(dateOnly ? {} : { hour: "2-digit", minute: "2-digit" }),
  });
}
