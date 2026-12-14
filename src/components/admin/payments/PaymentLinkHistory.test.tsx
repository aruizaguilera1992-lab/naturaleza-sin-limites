import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PaymentLinkHistory } from "./PaymentLinkHistory";
import type { PaymentRequest } from "@/lib/bookingPayments";

const payment: PaymentRequest = {
  id: "p1", booking_id: "b1", contact_id: null, token: "abcdef0123456789",
  amount_cents: 7290, currency: "eur", concept: "Cobro antiguo", status: "pendiente",
  paid_at: null, payment_reference: null, created_at: "2026-12-01T10:00:00Z",
  environment: "sandbox", expires_at: "2026-12-20T10:00:00Z", kind: "manual",
};

beforeEach(() => {
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
});

describe("PaymentLinkHistory", () => {
  it("impide copiar o reenviar un enlace superado y muestra el motivo", () => {
    render(<PaymentLinkHistory payments={[payment]} blockReasons={{ p1: "superseded_by_payment" }} onRetire={vi.fn()} onCopied={vi.fn()} />);
    expect(screen.getByText(/Superado por un pago posterior/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Copiar enlace" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Copiar para WhatsApp" })).not.toBeInTheDocument();
  });

  it("retira con confirmación y el motivo detectado por el servidor", async () => {
    const onRetire = vi.fn().mockResolvedValue(true);
    render(<PaymentLinkHistory payments={[payment]} blockReasons={{ p1: "superseded_by_payment" }} onRetire={onRetire} onCopied={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Retirar enlace" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Motivo de la retirada" })).toHaveTextContent("Superado por un pago posterior");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar retirada" }));
    await waitFor(() => expect(onRetire).toHaveBeenCalledWith(payment, "superseded_by_payment"));
  });

  it("mantiene las acciones en un enlace vigente y no permite retirar señales automáticas", () => {
    const automatic = { ...payment, id: "p2", token: "abcdef012345678a", kind: "senal" };
    render(<PaymentLinkHistory payments={[payment, automatic]} blockReasons={{ p1: null, p2: null }} onRetire={vi.fn()} onCopied={vi.fn()} />);
    expect(screen.getAllByRole("button", { name: "Copiar enlace" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Retirar enlace" })).toHaveLength(1);
  });
});
