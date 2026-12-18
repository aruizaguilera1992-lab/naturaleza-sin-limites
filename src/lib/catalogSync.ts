import { buildLocalSeoSections, type ActivityProfile } from "@/data/activityProfiles";
import type { ActivityEvent } from "@/hooks/useActivityEvents";

/**
 * Datos comerciales y editoriales que el panel guarda en el catálogo (`catalog_entries`).
 * Los devuelve la función `get_catalog_for_outing(categoría, slug)`, que solo expone
 * estos campos: las fotos del catálogo siguen en el almacén privado.
 */
export interface CatalogOverride {
  key?: string;
  name?: string;
  zone?: string;
  province?: string;
  levelLabel?: string;
  level?: number;
  grade?: string;
  duration?: string;
  pricePerPersonEuros?: number | null;
  summary?: string;
  description?: string;
  includes?: string[];
  requirements?: string[];
  minAge?: number;
  fitness?: string;
  experience?: boolean;
  /** Enlace de vídeo (YouTube o Vimeo) escrito en el catálogo del panel. */
  videoUrl?: string;
  /** Qué llevar, escrito en el catálogo o en la salida. */
  bring?: string[];
  /** Lo más destacado escrito en el catálogo o en la salida. */
  highlights?: string[];
  /** Ruta de la foto propia en el bucket catalog-photos (solo la sirve la función outing-photo). */
  imagePath?: string;
}

/** Vista de la ficha técnica: un solo origen para todos los bloques visibles. */
/** Estado de la lectura de la ficha del catálogo en la web pública. */
export type CatalogState = "loading" | "ready" | "error";
/**
 * De dónde sale el importe mostrado: `outing` precio real de la salida programada,
 * `catalog` tarifa del panel, `profile` tarifa original, `consult` sin precio válido
 * (nunca se cobra) y `pending` mientras se comprueba el catálogo (no se enseña la tarifa antigua).
 */
export type PriceSource = "outing" | "catalog" | "profile" | "consult" | "pending";

export interface OutingSheet {
  title: string;
  zone: string;
  province: string;
  priceSource: PriceSource;
  /** Edad mínima en años cuando se conoce como número. */
  minAgeYears: number | null;
  /** true cuando la descripción la escribió el admin en el catálogo. */
  descriptionFromCatalog: boolean;
  /** Secciones «Sobre la zona y la actividad», redactadas con los datos vigentes. */
  localSections: { heading: string; paragraphs: string[] }[];
  summary: string;
  description: string;
  meetingPoint: string;
  price: number | null;
  duration: string;
  effectiveDuration: string;
  levelLabel: string;
  /** 1 iniciación · 2 intermedio · 3 avanzado. */
  level: number;
  grade: string;
  minAge: string;
  fitness: string;
  experience: string;
  includes: string[];
  requirements: string[];
  bring: string[];
  technicalElements: string[];
  itinerary: string[];
  insurancePermits: string[];
  highlights: string[];
  season: string;
  group: string;
  guideRatio: string;
  approachReturn: string;
  weatherPolicy: string;
  cancellationPolicy: string;
  /** Vídeo de la actividad (enlace validado de YouTube o Vimeo), si el catálogo lo define. */
  videoUrl: string;
  /** Foto propia subida desde el panel (ruta en el almacén privado), si la salida la define. */
  imagePath: string;
  /** Preguntas frecuentes de la actividad, para la última diapositiva de la ficha. */
  faqs: { question: string; answer: string }[];
  /** true cuando el catálogo del panel aporta alguno de los datos mostrados. */
  fromCatalog: boolean;
}

const LEVEL_WORDS: [RegExp, number][] = [
  [/inicia|f[aá]cil|intro/i, 1],
  [/intermed|med io|medio/i, 2],
  [/avanz|experto|integral/i, 3],
];

/** Nivel 1-3 a partir de una etiqueta escrita a mano («Intermedio», «K3»…). */
export function levelFromLabel(label?: string | null): number | null {
  if (!label) return null;
  for (const [re, n] of LEVEL_WORDS) if (re.test(label)) return n;
  const k = label.match(/K\s*([1-6])/i);
  if (k) {
    const v = Number(k[1]);
    return v <= 2 ? 1 : v <= 4 ? 2 : 3;
  }
  return null;
}

const text = (...v: (string | null | undefined)[]) => v.find((s) => Boolean(s && s.trim()))?.trim() ?? "";
const list = (...v: (string[] | null | undefined)[]) => v.find((s) => Array.isArray(s) && s.length > 0) ?? [];
const strings = (v: unknown): string[] | undefined =>
  Array.isArray(v) ? v.filter((i): i is string => typeof i === "string").map((i) => i.trim()).filter(Boolean) : undefined;
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/**
 * Valida lo que devuelve `get_catalog_for_outing`: solo los campos permitidos y con su tipo.
 * Un precio vaciado a propósito llega como `null` y se conserva (significa «a consultar»);
 * un precio ausente no aparece en el resultado (la web usa la tarifa original).
 */
export function normalizeCatalogOverride(raw: unknown): CatalogOverride | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (!str(r.key)) return null;
  const out: CatalogOverride = {
    key: str(r.key), name: str(r.name), zone: str(r.zone), province: str(r.province), levelLabel: str(r.levelLabel),
    level: num(r.level), grade: str(r.grade), duration: str(r.duration), summary: str(r.summary),
    description: str(r.description), includes: strings(r.includes), requirements: strings(r.requirements),
    bring: strings(r.bring), highlights: strings(r.highlights), minAge: num(r.minAge), fitness: str(r.fitness),
    experience: typeof r.experience === "boolean" ? r.experience : undefined, videoUrl: str(r.videoUrl),
    imagePath: str(r.imagePath),
  };
  if ("pricePerPersonEuros" in r) out.pricePerPersonEuros = num(r.pricePerPersonEuros) ?? null;
  for (const k of Object.keys(out) as (keyof CatalogOverride)[]) if (out[k] === undefined) delete out[k];
  return out;
}

/**
 * Los textos de duración que la ficha original redactó a partir de su propio dato
 * (la pastilla de destacados, la descripción y las preguntas frecuentes) pasan a
 * llevar la duración escrita en el catálogo del panel.
 */
const DURATION_PATTERNS: [RegExp, (d: string) => string][] = [
  [/(Duración total(?: estimada)?):\s*[^.]+/i, (d) => `$1: ${d}`],
  [/(duración total estimada de )[^.]+/i, (d) => `$1${d}`],
];

function withDuration(value: string, duration: string) {
  if (!value || !duration) return value;
  return DURATION_PATTERNS.reduce(
    (out, [re, build]) => out.replace(re, build(duration)),
    value,
  );
}

/** Sustituye un dato antiguo de la ficha original por el vigente dentro de un texto derivado. */
const swap = (value: string, from: string | undefined, to: string) =>
  from && to && from !== to && value.includes(from) ? value.split(from).join(to) : value;

/** Elemento técnico con recuento cero («0 puente(s)»): no describe nada del recorrido. */
const ZERO_COUNT = /^0(?![\d.,])\s*\S/;
/** Línea que solo repite la edad mínima («Desde 10 años», «Edad mínima: 8 años», «Desde 8»). */
const AGE_ONLY =
  /^(?:edad(?:\s+m[ií]nima)?\s*:?\s*)?(?:desde|a partir de|m[ií]nimo|mayores de|\+)?\s*(?:los\s+)?\d{1,2}\s*(?:años?)?(?:\s+de edad)?(?:\s+en adelante)?\s*\.?$/i;
const isAgeOnly = (v: string) => /[a-záéíóúñ+]/i.test(v) && AGE_ONLY.test(v.trim());
const unique = (items: string[]) => [...new Set(items.map((i) => i.trim()).filter(Boolean))];
const validPrice = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

interface OutingSource {
  title?: string | null;
  zone?: string | null;
  meeting_point_public?: string | null;
  price_cents?: number | null;
}

/**
 * Modelo público único de una actividad: la ficha del catálogo del panel manda sobre la ficha
 * original campo a campo, y todo lo derivado (destacados, requisitos, preguntas frecuentes,
 * secciones descriptivas) se calcula a partir del resultado, nunca de la ficha antigua.
 * No modifica los datos guardados por el admin: solo decide qué se muestra.
 */
function buildSheet(
  profile: ActivityProfile | undefined,
  override: CatalogOverride | null | undefined,
  { outing, state = "ready" }: { outing?: OutingSource; state?: CatalogState },
): OutingSheet {
  const o = override ?? {};
  const p = profile;
  /** Duración escrita en el catálogo del panel: manda sobre la redacción de la ficha original. */
  const catalogDuration = text(o.duration);
  const levelLabel = text(o.levelLabel, p?.experienceLevel);
  const level =
    typeof o.level === "number" && o.level >= 1 && o.level <= 3
      ? Math.round(o.level)
      : levelFromLabel(levelLabel) ?? levelFromLabel(p?.technicalLevel) ?? 1;
  const grade = text(o.grade, p?.technicalLevel);
  const zone = text(o.zone, p?.zone, outing?.zone);
  const province = text(o.province, p?.province);

  let price: number | null;
  let priceSource: PriceSource;
  if (outing) {
    // Salida programada: su precio real. Sin precio propio, el cobro usa la tarifa original
    // del producto, así que es la única que puede mostrarse junto a esa fecha.
    const cents = outing.price_cents;
    const own = typeof cents === "number" && cents > 0 ? cents / 100 : null;
    price = own ?? (validPrice(p?.priceValue) ? p.priceValue : null);
    priceSource = price ? "outing" : "consult";
  } else if (state === "loading") {
    price = null;
    priceSource = "pending";
  } else if (state === "error") {
    price = null;
    priceSource = "consult";
  } else if (override && "pricePerPersonEuros" in override) {
    price = validPrice(o.pricePerPersonEuros) ? o.pricePerPersonEuros : null;
    priceSource = price ? "catalog" : "consult";
  } else {
    price = validPrice(p?.priceValue) ? p.priceValue : null;
    priceSource = price ? "profile" : "consult";
  }

  const adminAge = typeof o.minAge === "number" && o.minAge > 0 ? Math.round(o.minAge) : null;
  const profileAge = Number(p?.minimumAge?.match(/\d{1,2}/)?.[0] ?? NaN);
  /** Textos que la ficha original redactó con sus propios datos: se ponen al día. */
  const derived = (value: string) =>
    swap(
      swap(withDuration(value, catalogDuration), p?.technicalLevel && `técnico ${p.technicalLevel}`, `técnico ${grade}`),
      p && `${p.categoryLabel} en ${p.zone}, ${p.province}`,
      p ? `${p.categoryLabel} en ${zone}, ${province}` : "",
    );
  /** Con edad guardada en el panel, las líneas que solo repiten una edad sobran. */
  const withoutAge = (items: string[]) => (adminAge ? items.filter((i) => !isAgeOnly(i)) : items);

  const adminHighlights = list(o.highlights);
  const highlights = unique(
    withoutAge(
      (adminHighlights.length ? adminHighlights.map((h) => withDuration(h, catalogDuration)) : list(p?.highlights).map(derived))
        .filter((h) => !ZERO_COUNT.test(h)),
    ),
  );
  const technicalElements = list(p?.technicalElements).filter((e) => !ZERO_COUNT.test(e));
  const experience =
    o.experience === true
      ? "Requiere experiencia previa"
      : o.experience === false
        ? "No requiere experiencia previa"
        : text(p?.experienceLevel, p?.previousExperience);
  const minAge = adminAge ? `+${adminAge}` : text(p?.minimumAge);
  const title = text(o.name, outing?.title, p?.name);
  const duration = text(o.duration, p?.totalDuration);
  const fitness = text(o.fitness, p?.physicalLevel);
  const includes = list(o.includes, p?.included);
  const bring = list(o.bring, p?.bring);

  const sheet: OutingSheet = {
    title,
    zone,
    province,
    summary: text(o.summary, p?.shortDescription),
    description: text(o.description) || derived(text(p?.commercialDescription)),
    descriptionFromCatalog: Boolean(text(o.description)),
    meetingPoint: outing ? text(outing.meeting_point_public, o.zone, outing.zone, p?.zone) : text(p?.meetingPoint),
    price,
    priceSource,
    duration,
    // La parte efectiva solo vale junto a la duración original con la que se redactó.
    effectiveDuration: catalogDuration ? "" : text(p?.effectiveDuration),
    levelLabel: levelLabel || grade,
    level,
    grade,
    minAge,
    minAgeYears: adminAge ?? (Number.isFinite(profileAge) ? profileAge : null),
    fitness,
    experience,
    includes,
    requirements: unique(withoutAge(list(o.requirements, p?.safetyRequirements))),
    bring,
    technicalElements,
    itinerary: list(p?.itinerary),
    insurancePermits: list(p?.insurancePermits),
    highlights,
    season: text(p?.season),
    group: text(p?.group),
    guideRatio: text(p?.guideRatio),
    approachReturn: text(p?.approachReturn),
    weatherPolicy: text(p?.weatherPolicy),
    cancellationPolicy: text(p?.cancellationPolicy),
    videoUrl: text(o.videoUrl),
    imagePath: text(o.imagePath),
    faqs: [],
    localSections: p
      ? buildLocalSeoSections({
          name: title,
          categoryLabel: p.categoryLabel,
          zone,
          province,
          totalDuration: duration,
          technicalLevel: grade,
          physicalLevel: fitness,
          idealClient: p.idealClient ?? "",
          previousExperience: typeof o.experience === "boolean" ? experience : text(p.previousExperience),
          minimumAge: adminAge ? `${adminAge} años` : text(p.minimumAge),
          technicalElements,
          approachReturn: text(p.approachReturn),
          season: text(p.season),
          included: includes,
          bring,
          group: text(p.group),
          guideRatio: text(p.guideRatio),
          meetingPoint: text(p.meetingPoint),
          weatherPolicy: text(p.weatherPolicy),
          cancellationPolicy: text(p.cancellationPolicy),
        })
      : [],
    fromCatalog: Boolean(o.key),
  };
  sheet.faqs = buildOutingFaqs(sheet, {
    place: outing ? text(o.zone, outing.meeting_point_public, outing.zone, p?.zone) : zone,
    province,
  });
  return sheet;
}

/**
 * Combina la salida programada con la ficha del catálogo.
 * Orden de prioridad: lo que el admin escribió en el catálogo > datos de la salida > ficha original.
 * El importe es siempre el de la salida (el que se cobra), nunca la tarifa orientativa del catálogo.
 */
export function mergeOutingSheet(
  event: Pick<ActivityEvent, "title" | "zone" | "meeting_point_public" | "price_cents">,
  profile: ActivityProfile | undefined,
  override: CatalogOverride | null | undefined,
): OutingSheet {
  return buildSheet(profile, override, { outing: event });
}

/**
 * Ficha pública de una actividad sin salida elegida (página de la actividad y solicitud de fecha).
 * El importe es la tarifa orientativa del catálogo; mientras se comprueba o si falla la lectura
 * no se recupera la tarifa antigua.
 */
export function mergeActivitySheet(
  profile: ActivityProfile | undefined,
  override: CatalogOverride | null | undefined,
  state: CatalogState,
): OutingSheet {
  return buildSheet(profile, state === "ready" ? override : null, { state });
}

/** Importe en euros sin decimales innecesarios («55 €», «37,50 €»). */
export const formatEuros = (value: number) =>
  `${Number.isInteger(value) ? value : value.toFixed(2).replace(".", ",")} €`;

/** Texto del importe según su origen; nunca muestra una cifra sin validar. */
export function priceText(sheet: Pick<OutingSheet, "price" | "priceSource">): string {
  if (sheet.priceSource === "pending") return "Comprobando tarifa…";
  return sheet.price ? formatEuros(sheet.price) : "Precio a consultar";
}

const PENDING_RE = /pendiente|consultar disponibilidad/i;
const known = (v?: string) => (v && v.trim() && !PENDING_RE.test(v) ? v.trim().replace(/[.\s]+$/, "") : "");
const joinList = (items: string[]) => items.map((i) => i.replace(/[.\s]+$/, "")).filter(Boolean).join(", ");

/**
 * Preguntas frecuentes redactadas con los datos concretos de esta ficha
 * (catálogo del panel > salida > ficha original). Si un dato no existe, se dice
 * que se confirma antes de la salida; nunca se inventa.
 */
export function buildOutingFaqs(
  s: OutingSheet,
  where: { place: string; province: string },
): { question: string; answer: string }[] {
  const name = s.title.replace(/[.\s]+$/, "");
  const place = [known(where.place), known(where.province)].filter(Boolean).join(", ");
  const meeting = known(s.meetingPoint);
  const approach = known(s.approachReturn);
  const duration = known(s.duration);
  const effective = known(s.effectiveDuration);
  const level = known(s.levelLabel);
  const grade = known(s.grade);
  const fitness = known(s.fitness);
  const minAge = known(s.minAge);
  const group = known(s.group);
  const ratio = known(s.guideRatio);
  const season = known(s.season);
  const includes = s.includes.filter((i) => known(i));
  const bring = s.bring.filter((i) => known(i));
  const reqs = s.requirements.filter((i) => known(i));
  const later = "se confirma antes de la salida";
  const faqs: { question: string; answer: string }[] = [
    {
      question: `¿Dónde se realiza ${name}?`,
      answer: [
        place ? `En ${place}.` : `El lugar exacto ${later}.`,
        meeting && meeting !== known(where.place) ? `Zona de encuentro: ${meeting}.` : "",
        approach ? `Aproximación y retorno: ${approach}.` : "",
        "El punto exacto se envía al confirmar la plaza.",
      ].filter(Boolean).join(" "),
    },
    {
      question: `¿Cuánto dura ${name}?`,
      answer: [
        duration ? `Duración total: ${duration}.` : `La duración ${later}.`,
        effective && effective !== duration ? `Actividad efectiva: ${effective}.` : "",
        "El tiempo real depende del ritmo del grupo y de las condiciones del día.",
      ].filter(Boolean).join(" "),
    },
    {
      question: "¿Qué nivel tiene?",
      answer: [
        level && level !== grade ? `Nivel: ${level}.` : "",
        grade ? `Grado técnico: ${grade}.` : "",
        fitness ? `Condición física: ${fitness}.` : "",
      ].filter(Boolean).join(" ") || `El nivel ${later}.`,
    },
    {
      question: "¿Necesito experiencia previa?",
      answer: `${known(s.experience) || "Se valora con cada participante"}. Antes de cerrar la plaza revisamos la experiencia y la condición física de cada persona.`,
    },
    {
      question: "¿Qué edad mínima se exige?",
      answer: minAge
        ? `Edad mínima: ${minAge.replace(/^\+/, "")}${/año/.test(minAge) ? "" : " años"}. En menores se requiere la autorización de la persona responsable.`
        : `La edad mínima ${later}.`,
    },
    {
      question: "¿Cuánto cuesta y cómo se paga?",
      answer: `${s.price ? `${s.priceSource === "catalog" || s.priceSource === "profile" ? "Tarifa orientativa: " : ""}${formatEuros(s.price)} por persona` : "El precio se confirma al cerrar la salida"}. La plaza se confirma con una señal del 30 %; el resto se abona antes de la actividad por Bizum, en efectivo o por el enlace de pago.`,
    },
    {
      question: "¿Cuántas personas forman el grupo?",
      answer: [group ? `Grupo: ${group}.` : `El tamaño del grupo ${later}.`, ratio && /\d/.test(ratio) ? `Ratio: ${ratio}.` : ""]
        .filter(Boolean).join(" "),
    },
    {
      question: "¿En qué época se puede hacer?",
      answer: season ? `Temporada: ${season}. La fecha se confirma según las condiciones y permisos vigentes.` : `La temporada ${later}.`,
    },
    {
      question: "¿Qué material está incluido?",
      answer: includes.length ? `Incluye: ${joinList(includes)}.` : `El material incluido ${later}.`,
    },
    {
      question: "¿Qué tengo que llevar?",
      answer: bring.length ? `Lleva: ${joinList(bring)}.` : "Te enviamos la lista de material personal al confirmar la reserva.",
    },
  ];
  if (reqs.length) {
    faqs.push({ question: "¿Qué requisitos hay para participar?", answer: `${joinList(reqs)}.` });
  }
  faqs.push({
    question: "¿Qué ocurre si cambia el tiempo?",
    answer: [known(s.weatherPolicy) || "Si la meteorología no es segura, proponemos una nueva fecha", known(s.cancellationPolicy)]
      .filter(Boolean).map((t) => `${t}.`).join(" "),
  });
  return faqs;
}
