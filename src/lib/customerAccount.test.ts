import { describe, expect, it } from "vitest";
import { customerBookingTimestamp, customerPaymentBlockReason, formatCustomerBookingDate, isUpcomingCustomerBooking, type CustomerBooking } from "./customerAccount";

describe("clasificación de reservas del cliente", () => {
  it("mantiene una salida de hoy en próximas y separa canceladas e históricas", () => {
    const now = new Date(2026, 11, 14, 12).getTime();
    expect(isUpcomingCustomerBooking({ date: "2026-12-14", status: "confirmada" }, now)).toBe(true);
    expect(isUpcomingCustomerBooking({ date: "2026-12-13", status: "confirmada" }, now)).toBe(false);
    expect(isUpcomingCustomerBooking({ date: "2099-01-01", status: "cancelada" }, now)).toBe(false);
    expect(isUpcomingCustomerBooking({ date: null, status: "nueva" }, now)).toBe(false);
  });

  it("no desplaza una fecha local por la zona horaria", () => {
    const date = new Date(customerBookingTimestamp("2026-12-20")!);
    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(11);
    expect(date.getDate()).toBe(20);
    expect(formatCustomerBookingDate(null)).toBe("Fecha a acordar");
  });

  const summary = { priceReliable: true, reviewRequired: false, economicState: "parcial", balanceCents: 6300 } as CustomerBooking["summary"];
  it.each([
    ["cancelada", summary, "booking_cancelled"],
    ["incidencia_plazas", summary, "seat_incident"],
    ["confirmada", { ...summary, reviewRequired: true }, "review_required"],
    ["confirmada", { ...summary, priceReliable: false }, "price_unconfirmed"],
    ["confirmada", { ...summary, balanceCents: 0 }, "no_balance"],
    ["confirmada", summary, null],
  ] as const)("aplica la regla de pago para %s", (status, economic, expected) => {
    expect(customerPaymentBlockReason({ status, summary: economic })).toBe(expected);
  });
});
