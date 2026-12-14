import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Admin from "./Admin";
const api = vi.hoisted(() => ({ getUser: vi.fn(), getSession: vi.fn(), from: vi.fn(), rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: api.from, rpc: api.rpc, auth: { getUser: api.getUser, getSession: api.getSession, signOut: vi.fn(), onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }) } } }));
vi.mock("@/lib/stripe", () => ({ getStripeEnvironment: () => "sandbox" }));
beforeEach(() => { vi.resetAllMocks(); api.rpc.mockResolvedValue({ data: null, error: null }); });
afterEach(cleanup);
function mount() { render(<HelmetProvider><QueryClientProvider client={new QueryClient()}><MemoryRouter><Admin /></MemoryRouter></QueryClientProvider></HelmetProvider>); }
it("signed-out admin offers login with retained admin destination", async () => {
  api.getUser.mockResolvedValue({ data: { user: null }, error: null });
  api.getSession.mockResolvedValue({ data: { session: null } });
  mount();
  expect(await screen.findByRole("link", { name: "LOGIN" })).toHaveAttribute("href", "/login?next=/admin");
  expect(api.from).not.toHaveBeenCalled();
});
it("verified user without admin role stays unauthorized with leave/logout and no login loop", async () => {
  api.getUser.mockResolvedValue({ data: { user: { id: "fixture" } }, error: null });
  api.getSession.mockResolvedValue({ data: { session: { user: { id: "fixture" } } } });
  api.from.mockReturnValue({ select() { return this; }, eq() { return this; }, then(resolve: any) { return Promise.resolve({ data: [], error: null }).then(resolve); } });
  mount();
  await screen.findByRole("heading", { name: "Acceso no autorizado" });
  expect(screen.getByRole("button", { name: "Cerrar sesión" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Volver a la web" })).toHaveAttribute("href", "/");
  expect(screen.queryByRole("link", { name: "LOGIN" })).not.toBeInTheDocument();
  expect(api.from).toHaveBeenCalledTimes(1);
  expect(api.from).toHaveBeenCalledWith("user_roles");
});

it("legacy confirmed booking with paid seat error is actionable, filtered and never shown as all clear", async () => {
  api.getUser.mockResolvedValue({ data: { user: { id: "fixture" } }, error: null });
  api.getSession.mockResolvedValue({ data: { session: { user: { id: "fixture" } } } });
  api.from.mockImplementation((table: string) => {
    const data = table === "user_roles" ? [{ role: "admin" }]
      : table === "bookings" ? [{ id: "booking-fixture", activity: "LOCAL INCIDENT", name: "Persona ficticia", contact: "fixture@example.test",
        status: "confirmada", created_at: "2026-10-16T10:00:00Z", event_id: null, number_of_people: "2" }]
      : table === "payment_requests" ? [{ id: "payment-fixture", booking_id: "booking-fixture", status: "pagado", last_error: "plazas: sin_plazas",
        amount_cents: 2100, currency: "eur", concept: "LOCAL INCIDENT", created_at: "2026-10-16T10:00:00Z", environment: "sandbox" }]
      : [];
    const query = { select() { return this; }, eq() { return this; }, order() { return this; }, limit() { return this; }, gte() { return this; },
      then(resolve: (value: unknown) => unknown) { return Promise.resolve({ data, error: null }).then(resolve); } };
    return query;
  });
  mount();
  const incidents = await screen.findByRole("button", { name: "Incidencias de plazas 1" });
  expect(screen.queryByText("Nada pendiente. Todo al día.")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /LOCAL INCIDENT.*Incidencia de plazas/ })).toBeInTheDocument();
  fireEvent.click(incidents);
  const booking = screen.getByRole("button", { name: /LOCAL INCIDENT Incidencia de plazas/ });
  fireEvent.click(booking);
  expect(await screen.findByRole("region", { name: "Detalle de la reserva de Persona ficticia" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Cobros" })).toBeInTheDocument();
  expect(screen.queryByText("Confirmada", { exact: true })).not.toBeInTheDocument();
});

it("muestra las vinculaciones pendientes desde Contactos sin abrir fichas", async () => {
  api.getUser.mockResolvedValue({ data: { user: { id: "fixture" } }, error: null });
  api.getSession.mockResolvedValue({ data: { session: { user: { id: "fixture" } } } });
  api.from.mockImplementation((table: string) => {
    const data = table === "user_roles" ? [{ role: "admin" }] : [];
    return { select() { return this; }, eq() { return this; }, order() { return this; }, limit() { return this; }, gte() { return this; },
      then(resolve: (value: unknown) => unknown) { return Promise.resolve({ data, error: null }).then(resolve); } };
  });
  api.rpc.mockImplementation(async (name: string) => ({ data: name === "admin_customer_link_pending_count" ? 2 : null, error: null }));
  mount();
  const navigation = await screen.findByRole("navigation", { name: "Secciones del panel" });
  const contacts = within(navigation).getByRole("button", { name: /Contactos/ });
  expect(contacts).toHaveTextContent("2");
  fireEvent.click(contacts);
  expect(await screen.findByText("2 solicitud(es) de vinculación pendientes de revisar.")).toBeInTheDocument();
  expect(api.rpc).toHaveBeenCalledWith("admin_customer_link_pending_count");
});
