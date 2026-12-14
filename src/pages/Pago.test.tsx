import { render, screen } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Pago from "./Pago";

const api = vi.hoisted(() => ({ invoke: vi.fn(), payment: null as any }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke: api.invoke } } }));
vi.mock("@/lib/stripe", () => ({ getStripe: vi.fn() }));
vi.mock("@/components/PaymentTestModeBanner", () => ({ PaymentTestModeBanner: () => null }));
vi.mock("@/hooks/useCatalogForOuting", () => ({ useCatalogForOuting: () => ({ override: null }) }));
vi.mock("@/hooks/useOutingPhoto", () => ({ useOutingPhotoState: () => ({ url: null, settled: true }) }));
vi.mock("@stripe/react-stripe-js", () => ({ EmbeddedCheckout: () => null, EmbeddedCheckoutProvider: () => null }));

const payment = {
  kind: "manual",
  totalCents: 24300,
  paidCents: 16200,
  balanceCents: 8100,
  unitCents: null,
  discountCents: 2700,
  economicState: "parcial",
  priceReliable: true,
  reviewRequired: false,
  environment: "sandbox",
  sessionState: null,
  bookingState: "confirmada",
  hasEvent: false,
  concept: "Pago adicional",
  amountCents: 1000,
  currency: "eur",
  status: "pagado",
  paidAt: "2026-12-14T10:00:00Z",
  activity: "Actividad sintética",
  date: "2027-01-20",
  people: "3",
};

function mount() {
  return render(<HelmetProvider><MemoryRouter initialEntries={["/pago/abcdef0123456789"]}><Routes><Route path="/pago/:token" element={<Pago />} /></Routes></MemoryRouter></HelmetProvider>);
}

beforeEach(() => {
  api.payment = payment;
  api.invoke.mockReset();
  api.invoke.mockImplementation(async () => ({ data: { payment: api.payment }, error: null }));
});

describe("Pago · resumen económico del sprint 1", () => {
  it("un pago manual adicional muestra acumulado y saldo sin llamarlo señal ni repetir fecha pendiente", async () => {
    mount();
    expect(await screen.findByRole("heading", { name: "Tu actividad está confirmada" })).toBeInTheDocument();
    expect(screen.getByText("Total neto")).toBeInTheDocument();
    expect(screen.getByText(/243,00/)).toBeInTheDocument();
    expect(screen.getByText("Pagado acumulado")).toBeInTheDocument();
    expect(screen.getByText(/162,00/)).toBeInTheDocument();
    expect(screen.getByText("Saldo pendiente")).toBeInTheDocument();
    expect(screen.getByText(/81,00/)).toBeInTheDocument();
    expect(screen.queryByText(/señal/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/fecha pendiente/i)).not.toBeInTheDocument();
  });

  it("un total desconocido se presenta como precio a confirmar y no expone motivos internos", async () => {
    api.payment = { ...payment, status: "pendiente", bookingState: null, totalCents: null, balanceCents: null, paidCents: 0, discountCents: null, priceReliable: false, economicState: "revisar" };
    mount();
    expect(await screen.findByText("Precio a confirmar")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Pagar 10,00/ })).toBeInTheDocument();
    expect(screen.queryByText(/superseded_by_payment|booking_cancelled|retired_at|checkout_review_required/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/señal/i)).not.toBeInTheDocument();
  });

  it("antes de un cobro adicional calcula el saldo posterior desde el acumulado real", async () => {
    api.payment = { ...payment, status: "pendiente", bookingState: "confirmada" };
    mount();
    expect(await screen.findByText("Saldo después de este pago")).toBeInTheDocument();
    expect(screen.getByText(/71,00/)).toBeInTheDocument();
    expect(screen.getByText("Pagado acumulado")).toBeInTheDocument();
    expect(screen.queryByText(/señal/i)).not.toBeInTheDocument();
  });
});
