import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BookingEconomics } from "./BookingEconomics";
import type { BookingPaymentSummary } from "@/lib/bookingPayments";

const summary: BookingPaymentSummary = {
  bookingId: "b1", environment: "sandbox", currency: "eur", grossCents: 27000,
  discountCents: 2700, discountPercent: 10, totalCents: 24300, paidCents: 16200,
  balanceCents: 8100, unitCents: 9000, depositCents: null, participants: 3,
  priceSource: "ficha", priceReliable: true, economicState: "parcial", reviewRequired: false,
  bookingStatus: "confirmada",
};

describe("BookingEconomics", () => {
  it("muestra neto, acumulado y saldo sin confundirlos con la reserva confirmada", () => {
    render(<BookingEconomics summary={summary} />);
    expect(screen.getByText("Pago parcial")).toBeInTheDocument();
    expect(screen.getByText("Total neto")).toBeInTheDocument();
    expect(screen.getByText("243,00 €")).toBeInTheDocument();
    expect(screen.getByText("162,00 €")).toBeInTheDocument();
    expect(screen.getByText("81,00 €")).toBeInTheDocument();
    expect(screen.getByText("Descuento (10 %)")).toBeInTheDocument();
    expect(screen.queryByText(/señal/i)).not.toBeInTheDocument();
  });

  it("no inventa saldo ni señal cuando el precio no es fiable", () => {
    render(<BookingEconomics summary={{ ...summary, priceReliable: false, priceSource: "ninguna", totalCents: null, balanceCents: null, paidCents: 1000, economicState: "revisar", reviewRequired: true }} />);
    expect(screen.getByText("Precio a confirmar")).toBeInTheDocument();
    expect(screen.queryByText("Saldo pendiente")).not.toBeInTheDocument();
    expect(screen.queryByText(/señal original/i)).not.toBeInTheDocument();
  });

  it("señala un exceso en lugar de ocultarlo con un saldo cero", () => {
    render(<BookingEconomics summary={{ ...summary, paidCents: 25000, balanceCents: -700, economicState: "revisar", reviewRequired: true }} />);
    expect(screen.getByText("Exceso pagado")).toBeInTheDocument();
    expect(screen.getByText("7,00 €")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Revisa los importes");
  });
});
