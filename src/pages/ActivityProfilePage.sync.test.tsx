import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { invalidateCatalogForOuting } from "@/lib/catalogForOutingCache";
import ActivityProfilePage from "./ActivityProfilePage";

const api = vi.hoisted(() => ({ rpc: vi.fn(), events: [] as unknown[] }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: api.rpc } }));
vi.mock("@/hooks/useActivityEvents", () => ({
  useActivityEvents: () => ({ events: api.events, loading: false, error: null, reload: vi.fn() }),
}));
vi.mock("@/hooks/useOutingPhoto", () => ({ useOutingPhotoState: () => ({ url: null, settled: true }) }));
vi.mock("@/components/Navbar", () => ({ Navbar: () => null }));
vi.mock("@/components/Footer", () => ({ Footer: () => null }));
vi.mock("@/components/WhatsAppButton", () => ({ WhatsAppButton: () => null }));
vi.mock("@/components/ScrollToTop", () => ({ ScrollToTop: () => null }));
vi.mock("@/components/actividades/ActivityHeroCarousel", () => ({ ActivityHeroCarousel: () => null }));

beforeEach(() => {
  invalidateCatalogForOuting();
  api.events = [];
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function Go() {
  const navigate = useNavigate();
  return <button type="button" onClick={() => navigate("/actividades/barranquismo/rio-lentegi")}>ir a lentegí</button>;
}
const renderPage = (path: string) =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[path]}>
        <Go />
        <Routes>
          <Route path="/actividades/:category/:slug" element={<ActivityProfilePage />} />
        </Routes>
      </MemoryRouter>
    </HelmetProvider>,
  );
const ALFARNATURA = "/actividades/vias-ferratas/ferrata-alfarnatura";
const alfarnaturaOverride = {
  key: "ferratas:ferrata-alfarnatura", grade: "K2", duration: "1–2 h", pricePerPersonEuros: 35, minAge: 8, experience: false,
  highlights: ["Desde 10 años", "Dos puentes colgantes"], requirements: ["Desde 8", "No tener vértigo"],
};
const mainText = () => document.querySelector("main")?.textContent ?? "";

it("Alfarnatura: ficha, acordeones y botones usan lo guardado en el panel", async () => {
  api.rpc.mockResolvedValue({ data: alfarnaturaOverride, error: null });
  renderPage(ALFARNATURA);
  const facts = await screen.findByTestId("activity-facts");
  expect(within(facts).getByText("Desde 8 años")).toBeInTheDocument();
  expect(within(facts).getByText("K2")).toBeInTheDocument();
  expect(within(facts).getByText("1–2 h")).toBeInTheDocument();
  expect(screen.getByTestId("panel-price")).toHaveTextContent("35 €");
  expect(screen.getByTestId("panel-price-caption")).toHaveTextContent("Tarifa orientativa por persona");
  expect(screen.getByTestId("mobile-price")).toHaveTextContent("35 €");
  expect(screen.getByText("Dos puentes colgantes")).toBeInTheDocument();
  expect(screen.getByText("No tener vértigo")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Preguntas frecuentes" }));
  fireEvent.click(screen.getByRole("button", { name: "Sobre la zona y la actividad" }));
  const text = mainText();
  expect(text).toContain("Edad mínima: 8 años.");
  expect(text).not.toMatch(/10 años/);
  expect(text).not.toMatch(/\b0 (puente|tirolina)/);
  expect(text).not.toContain("…");
  // Sin fechas: el mismo botón en el panel de escritorio y en la barra móvil.
  expect(screen.getAllByRole("link", { name: "Solicitar fecha" })).toHaveLength(2);
  expect(screen.queryByRole("link", { name: "Reservar plaza" })).not.toBeInTheDocument();
});

it("con salidas con plazas, escritorio y móvil ofrecen «Reservar plaza» y la salida muestra su tarifa propia", async () => {
  api.rpc.mockResolvedValue({ data: alfarnaturaOverride, error: null });
  api.events = [{ id: "evt-1", startDate: new Date("2027-03-06T08:00:00Z"), freeSeats: 4, isFull: false, pricePerPerson: 42 }];
  renderPage(ALFARNATURA);
  await screen.findByTestId("activity-facts");
  expect(screen.getAllByRole("link", { name: "Reservar plaza" })).toHaveLength(2);
  expect(screen.getByRole("link", { name: /Reservar salida del/ })).toHaveTextContent("42 €");
  // Junto a «Reservar plaza» se enseña lo que se cobra (42 €), no la tarifa del catálogo (35 €).
  expect(screen.getByTestId("panel-price")).toHaveTextContent("42 €");
  expect(screen.getByTestId("panel-price-caption")).toHaveTextContent("Precio por persona");
  expect(screen.getByTestId("mobile-price")).toHaveTextContent("42 €");
  fireEvent.click(screen.getByRole("button", { name: "Preguntas frecuentes" }));
  expect(mainText()).toContain("42 € por persona");
  expect(mainText()).not.toMatch(/35 ?€/);
});

it("precio vaciado en el panel: «Precio a consultar», sin recuperar los 35 €", async () => {
  api.rpc.mockResolvedValue({ data: { ...alfarnaturaOverride, pricePerPersonEuros: null }, error: null });
  renderPage(ALFARNATURA);
  await screen.findByTestId("activity-facts");
  expect(screen.getByTestId("panel-price")).toHaveTextContent("Precio a consultar");
  expect(screen.getByTestId("mobile-price")).toHaveTextContent("Precio a consultar");
  expect(mainText()).not.toMatch(/35 ?€/);
  expect(screen.getAllByRole("link", { name: "Solicitar fecha" })).toHaveLength(2);
});

it("error de red: la ficha original se ve, pero el importe queda a consultar", async () => {
  api.rpc.mockResolvedValue({ data: null, error: { message: "network" } });
  renderPage(ALFARNATURA);
  await screen.findByTestId("activity-facts");
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Vía Ferrata Alfarnatura");
  expect(screen.getByTestId("panel-price")).toHaveTextContent("Precio a consultar");
  expect(mainText()).not.toMatch(/35 ?€/);
});

it("carga pendiente y cambio de ruta: ni tarifa antigua ni datos de la actividad anterior", async () => {
  let resolveLentegi!: (v: unknown) => void;
  api.rpc.mockImplementation((_fn: string, args: { p_slug: string }) =>
    args.p_slug === "ferrata-alfarnatura"
      ? Promise.resolve({ data: alfarnaturaOverride, error: null })
      : new Promise((r) => (resolveLentegi = r)));
  renderPage(ALFARNATURA);
  await screen.findByTestId("activity-facts");

  fireEvent.click(screen.getByRole("button", { name: "ir a lentegí" }));
  // Mientras se comprueba el catálogo de Lentegí no hay cifras: ni 35 € ni los 45 € de su base.
  expect(screen.getByRole("status", { name: "Cargando la ficha de la actividad" })).toBeInTheDocument();
  expect(screen.getByTestId("price-pending")).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(/(35|45) ?€|Alfarnatura|Dos puentes/);

  await act(async () => resolveLentegi({ data: { key: "barranquismo:rio-lentegi", name: "Lentegí Clásico", pricePerPersonEuros: 55, duration: "4–4,5 h", grade: "V3-A3-III" }, error: null }));
  await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Lentegí Clásico"));
  expect(screen.getByTestId("panel-price")).toHaveTextContent("55 €");
  const text = mainText();
  expect(text).toContain("4–4,5 h");
  expect(text).toContain("V3-A3-III");
  expect(text).not.toMatch(/45 ?€|3-4 horas|V2 A3 II|Alfarnatura/);
});

it("sin ficha en el panel (Benaoján) se muestra la ficha original con su tarifa", async () => {
  api.rpc.mockResolvedValue({ data: null, error: null });
  renderPage("/actividades/vias-ferratas/ferrata-benaojan");
  const facts = await screen.findByTestId("activity-facts");
  expect(within(facts).getByText("Desde 12 años")).toBeInTheDocument();
  expect(screen.getByTestId("panel-price")).toHaveTextContent("45 €");
  expect(mainText()).not.toMatch(/\b0 (puente|tirolina)/);
});
