import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { CustomerLoyalty } from "./CustomerLoyalty";

const api = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: api.rpc } }));

beforeEach(() => {
  vi.resetAllMocks();
  api.rpc.mockResolvedValue({ data: {
    ok: true, linked: true, balance: 20, progress: 20, remaining: 10, rewardCents: 500, repeatActivity: "Barranco propio",
    entries: [{ id: "entry", kind: "abono_asistencia", points: 10, occurredAt: "2026-01-10T10:00:00Z", activity: "Barranco propio", environment: "sandbox", reversed: false, invalid: false, reason: "NOTA INTERNA", actorId: "actor-secreto" }],
  }, error: null });
});
afterEach(cleanup);

describe("Mi cuenta · fidelización segura", () => {
  it("muestra saldo, progreso, historial público y acciones sin notas internas", async () => {
    render(<MemoryRouter><CustomerLoyalty environment="sandbox" /></MemoryRouter>);
    expect(await screen.findByText("20")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "20");
    expect(screen.getByText(/Te faltan 10 puntos/)).toBeInTheDocument();
    expect(screen.getByText("Actividad realizada y liquidada")).toBeInTheDocument();
    expect(screen.queryByText(/NOTA INTERNA/)).not.toBeInTheDocument();
    expect(screen.queryByText(/actor-secreto/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Consultar al guía" })).toHaveAttribute("href", expect.stringContaining("https://wa.me/34685609542"));
    expect(screen.getByRole("link", { name: "Repetir una actividad" })).toHaveAttribute("href", "/actividades");
    expect(api.rpc).toHaveBeenCalledWith("get_my_loyalty", { _environment: "sandbox" });
  });

  it("no ofrece historial cuando el vínculo está revocado", async () => {
    api.rpc.mockResolvedValue({ data: { ok: true, linked: false, balance: 0, progress: 0, remaining: 30, rewardCents: 500, entries: [], repeatActivity: null }, error: null });
    render(<MemoryRouter><CustomerLoyalty environment="sandbox" /></MemoryRouter>);
    expect(await screen.findByText(/cuenta del titular|verificado y vinculado tu cuenta/)).toBeInTheDocument();
    expect(screen.queryByText("Tu historial")).not.toBeInTheDocument();
  });
});
