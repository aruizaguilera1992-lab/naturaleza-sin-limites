import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { invalidateCatalogForOuting } from "@/lib/catalogForOutingCache";
import ReservarActividad from "./ReservarActividad";

const api = vi.hoisted(() => ({ rpc: vi.fn(), invoke: vi.fn(), events: [] as unknown[] }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: api.rpc, functions: { invoke: api.invoke } } }));
vi.mock("@/lib/depositIntent", () => ({ depositIntentId: vi.fn(), forgetDepositIntent: vi.fn(), savedDepositIntent: () => null }));
vi.mock("@/hooks/useActivityEvents", () => ({
  useActivityEvents: () => ({ events: api.events, loading: false, error: null, reload: vi.fn() }),
}));
vi.mock("@/hooks/useOutingPhoto", () => ({ useOutingPhotoState: () => ({ url: null, settled: true }) }));
vi.mock("@/components/PaymentTestModeBanner", () => ({ PaymentTestModeBanner: () => null }));

beforeEach(() => {
  invalidateCatalogForOuting();
  api.events = [];
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function Go() {
  const navigate = useNavigate();
  return <button type="button" onClick={() => navigate("/reservar/vias-ferratas/ferrata-benaojan")}>otra actividad</button>;
}
const renderBooking = (path: string) =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[path]}>
        <Go />
        <Routes>
          <Route path="/reservar/:category/:slug" element={<ReservarActividad />} />
        </Routes>
      </MemoryRouter>
    </HelmetProvider>,
  );
const LENTEGI = "/reservar/barranquismo/rio-lentegi";
const lentegi = { key: "barranquismo:rio-lentegi", name: "Lentegí Clásico", pricePerPersonEuros: 55 };
const tariff = () => screen.getByTestId("request-tariff");

it("fecha a petición: tarifa orientativa del panel (55 €, no los 45 € de la base) y ningún cobro", async () => {
  api.rpc.mockResolvedValue({ data: lentegi, error: null });
  renderBooking(LENTEGI);
  await waitFor(() => expect(tariff()).toHaveTextContent("55 €"));
  expect(tariff()).toHaveTextContent("Tarifa orientativa por persona");
  expect(tariff()).toHaveTextContent("Solicitud sin cobro");
  expect(screen.getAllByText("Lentegí Clásico").length).toBeGreaterThan(0);
  expect(document.body.textContent).not.toMatch(/45 ?€|señal 30 %|Pagar señal/);
  expect(screen.getByRole("button", { name: "Solicitar fecha" })).toBeInTheDocument();
  expect(api.invoke).not.toHaveBeenCalled();
});

it("mientras carga, con precio vaciado o con error de red no aparece la tarifa antigua", async () => {
  let resolve!: (v: unknown) => void;
  api.rpc.mockReturnValueOnce(new Promise((r) => (resolve = r)));
  renderBooking(LENTEGI);
  expect(tariff()).toHaveTextContent("Comprobando tarifa…");
  expect(document.body.textContent).not.toMatch(/45 ?€/);
  resolve({ data: { ...lentegi, pricePerPersonEuros: null }, error: null });
  await waitFor(() => expect(tariff()).toHaveTextContent("Precio a consultar"));
  expect(document.body.textContent).not.toMatch(/(45|55) ?€/);
  cleanup();

  invalidateCatalogForOuting();
  api.rpc.mockResolvedValueOnce({ data: null, error: { message: "network" } });
  renderBooking(LENTEGI);
  await waitFor(() => expect(tariff()).toHaveTextContent("Precio a consultar"));
  expect(document.body.textContent).not.toMatch(/45 ?€/);
});

it("la salida programada elegida manda con su precio real y su señal, no con la tarifa del catálogo", async () => {
  api.rpc.mockResolvedValue({ data: lentegi, error: null });
  api.events = [{
    id: "evt-9", category: "barranquismo", slug: "rio-lentegi", title: "Lentegí", startDate: new Date("2027-05-08T07:00:00Z"),
    starts_at: "2027-05-08T07:00:00Z", capacity_total: 6, seats_reserved: 0, freeSeats: 6, isFull: false, pricePerPerson: 60,
    price_cents: 6000, status: "publicada", zone: "Lentegí",
  }];
  renderBooking(`${LENTEGI}?evento=evt-9`);
  expect(await screen.findByRole("button", { name: /Pagar señal de 18,00/ })).toBeInTheDocument();
  expect(document.body.textContent).toMatch(/60,00\s€ × 1/);
  expect(screen.queryByTestId("request-tariff")).not.toBeInTheDocument();
});

it("al cambiar de actividad no se arrastran los datos escritos ni la tarifa de la anterior", async () => {
  api.rpc.mockImplementation((_fn: string, args: { p_slug: string }) =>
    Promise.resolve({ data: args.p_slug === "rio-lentegi" ? lentegi : null, error: null }));
  renderBooking(LENTEGI);
  await waitFor(() => expect(tariff()).toHaveTextContent("55 €"));
  fireEvent.change(screen.getByLabelText("Nombre y apellidos"), { target: { value: "Persona Ficticia" } });

  fireEvent.click(screen.getByRole("button", { name: "otra actividad" }));
  await waitFor(() => expect(tariff()).toHaveTextContent("45 €"));
  expect(screen.getByLabelText("Nombre y apellidos")).toHaveValue("");
  expect(document.body.textContent).not.toMatch(/55 ?€|Lentegí/);
  expect(screen.getAllByText("Vía Ferrata de Benaoján").length).toBeGreaterThan(0);
});
