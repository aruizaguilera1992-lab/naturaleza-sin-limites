import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { invalidateCatalogForOuting } from "@/lib/catalogForOutingCache";
import { useCatalogForOuting } from "./useCatalogForOuting";

const api = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: api.rpc } }));

beforeEach(() => invalidateCatalogForOuting());
afterEach(() => vi.resetAllMocks());

const deferred = () => {
  let resolve!: (v: unknown) => void;
  const promise = new Promise((r) => (resolve = r));
  return { promise, resolve };
};

it("al cambiar de actividad no devuelve la ficha de la anterior ni una respuesta tardía", async () => {
  const first = deferred();
  const second = deferred();
  api.rpc.mockImplementation((_fn: string, args: { p_slug: string }) => (args.p_slug === "a" ? first.promise : second.promise));
  const { result, rerender } = renderHook(({ slug }) => useCatalogForOuting("vias-ferratas", slug), { initialProps: { slug: "a" } });
  expect(result.current.state).toBe("loading");

  rerender({ slug: "b" });
  expect(result.current).toMatchObject({ state: "loading", override: null });
  await act(async () => first.resolve({ data: { key: "ferratas:a", name: "Ficha A" }, error: null }));
  expect(result.current).toMatchObject({ state: "loading", override: null });
  await act(async () => second.resolve({ data: { key: "ferratas:b", name: "Ficha B" }, error: null }));
  expect(result.current).toMatchObject({ state: "ready", override: { name: "Ficha B" } });

  // Vuelta a la primera: su ficha ya está leída y no se mezcla con la segunda.
  rerender({ slug: "a" });
  expect(result.current).toMatchObject({ state: "ready", override: { name: "Ficha A" } });
});

it("un error se comunica como error y no se guarda: el siguiente intento vuelve a consultar", async () => {
  api.rpc.mockResolvedValueOnce({ data: null, error: { message: "network" } });
  const { result, unmount } = renderHook(() => useCatalogForOuting("barranquismo", "rio-lentegi"));
  await waitFor(() => expect(result.current.state).toBe("error"));
  expect(result.current.override).toBeNull();
  unmount();

  api.rpc.mockResolvedValueOnce({ data: { key: "barranquismo:rio-lentegi", pricePerPersonEuros: 55 }, error: null });
  const again = renderHook(() => useCatalogForOuting("barranquismo", "rio-lentegi"));
  await waitFor(() => expect(again.result.current.state).toBe("ready"));
  expect(again.result.current.override?.pricePerPersonEuros).toBe(55);
  expect(api.rpc).toHaveBeenCalledTimes(2);
});

it("tras guardar en el panel se descarta la copia y se lee la ficha nueva", async () => {
  api.rpc.mockResolvedValueOnce({ data: { key: "ferratas:x", pricePerPersonEuros: 35 }, error: null });
  const { result } = renderHook(() => useCatalogForOuting("vias-ferratas", "x"));
  await waitFor(() => expect(result.current.override?.pricePerPersonEuros).toBe(35));

  api.rpc.mockResolvedValueOnce({ data: { key: "ferratas:x", pricePerPersonEuros: null }, error: null });
  act(() => invalidateCatalogForOuting());
  expect(result.current.state).toBe("loading");
  await waitFor(() => expect(result.current.state).toBe("ready"));
  expect(result.current.override).toEqual({ key: "ferratas:x", pricePerPersonEuros: null });
});

it("una actividad sin ficha en el panel queda lista y sin datos", async () => {
  api.rpc.mockResolvedValueOnce({ data: null, error: null });
  const { result } = renderHook(() => useCatalogForOuting("vias-ferratas", "sin-ficha"));
  await waitFor(() => expect(result.current.state).toBe("ready"));
  expect(result.current.override).toBeNull();
});
