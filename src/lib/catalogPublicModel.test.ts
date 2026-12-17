import { describe, expect, it } from "vitest";
import { getActivityProfile } from "@/data/activityProfiles";
import { bookingCta } from "./bookingCta";
import {
  mergeActivitySheet,
  mergeOutingSheet,
  normalizeCatalogOverride,
  priceText,
  type CatalogOverride,
} from "./catalogSync";

/** Datos ficticios de prueba: lo que devolvería la consulta pública tras guardar en el panel. */
const alfarnatura = getActivityProfile("vias-ferratas", "ferrata-alfarnatura")!;
const lentegi = getActivityProfile("barranquismo", "rio-lentegi")!;
const chorro = getActivityProfile("vias-ferratas", "ferrata-el-chorro")!;
const benaojan = getActivityProfile("vias-ferratas", "ferrata-benaojan")!;
const everything = (s: ReturnType<typeof mergeActivitySheet>) =>
  JSON.stringify([s.highlights, s.requirements, s.technicalElements, s.faqs, s.localSections, s.description, s.summary]);

describe("Alfarnatura: la edad guardada manda sobre los duplicados", () => {
  const override = normalizeCatalogOverride({
    key: "ferratas:ferrata-alfarnatura",
    grade: "K2",
    duration: "1–2 h",
    pricePerPersonEuros: 35,
    minAge: 8,
    experience: false,
    highlights: ["Desde 10 años", "Dos puentes colgantes", "Vistas a la Axarquía"],
    requirements: ["Desde 8", "No tener vértigo"],
    bring: ["Calzado de montaña", "Agua"],
  })!;
  const sheet = mergeActivitySheet(alfarnatura, override, "ready");

  it("muestra 8 años una sola vez y retira el destacado viejo de 10 y el requisito duplicado", () => {
    expect(sheet.minAgeYears).toBe(8);
    expect(sheet.minAge).toBe("+8");
    expect(sheet.highlights).toEqual(["Dos puentes colgantes", "Vistas a la Axarquía"]);
    expect(sheet.requirements).toEqual(["No tener vértigo"]);
    expect(everything(sheet)).not.toMatch(/10 años/);
    expect(sheet.faqs.find((f) => f.question.includes("edad"))?.answer).toContain("Edad mínima: 8 años.");
  });

  it("no altera lo que guardó el admin", () => {
    expect(override.highlights).toEqual(["Desde 10 años", "Dos puentes colgantes", "Vistas a la Axarquía"]);
    expect(override.requirements).toEqual(["Desde 8", "No tener vértigo"]);
  });

  it("mantiene K2, 35 €, 1–2 h y no recupera «0 puentes» de la ficha original", () => {
    expect(sheet.grade).toBe("K2");
    expect(sheet.duration).toBe("1–2 h");
    expect(sheet.price).toBe(35);
    expect(priceText(sheet)).toBe("35 €");
    expect(alfarnatura.technicalElements).toContain("0 puente(s)");
    expect(everything(sheet)).not.toMatch(/\b0 (puente|tirolina)/);
    expect(sheet.highlights).toContain("Dos puentes colgantes");
  });

  it("experiencia false y qué llevar llegan a la ficha y a las preguntas", () => {
    expect(sheet.experience).toBe("No requiere experiencia previa");
    expect(sheet.bring).toEqual(["Calzado de montaña", "Agua"]);
    expect(sheet.faqs.find((f) => f.question.includes("llevar"))?.answer).toBe("Lleva: Calzado de montaña, Agua.");
  });
});

describe("Lentegí Clásico: tarifa y datos del panel frente a la base", () => {
  const override: CatalogOverride = {
    key: "barranquismo:rio-lentegi",
    name: "Lentegí Clásico",
    pricePerPersonEuros: 55,
    duration: "4–4,5 h",
    grade: "V3-A3-III",
  };
  const sheet = mergeActivitySheet(lentegi, override, "ready");

  it("55 € frente a los 45 € de la base, en la ficha y en todo lo derivado", () => {
    expect(lentegi.priceValue).toBe(45);
    expect(sheet.price).toBe(55);
    expect(sheet.priceSource).toBe("catalog");
    expect(sheet.faqs.find((f) => f.question.includes("cuesta"))?.answer).toContain("55 € por persona");
    expect(everything(sheet)).not.toMatch(/45 ?€/);
  });

  it("4–4,5 h y V3-A3-III sin restos de 3-4 horas ni V2 A3 II", () => {
    expect(sheet.title).toBe("Lentegí Clásico");
    expect(sheet.duration).toBe("4–4,5 h");
    expect(sheet.grade).toBe("V3-A3-III");
    expect(sheet.highlights).toContain("Duración total estimada: 4–4,5 h");
    expect(sheet.highlights).toContain("Nivel técnico V3-A3-III");
    const all = everything(sheet);
    expect(all).not.toContain("3-4 horas");
    expect(all).not.toContain("V2 A3 II");
    expect(sheet.effectiveDuration).toBe("");
  });

  it("una salida con tarifa propia manda sobre el catálogo; sin ella, se muestra lo que se cobra", () => {
    const own = mergeOutingSheet({ title: "Lentegí", zone: "Lentegí", meeting_point_public: null, price_cents: 6000 }, lentegi, override);
    expect(own.price).toBe(60);
    expect(own.priceSource).toBe("outing");
    const base = mergeOutingSheet({ title: "Lentegí", zone: "Lentegí", meeting_point_public: null, price_cents: null }, lentegi, override);
    expect(base.price).toBe(45);
    expect(base.duration).toBe("4–4,5 h");
  });
});

describe("El Chorro y Benaoján", () => {
  it("El Chorro: 3–4 h sustituye a la jornada de 4-5 horas en todas las secciones", () => {
    const sheet = mergeActivitySheet(chorro, { key: "ferratas:ferrata-el-chorro", duration: "3–4 h" }, "ready");
    expect(sheet.duration).toBe("3–4 h");
    expect(everything(sheet)).not.toContain("4-5 horas");
    expect(sheet.price).toBe(55);
    expect(sheet.priceSource).toBe("profile");
    expect(sheet.technicalElements).toContain("2 puente(s)");
  });

  it("Benaoján sin ficha en el panel conserva sus datos originales, sin recuentos a cero", () => {
    const sheet = mergeActivitySheet(benaojan, null, "ready");
    expect(sheet.fromCatalog).toBe(false);
    expect(sheet.title).toBe("Vía Ferrata de Benaoján");
    expect(sheet.price).toBe(45);
    expect(sheet.duration).toBe("1-2 horas");
    expect(sheet.minAgeYears).toBe(12);
    expect(sheet.requirements).toContain("Edad mínima: 12 años");
    expect(everything(sheet)).not.toMatch(/\b0 (puente|tirolina)/);
  });
});

describe("importes: null explícito, campo ausente, carga y error", () => {
  it("precio null explícito = a consultar, distinto de precio ausente", () => {
    const explicit = normalizeCatalogOverride({ key: "ferratas:ferrata-benaojan", pricePerPersonEuros: null })!;
    expect("pricePerPersonEuros" in explicit).toBe(true);
    const consult = mergeActivitySheet(benaojan, explicit, "ready");
    expect(consult.price).toBeNull();
    expect(consult.priceSource).toBe("consult");
    expect(priceText(consult)).toBe("Precio a consultar");

    const absent = normalizeCatalogOverride({ key: "ferratas:ferrata-benaojan", duration: "2 h" })!;
    expect("pricePerPersonEuros" in absent).toBe(false);
    expect(mergeActivitySheet(benaojan, absent, "ready").price).toBe(45);
  });

  it("un precio no válido (0 o negativo) nunca se muestra ni recupera el antiguo", () => {
    for (const bad of [0, -5]) {
      const s = mergeActivitySheet(benaojan, { key: "ferratas:ferrata-benaojan", pricePerPersonEuros: bad }, "ready");
      expect(s.price).toBeNull();
      expect(s.priceSource).toBe("consult");
    }
  });

  it("mientras carga no se enseña la tarifa antigua", () => {
    const s = mergeActivitySheet(lentegi, null, "loading");
    expect(s.price).toBeNull();
    expect(s.priceSource).toBe("pending");
    expect(priceText(s)).toBe("Comprobando tarifa…");
  });

  it("con error de red queda a consultar, sin volver a la tarifa antigua", () => {
    const s = mergeActivitySheet(lentegi, null, "error");
    expect(s.price).toBeNull();
    expect(priceText(s)).toBe("Precio a consultar");
  });

  it("la respuesta pública se filtra: solo campos permitidos y con su tipo", () => {
    const o = normalizeCatalogOverride({
      key: "ferratas:x", name: "  Vía  ", experience: "false", minAge: "8", includes: ["Casco", 3, " "],
      rules: "interno", steps: "interno", notes: "privado", photos: ["a.jpg", "b.jpg"],
    })!;
    expect(o).toEqual({ key: "ferratas:x", name: "Vía", includes: ["Casco"] });
    expect(normalizeCatalogOverride(null)).toBeNull();
    expect(normalizeCatalogOverride({ name: "sin clave" })).toBeNull();
  });
});

describe("botón de la ficha, igual en móvil y escritorio", () => {
  it("«Reservar plaza» con plazas y «Solicitar fecha» sin fechas", () => {
    expect(bookingCta({ bookable: true, openDates: 2, loading: false }).label).toBe("Reservar plaza");
    expect(bookingCta({ bookable: true, openDates: 0, loading: false }).label).toBe("Solicitar fecha");
    expect(bookingCta({ bookable: true, openDates: 0, loading: true }).kind).toBe("checking");
  });

  it("un producto inactivo no se vuelve reservable aunque el panel le ponga precio", () => {
    expect(bookingCta({ bookable: false, openDates: 0, loading: false })).toEqual({ kind: "consult", label: "Consultar" });
  });
});
