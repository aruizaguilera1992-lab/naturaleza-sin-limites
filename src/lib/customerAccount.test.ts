import { describe, expect, it } from "vitest";
import { customerBookingTimestamp, formatCustomerBookingDate, isUpcomingCustomerBooking } from "./customerAccount";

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
});
