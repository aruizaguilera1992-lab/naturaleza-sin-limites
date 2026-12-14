import { describe, expect, it } from "vitest";
import { paymentsForEnvironment, suggestedDepositFromSummary, type BookingPaymentSummary, type PaymentRequest } from "./bookingPayments";

const request: PaymentRequest = {
  id: "p1", booking_id: "b1", contact_id: null, token: "abcdef0123456789", amount_cents: 2700,
  currency: "eur", concept: "Prueba", status: "pagado", paid_at: null, payment_reference: null,
  created_at: "2026-12-01T10:00:00Z", environment: "sandbox", expires_at: "2027-01-01T00:00:00Z", kind: "senal",
};

const summary: BookingPaymentSummary = {
  bookingId: "b1", environment: "sandbox", currency: "eur", grossCents: 9000, discountCents: 0,
  discountPercent: 0, totalCents: 9000, paidCents: 0, balanceCents: 9000, unitCents: null,
  depositCents: null, participants: 1, priceSource: "ficha", priceReliable: true,
  economicState: "sin_pago", reviewRequired: false, bookingStatus: "confirmada",
};

describe("contratos económicos del panel", () => {
  it("filtra el entorno antes de sumar o contar cobros", () => {
    const live = { ...request, id: "p2", environment: "live" as const };
    const rows = paymentsForEnvironment([request, live], "sandbox");
    expect(rows.map((row) => row.id)).toEqual(["p1"]);
    expect(rows.reduce((sum, row) => sum + row.amount_cents, 0)).toBe(2700);
  });

  it("propone 30 % solo con precio fiable y sin pagos previos", () => {
    expect(suggestedDepositFromSummary(summary, [], {})).toBe(2700);
    expect(suggestedDepositFromSummary({ ...summary, paidCents: 100, economicState: "parcial" }, [], {})).toBeNull();
    expect(suggestedDepositFromSummary({ ...summary, priceReliable: false, totalCents: null, balanceCents: null }, [], {})).toBeNull();
  });

  it("no propone otra señal si la original está pagada o sigue vigente", () => {
    expect(suggestedDepositFromSummary(summary, [request], {})).toBeNull();
    const pending = { ...request, status: "pendiente" };
    expect(suggestedDepositFromSummary(summary, [pending], { p1: null })).toBeNull();
    expect(suggestedDepositFromSummary(summary, [pending], { p1: "expired" })).toBe(2700);
  });
});
