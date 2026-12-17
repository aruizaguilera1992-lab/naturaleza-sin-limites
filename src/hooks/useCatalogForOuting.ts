import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { normalizeCatalogOverride, type CatalogOverride, type CatalogState } from "@/lib/catalogSync";
import { catalogCacheKey, onCatalogInvalidated, readCatalogCache, writeCatalogCache } from "@/lib/catalogForOutingCache";

interface Result {
  key: string;
  state: CatalogState;
  override: CatalogOverride | null;
}

const initial = (key: string): Result => {
  if (!key) return { key, state: "ready", override: null };
  const hit = readCatalogCache(key);
  return hit ? { key, state: "ready", override: hit.value } : { key, state: "loading", override: null };
};

/**
 * Lee la ficha del catálogo que corresponde a una actividad (`categoria|slug`).
 * La función del backend devuelve solo los campos comerciales permitidos.
 *
 * - `state` distingue carga, lectura correcta y error: quien muestra importes no debe
 *   recuperar la tarifa antigua mientras carga ni cuando falla.
 * - El resultado nunca pertenece a otra actividad: al cambiar de ruta se devuelve «cargando»
 *   hasta tener la ficha nueva.
 * - La copia en memoria caduca al minuto y se descarta al guardar en el panel; un error no se guarda.
 */
export function useCatalogForOuting(category?: string, slug?: string) {
  const key = catalogCacheKey(category, slug);
  const [result, setResult] = useState<Result>(() => initial(key));
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const refresh = () => setVersion((v) => v + 1);
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const off = onCatalogInvalidated(refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      off();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  useEffect(() => {
    if (!key || !category || !slug) {
      setResult({ key: "", state: "ready", override: null });
      return;
    }
    const hit = readCatalogCache(key);
    if (hit?.fresh) {
      setResult({ key, state: "ready", override: hit.value });
      return;
    }
    let alive = true;
    // Copia caducada de esta misma actividad: se sigue mostrando mientras se renueva.
    setResult(hit ? { key, state: "ready", override: hit.value } : { key, state: "loading", override: null });
    const load = async () => {
      try {
        const { data, error } = await supabase.rpc("get_catalog_for_outing", { p_category: category, p_slug: slug });
        if (error) throw error;
        const value = normalizeCatalogOverride(data);
        writeCatalogCache(key, value);
        if (alive) setResult({ key, state: "ready", override: value });
      } catch {
        if (alive) setResult({ key, state: "error", override: null });
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [key, category, slug, version]);

  // Primer render tras cambiar de actividad: el estado guardado aún es de la anterior.
  const current: Result = result.key === key ? result : initial(key);
  return {
    override: current.override,
    state: current.state,
    loading: current.state === "loading",
    error: current.state === "error",
  };
}
