import type { BookingPaymentSummary, PaymentEnvironment } from "@/lib/bookingPayments";

export const LOYALTY_CREDIT_POINTS = 10;
export const LOYALTY_REDEMPTION_POINTS = 30;
export const LOYALTY_REWARD_CENTS = 500;

export type LoyaltyEntry = {
  id: string;
  kind: "abono_asistencia" | "anulacion_abono" | "ajuste" | "canje";
  points: number;
  occurredAt: string;
  activity: string | null;
  environment: PaymentEnvironment;
  reversed: boolean;
  invalid: boolean;
};

export type AdminLoyaltyEntry = LoyaltyEntry & {
  reason: string;
  bookingId: string | null;
  relatedEntryId: string | null;
};

export type LoyaltyBooking = {
  id: string;
  activity: string;
  date: string | null;
  status: string;
  summary: BookingPaymentSummary;
  state: "elegible" | "pendiente" | "acreditada" | "anulada" | "cancelacion_pendiente" | "no_elegible";
  reason: string | null;
  attendanceConfirmedAt: string | null;
  creditEntryId: string | null;
  creditReversed: boolean;
  creditInvalid: boolean;
  canConfirm: boolean;
  canReconcile: boolean;
  canReverse: boolean;
};

export type AdminLoyaltyData = {
  ok: true;
  linked: boolean;
  profileVerified: boolean;
  balance: number;
  entries: AdminLoyaltyEntry[];
  bookings: LoyaltyBooking[];
  environment: PaymentEnvironment;
};

export type CustomerLoyaltyData = {
  ok: true;
  linked: boolean;
  balance: number;
  progress: number;
  remaining: number;
  rewardCents: number;
  entries: LoyaltyEntry[];
  repeatActivity: string | null;
};

export const LOYALTY_REASON_LABELS: Record<string, string> = {
  booking_cancelled: "Reserva cancelada",
  event_cancelled: "Salida cancelada",
  booking_not_confirmed: "Reserva no confirmada",
  seats_not_confirmed: "Plazas no confirmadas",
  date_not_reached: "La fecha real todavía no se ha alcanzado",
  date_unconfirmed: "Fecha pendiente de confirmar",
  price_unconfirmed: "Precio pendiente de confirmar",
  review_required: "Importe o cobro en revisión",
  invalid_total: "Total no válido",
  payment_pending: "Asistencia cerrada; pendiente de liquidar",
  holder_not_linked: "Titular verificado y vinculado necesario",
  attendance_conflict: "El cierre pertenece a otro titular o entorno",
  environment_conflict: "El movimiento pertenece a otro entorno",
  credit_conflict: "Ya existe un abono incompatible; revisa el historial",
  insufficient_balance: "Saldo insuficiente: hacen falta 30 puntos disponibles",
  same_booking_redemption: "El canje debe aplicarse a otra reserva distinta",
  cross_holder_redemption: "La reserva no pertenece al mismo titular",
  target_not_confirmed: "La reserva de destino debe estar confirmada",
  target_not_upcoming: "El canje debe registrarse en una próxima reserva, no en una ya realizada",
  explicit_benefit_confirmation_required: "Confirma el beneficio concedido, el margen y la no acumulación",
  refund_confirmation_required: "Confirma documentadamente la devolución total",
  booking_not_cancelled: "La reserva no consta cancelada",
  event_not_cancelled: "La salida no consta cancelada",
  invalid_adjustment: "Indica puntos válidos y un motivo de al menos 8 caracteres",
  invalid_reversal: "Indica el tipo y un motivo de al menos 8 caracteres",
  idempotency_conflict: "La clave de ajuste ya se usó con otros datos",
};

export const loyaltyReasonLabel = (reason?: string | null) =>
  reason ? LOYALTY_REASON_LABELS[reason] ?? "Requiere revisión administrativa" : null;

export function loyaltyEntryLabel(entry: Pick<LoyaltyEntry, "kind" | "reversed" | "invalid">, admin = false): string {
  if (entry.kind === "abono_asistencia") {
    if (entry.reversed) return "Abono anulado";
    if (entry.invalid) return admin ? "Abono cancelado pendiente de anular" : "Puntos no disponibles por cancelación";
    return "Actividad realizada y liquidada";
  }
  return { anulacion_abono: "Anulación de abono", ajuste: "Ajuste administrativo", canje: "Canje supervisado · beneficio de 5 €" }[entry.kind];
}
