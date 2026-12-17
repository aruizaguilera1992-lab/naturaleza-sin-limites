import type { CatalogOverride } from "@/lib/catalogSync";

/** Tiempo durante el que una ficha leída se reutiliza sin volver a consultarla. */
export const CATALOG_TTL_MS = 60_000;

interface Entry {
  value: CatalogOverride | null;
  at: number;
}

const cache = new Map<string, Entry>();
const listeners = new Set<() => void>();

export const catalogCacheKey = (category?: string, slug?: string) => (category && slug ? `${category}|${slug}` : "");

export function readCatalogCache(key: string, now = Date.now()): { value: CatalogOverride | null; fresh: boolean } | null {
  const hit = cache.get(key);
  return hit ? { value: hit.value, fresh: now - hit.at < CATALOG_TTL_MS } : null;
}

export function writeCatalogCache(key: string, value: CatalogOverride | null, now = Date.now()) {
  cache.set(key, { value, at: now });
}

/** Tras guardar o restaurar una ficha en el panel: ninguna pantalla sigue usando la copia anterior. */
export function invalidateCatalogForOuting() {
  cache.clear();
  listeners.forEach((l) => l());
}

export function onCatalogInvalidated(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
