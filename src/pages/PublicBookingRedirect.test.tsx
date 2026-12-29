import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActivityEvent } from "@/hooks/useActivityEvents";
import { getPublicActivityEventById } from "@/hooks/useActivityEvents";
import PublicBookingRedirect from "./PublicBookingRedirect";

vi.mock("@/hooks/useActivityEvents", () => ({
  getPublicActivityEventById: vi.fn(),
}));

const EVENT_ID = "6e320dab-8d31-4c6a-88af-e58864162bc9";
const mockedGetEvent = vi.mocked(getPublicActivityEventById);

function event(overrides: Partial<ActivityEvent> = {}): ActivityEvent {
  return {
    id: EVENT_ID,
    category: "vias-ferratas",
    slug: "ferrata-alfarnatura",
    title: "Vía Ferrata Alfarnatura",
    starts_at: "2027-01-03T09:00:00.000Z",
    startDate: new Date("2027-01-03T09:00:00.000Z"),
    status: "publicada",
    capacity_total: 6,
    seats_reserved: 0,
    freeSeats: 6,
    isFull: false,
    ...overrides,
  } as ActivityEvent;
}

function Destination() {
  const location = useLocation();
  return <p>{`Destino: ${location.pathname}${location.search}`}</p>;
}

function renderShortLink(entry = `/r/${EVENT_ID}`) {
  const queryClient = new QueryClient();
  return render(
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[entry]}>
          <Routes>
            <Route path="/r/:id" element={<PublicBookingRedirect />} />
            <Route path="/reservar/:category/:slug" element={<Destination />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </HelmetProvider>,
  );
}

beforeEach(() => {
  mockedGetEvent.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("enlace corto público de reserva", () => {
  it("redirige con replace a la URL interna exacta e ignora destinos externos", async () => {
    mockedGetEvent.mockResolvedValue(event());
    renderShortLink(`/r/${EVENT_ID}?next=https%3A%2F%2Fexample.com`);

    expect(await screen.findByText(`Destino: /reservar/vias-ferratas/ferrata-alfarnatura?evento=${EVENT_ID}`)).toBeInTheDocument();
    expect(mockedGetEvent).toHaveBeenCalledWith(EVENT_ID);
  });

  it("ofrece el calendario cuando la salida no está disponible", async () => {
    mockedGetEvent.mockResolvedValue(null);
    renderShortLink();

    expect(await screen.findByRole("link", { name: "Ver calendario" })).toHaveAttribute("href", "/calendario");
  });

  it("no redirige a reserva cuando la salida está completa", async () => {
    mockedGetEvent.mockResolvedValue(event({ isFull: true, freeSeats: 0 }));
    renderShortLink();

    expect(await screen.findByRole("link", { name: "Ver calendario" })).toHaveAttribute("href", "/calendario");
    expect(screen.queryByText(/^Destino:/)).not.toBeInTheDocument();
  });

  it("rechaza un id que no sea un UUID completo sin consultar", async () => {
    renderShortLink("/r/no-es-un-uuid");

    expect(await screen.findByRole("link", { name: "Ver calendario" })).toHaveAttribute("href", "/calendario");
    expect(mockedGetEvent).not.toHaveBeenCalled();
  });
});
