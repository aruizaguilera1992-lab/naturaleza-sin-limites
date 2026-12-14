import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import MiCuenta from "./MiCuenta";

const api = vi.hoisted(() => ({ getUser: vi.fn(), rpc: vi.fn(), signOut: vi.fn(), listen: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getUser: api.getUser, signOut: api.signOut, onAuthStateChange: api.listen }, rpc: api.rpc } }));
vi.mock("@/lib/stripe", () => ({ getStripeEnvironment: () => "sandbox" }));
vi.mock("@/components/Navbar", () => ({ Navbar: () => <nav>Navegación</nav> }));
vi.mock("@/components/Footer", () => ({ Footer: () => <footer>Pie</footer> }));

const account = { ok: true, email: "titular.local", linkStatus: "vinculada", linkedAt: null, requestedAt: null, profile: { fullName: "Titular propio", phone: "", interests: ["barranquismo"] } };
const bookings = { ok: true, bookings: [
  { id: "upcoming", activity: "Salida propia", date: "2099-12-20", people: "1", status: "confirmada", summary: { totalCents: 9000, paidCents: 2700, balanceCents: 6300, currency: "eur", priceReliable: true, economicState: "parcial", reviewRequired: false }, payment: { token: "own-valid", amountCents: 6300, currency: "eur", environment: "sandbox", expiresAt: "2099-12-01" } },
  { id: "past", activity: "Salida anterior", date: "2020-01-10", people: "2", status: "confirmada", summary: { totalCents: 18000, paidCents: 5400, balanceCents: 12600, currency: "eur", priceReliable: true, economicState: "parcial", reviewRequired: false }, payment: null },
] };

function mount() {
  const client = new QueryClient();
  const clear = vi.spyOn(client, "clear");
  render(<HelmetProvider><QueryClientProvider client={client}><MemoryRouter><MiCuenta /></MemoryRouter></QueryClientProvider></HelmetProvider>);
  return { clear };
}

beforeEach(() => {
  vi.resetAllMocks();
  api.listen.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  api.signOut.mockResolvedValue({ error: null });
});
afterEach(cleanup);

describe("Mi cuenta", () => {
  it("mantiene el acceso de invitado y no consulta datos privados", async () => {
    api.getUser.mockResolvedValue({ data: { user: null }, error: null });
    mount();
    expect(await screen.findByRole("button", { name: "Identificarme con Google" })).toBeInTheDocument();
    expect(screen.getByText(/Reservar sin cuenta sigue estando disponible/)).toBeInTheDocument();
    expect(api.rpc).not.toHaveBeenCalled();
  });

  it("muestra los importes propios, el enlace vigente y permite pedir otro sin cargos", async () => {
    api.getUser.mockResolvedValue({ data: { user: { id: "client-a" } }, error: null });
    api.rpc.mockImplementation(async (name: string) => {
      if (name === "get_my_customer_account") return { data: account, error: null };
      if (name === "get_my_customer_bookings") return { data: bookings, error: null };
      if (name === "request_customer_payment_link") return { data: { ok: true }, error: null };
      return { data: null, error: null };
    });
    mount();
    expect(await screen.findByText("Salida propia")).toBeInTheDocument();
    expect(screen.getAllByText("90,00 €").length).toBeGreaterThan(0);
    expect(screen.getAllByText("27,00 €").length).toBeGreaterThan(0);
    expect(screen.getAllByText("63,00 €").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: /Ir al pago/ })).toHaveAttribute("href", "/pago/own-valid");
    expect(screen.queryByRole("link", { name: /other-client/ })).not.toBeInTheDocument();
    const request = screen.getByRole("button", { name: "Solicitar enlace de pago" });
    fireEvent.click(request);
    await waitFor(() => expect(api.rpc).toHaveBeenCalledWith("request_customer_payment_link", { _booking_id: "past", _environment: "sandbox" }));
    expect(api.rpc).not.toHaveBeenCalledWith("create_or_reuse_payment_request", expect.anything());
  });

  it("no ofrece pagar ni pedir enlaces en canceladas, incidencias, revisiones, liquidadas o precios no fiables", async () => {
    api.getUser.mockResolvedValue({ data: { user: { id: "client-a" } }, error: null });
    const summary = { totalCents: 9000, paidCents: 0, balanceCents: 9000, currency: "eur", priceReliable: true, economicState: "sin_pago", reviewRequired: false };
    const blocked = [
      { id: "cancelled", activity: "Cancelada propia", status: "cancelada", summary },
      { id: "incident", activity: "Incidencia propia", status: "incidencia_plazas", summary },
      { id: "review", activity: "Revisión propia", status: "confirmada", summary: { ...summary, reviewRequired: true, economicState: "revisar" } },
      { id: "settled", activity: "Liquidada propia", status: "confirmada", summary: { ...summary, balanceCents: 0, paidCents: 9000, economicState: "liquidada" } },
      { id: "unreliable", activity: "Precio pendiente propio", status: "confirmada", summary: { ...summary, priceReliable: false, balanceCents: null, totalCents: null, economicState: "revisar", reviewRequired: true } },
    ].map((booking) => ({ ...booking, date: "2020-01-10", people: "1", payment: { token: `token-${booking.id}`, amountCents: 1000, currency: "eur", environment: "sandbox", expiresAt: "2099-12-01" } }));
    api.rpc.mockImplementation(async (name: string) => ({ data: name === "get_my_customer_account" ? account : { ok: true, bookings: blocked }, error: null }));
    mount();
    expect(await screen.findByText("Cancelada propia")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Ir al pago/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Solicitar enlace de pago" })).not.toBeInTheDocument();
    expect(api.rpc).not.toHaveBeenCalledWith("request_customer_payment_link", expect.anything());
  });

  it("bloquea el área si el correo no está verificado", async () => {
    api.getUser.mockResolvedValue({ data: { user: { id: "unverified" } }, error: null });
    api.rpc.mockResolvedValue({ data: { ok: false, reason: "email_unverified" }, error: null });
    mount();
    expect(await screen.findByRole("alert")).toHaveTextContent("correo todavía no está verificado");
    expect(api.rpc).not.toHaveBeenCalledWith("get_my_customer_bookings", expect.anything());
  });

  it("vacía los datos privados y la caché al cerrar sesión", async () => {
    api.getUser.mockResolvedValue({ data: { user: { id: "client-a" } }, error: null });
    api.rpc.mockImplementation(async (name: string) => ({ data: name === "get_my_customer_account" ? account : bookings, error: null }));
    const { clear } = mount();
    expect(await screen.findByText("Salida propia")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar sesión" }));
    expect(await screen.findByRole("button", { name: "Identificarme con Google" })).toBeInTheDocument();
    expect(screen.queryByText("Salida propia")).not.toBeInTheDocument();
    expect(clear).toHaveBeenCalled();
    expect(api.signOut).toHaveBeenCalled();
  });
});
