import { barrancos, barrancosImagenLocal, type Barranco } from "@/data/barrancos";
import { canyonCatalog, COMMERCIAL_LEVEL_LABEL } from "@/data/canyonCatalog";
import { crags, cragsImagenLocal, type Crag } from "@/data/crags";
import { ferratas, ferratasImagenLocal, type Ferrata } from "@/data/ferratas";
import { espeleologiaPublicada, type ActividadEspeleologia } from "@/data/espeleologia";
import { getActivityMedia } from "@/data/activityMedia";

export const PENDING = "[PENDIENTE DE CONFIRMAR]";

/** Material personal que debe traer cada cliente, según la lista oficial por actividad. */
export const BRING_BY_CATEGORY: Record<PublicActivityCategory, string[]> = {
  espeleologia: [
    "Ropa deportiva vieja que pueda ensuciarse",
    "Pantalón largo cómodo",
    "Camiseta transpirable",
    "Calzado deportivo de montaña o botas con buena suela y agarre",
    "Calcetines",
    "Agua",
    "Algo de comida para después de la actividad",
    "Ropa y calzado de recambio",
  ],
  barranquismo: [
    "Bañador puesto desde casa",
    "Calzado deportivo cerrado que pueda mojarse",
    "Toalla",
    "Ropa interior y ropa seca de recambio",
    "Calzado seco para después de la actividad",
    "Agua",
    "Algo de comida o snack",
    "Goma para el pelo, si es necesario",
  ],
  "vias-ferratas": [
    "Ropa deportiva cómoda",
    "Pantalón corto o largo según climatología",
    "Calzado de montaña con buena suela y agarre",
    "Agua suficiente",
    "Algo de comida o snack energético",
    "Protección solar",
    "Mochila pequeña",
    "Guantes de ferrata (opcionales, si dispone de ellos)",
  ],
  escalada: [
    "Ropa deportiva cómoda y flexible",
    "Calzado deportivo para la aproximación",
    "Pies de gato, si dispone de ellos",
    "Agua",
    "Algo de comida",
    "Protección solar",
    "Mochila pequeña",
  ],
};

export type PublicActivityCategory = "barranquismo" | "escalada" | "vias-ferratas" | "espeleologia";

export interface ActivityProfile {
  id: string;
  slug: string;
  category: PublicActivityCategory;
  categoryLabel: string;
  name: string;
  type: string;
  province: string;
  zone: string;
  image: string;
  imageAlt: string;
  price: string;
  priceValue?: number;
  totalDuration: string;
  effectiveDuration: string;
  technicalLevel: string;
  /** Nivel de experiencia comercial, separado del grado técnico. */
  experienceLevel?: string;
  /** Sin fotografía con procedencia y licencia verificadas: mostrar panel sin foto. */
  photoPending?: boolean;
  physicalLevel: string;
  minimumAge: string;
  season: string;
  group: string;
  guideRatio: string;
  approachReturn: string;
  technicalElements: string[];
  previousExperience: string;
  included: string[];
  bring: string[];
  meetingPoint: string;
  insurancePermits: string[];
  weatherPolicy: string;
  cancellationPolicy: string;
  idealClient: string;
  differentiator: string;
  shortDescription: string;
  commercialDescription: string;
  highlights: string[];
  safetyRequirements: string[];
  itinerary: string[];
  faqs: { question: string; answer: string }[];
  localSeoSections: { heading: string; paragraphs: string[] }[];
  sourceUrl?: string;
  sourceLabel: string;
}

const parsePrice = (price: string) => {
  const match = price.match(/\d+/);
  return match ? Number(match[0]) : undefined;
};

const cap = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
const uniqueSix = (values: string[]) => [...new Set(values.filter(Boolean))].slice(0, 6);

/** Datos que redactan las secciones «Sobre la zona y la actividad». */
export type LocalSeoInput = Pick<
  ActivityProfile,
  | "name" | "categoryLabel" | "zone" | "province" | "totalDuration" | "technicalLevel" | "physicalLevel"
  | "idealClient" | "previousExperience" | "minimumAge" | "technicalElements" | "approachReturn" | "season"
  | "included" | "bring" | "group" | "guideRatio" | "meetingPoint" | "weatherPolicy" | "cancellationPolicy"
>;

const experienceSentence = (previousExperience: string) =>
  previousExperience.startsWith("No")
    ? "No exige experiencia previa según la información disponible, aunque el recorrido siempre se adapta al nivel real del grupo."
    : `La experiencia previa indicada es: ${previousExperience}.`;

/**
 * Secciones descriptivas de la ficha. Se redactan siempre con esta misma plantilla, tanto para
 * la ficha original como para la ficha combinada con el catálogo del panel, de modo que las
 * cifras (duración, grado, edad, material) no puedan quedar desfasadas respecto al resto.
 */
export function buildLocalSeoSections(profile: LocalSeoInput): ActivityProfile["localSeoSections"] {
  const experienceText = experienceSentence(profile.previousExperience);
  return [
    {
      heading: `${profile.categoryLabel} en ${profile.zone}: qué esperar`,
      paragraphs: [
        `${profile.name} se encuentra en ${profile.zone}, dentro de ${profile.province}, y forma parte de la oferta de turismo activo disponible en Andalucía. La ficha actual sitúa la duración total en ${profile.totalDuration}, con un nivel técnico ${profile.technicalLevel} y una exigencia física ${profile.physicalLevel.toLowerCase()}. Estos datos ayudan a comparar opciones, pero no sustituyen la valoración previa del guía ni la comprobación de las condiciones del día. En actividades de montaña, el agua, la temperatura, el viento, el estado del equipamiento y las restricciones de acceso pueden alterar el programa previsto.`,
        `El perfil recomendado es ${profile.idealClient.toLowerCase()} ${experienceText} Antes de reservar conviene comunicar la edad, experiencia, condición física y cualquier circunstancia médica relevante. El objetivo es elegir una actividad coherente con el grupo, no forzar un recorrido por haberlo seleccionado previamente. La edad mínima publicada es ${profile.minimumAge}, sujeta a comprobación individual cuando participen menores.`,
      ],
    },
    {
      heading: `Características del recorrido y preparación`,
      paragraphs: [
        `${profile.technicalElements.length ? `Entre los elementos técnicos identificados figuran ${profile.technicalElements.join(", ")}. ` : ""}La aproximación y el retorno se resumen así: ${profile.approachReturn}. La temporada indicada es ${profile.season}. Estos valores describen el recorrido de forma orientativa y deben contrastarse cerca de la fecha elegida. Si una autorización, regulación temporal o condición ambiental afecta al itinerario, la salida solo se confirmará cuando pueda realizarse conforme a la normativa aplicable.`,
        `El material incluido actualmente indicado es: ${profile.included.join(", ") || PENDING}. Por su parte, el material personal que debe aportar el cliente es: ${profile.bring.join(", ")}. No se deben comprar elementos técnicos específicos antes de recibir las instrucciones definitivas. La talla del equipo, el calzado y la ropa adecuada influyen directamente en la comodidad y en la progresión del grupo durante la actividad.`,
      ],
    },
    {
      heading: `Cómo reservar ${profile.name}`,
      paragraphs: [
        `Para solicitar plaza en un grupo abierto, indica la actividad, una fecha preferente, el número de participantes y la experiencia previa. El grupo publicado es ${profile.group} y el ratio guía-participantes está ${profile.guideRatio}. La solicitud no equivale a una confirmación automática: primero se revisan disponibilidad, perfil de participantes, meteorología, accesos y condiciones operativas. El punto de encuentro definitivo figura como ${profile.meetingPoint}.`,
        `También es posible consultar una salida privada para familia, amistades, clubes o equipos. Esta modalidad permite valorar el ritmo y los objetivos del grupo, pero sus condiciones comerciales deben confirmarse expresamente. La política meteorológica indicada es: ${profile.weatherPolicy} La política de cancelación es: ${profile.cancellationPolicy} Para decidir con rigor, utiliza los botones de reserva y solicita por escrito el precio final, servicios incluidos y condiciones aplicables a tu fecha.`,
      ],
    },
  ];
}

function buildEditorial(
  profile: Omit<
    ActivityProfile,
    "commercialDescription" | "highlights" | "safetyRequirements" | "itinerary" | "faqs" | "localSeoSections"
  >,
): ActivityProfile {
  const experienceText = experienceSentence(profile.previousExperience);

  const commercialDescription = `${profile.name} propone una jornada de ${profile.categoryLabel.toLowerCase()} en ${profile.zone}, ${profile.province}, con una duración total estimada de ${profile.totalDuration}. El recorrido está catalogado con nivel técnico ${profile.technicalLevel} y demanda una condición física ${profile.physicalLevel.toLowerCase()}. ${experienceText} La propuesta se dirige especialmente a ${profile.idealClient.toLowerCase()} El itinerario, el horario y cualquier restricción se revisan antes de confirmar la salida, porque las condiciones del terreno y la normativa pueden cambiar. Consulta la disponibilidad para recibir una valoración adecuada del grupo, conocer el punto de encuentro definitivo y confirmar los servicios incluidos. No se garantiza la realización hasta comprobar condiciones, permisos y requisitos.`;

  const highlights = uniqueSix([
    `${profile.categoryLabel} en ${profile.zone}, ${profile.province}`,
    `Nivel técnico ${profile.technicalLevel}`,
    `Duración total estimada: ${profile.totalDuration}`,
    `Temporada indicada: ${profile.season}`,
    ...profile.technicalElements,
    profile.differentiator,
  ]);
  while (highlights.length < 6) highlights.push(PENDING);

  const safetyRequirements = [
    `Edad mínima: ${profile.minimumAge}`,
    `Nivel físico: ${profile.physicalLevel}`,
    `Experiencia previa: ${profile.previousExperience}`,
    `Ratio guía-participantes: ${profile.guideRatio}`,
    ...profile.insurancePermits,
    `La salida queda condicionada a la meteorología, el estado del recorrido y las restricciones vigentes.`,
  ];

  const itinerary = [
    `Confirmación de disponibilidad, nivel del grupo y requisitos de participación.`,
    `Envío del punto de encuentro y horario definitivos: ${profile.meetingPoint}`,
    `Recepción del grupo, comprobación del material y briefing técnico.`,
    `Aproximación al inicio del recorrido: ${profile.approachReturn}`,
    `Desarrollo de la actividad con progresión adaptada al grupo.`,
    `Finalización del recorrido, retorno y recogida del material.`,
    `Cierre de la actividad y puesta en común.`,
  ];

  /** Campo sin dato verificado: formulación honesta en vez del placeholder interno. */
  const orPending = (value: string | undefined, fallback: string) => {
    const v = value?.trim();
    return v && !v.includes(PENDING) ? v : fallback;
  };

  const priceText =
    profile.priceValue && profile.priceValue > 0 ? `${profile.price} por persona` : "se confirma al cerrar la salida";
  const includedText = profile.included.filter((item) => !item.includes(PENDING));
  const bringText = profile.bring.filter((item) => !item.includes(PENDING));

  const faqs = [
    {
      question: `¿Dónde se realiza ${profile.name}?`,
      answer: `La actividad se desarrolla en ${profile.zone}, ${profile.province}. Punto de encuentro: ${orPending(profile.meetingPoint, "se confirma al cerrar la salida")}. ${orPending(profile.approachReturn, "La aproximación y el retorno se concretan junto con el punto de encuentro.")}`,
    },
    {
      question: "¿Cuánto dura la actividad?",
      answer: `Duración total: ${orPending(profile.totalDuration, "se confirma al cerrar la salida")}. Parte efectiva del recorrido: ${orPending(profile.effectiveDuration, "se ajusta al ritmo del grupo y se confirma con la salida")}. Los tiempos pueden variar por el número de participantes y las condiciones del día.`,
    },
    {
      question: "¿Qué nivel tiene la actividad?",
      answer: `Nivel: ${orPending(profile.experienceLevel, orPending(profile.technicalLevel, "se valora con el grupo"))}. Grado técnico: ${orPending(profile.technicalLevel, "se confirma al cerrar la salida")}. Condición física: ${orPending(profile.physicalLevel, "se valora con el grupo")}.`,
    },
    {
      question: "¿Necesito experiencia previa?",
      answer: `La ficha lo resume así: ${orPending(profile.previousExperience, "se valora antes de confirmar")}. Antes de cerrar la plaza revisamos la experiencia y la condición física de cada participante.`,
    },
    {
      question: "¿Qué edad mínima se exige?",
      answer: `La edad mínima que figura en la ficha es ${orPending(profile.minimumAge, "se confirma al cerrar la salida")}. En menores también cuentan la autonomía, la talla del equipo y la autorización de la persona responsable.`,
    },
    {
      question: "¿Cuánto cuesta y cómo se paga?",
      answer: `Precio: ${priceText}. En una salida programada del calendario, la plaza se confirma con una señal del 30 % del total; el resto se abona antes de la actividad por Bizum, en efectivo o por el enlace de pago. Si pides una fecha a medida, primero confirmamos disponibilidad y después te llega el enlace de pago.`,
    },
    {
      question: "¿Cuántas personas forman el grupo?",
      answer: `Grupo: ${orPending(profile.group, "se confirma al cerrar la salida")}. ${orPending(profile.guideRatio, "El ratio de guía se confirma al cerrar la salida")}. Se trabaja con grupos reducidos para poder adaptar el ritmo al nivel real del grupo.`,
    },
    {
      question: "¿En qué época se puede hacer?",
      answer: `Temporada indicada: ${orPending(profile.season, "se confirma al cerrar la salida")}. El recorrido concreto se confirma cerca de la fecha según agua, temperatura y permisos vigentes.`,
    },
    {
      question: "¿Cómo se reserva?",
      answer: "Si eliges una salida programada del calendario, comprobamos y bloqueamos tu plaza, pagas la señal del 30 % y la reserva queda confirmada con el pago. Si prefieres otra fecha o una salida privada, envías una solicitud sin pago; validamos la disponibilidad y, si es posible, te enviamos un enlace de pago. Siempre sujeto a la meteorología y a las condiciones publicadas.",
    },
    {
      question: "¿Qué material está incluido?",
      answer: includedText.length
        ? `Está incluido: ${includedText.join(", ")}.`
        : "El material incluido se confirma al cerrar la salida.",
    },
    {
      question: "¿Qué tengo que llevar?",
      answer: bringText.length
        ? `Hay que llevar: ${bringText.join(", ")}.`
        : "Te enviamos la lista de material personal al confirmar la reserva.",
    },
    {
      question: "¿Qué ocurre si cambia el tiempo?",
      answer: `${orPending(profile.weatherPolicy, FALLBACK_WEATHER_POLICY)} ${orPending(profile.cancellationPolicy, "Las condiciones de cancelación se facilitan por escrito antes de confirmar la reserva.")}`,
    },
    {
      question: "¿Puedo reservar una salida privada?",
      answer: `Sí. Para familia, amistades, clubes o equipos preparamos una salida a medida. Grupo de referencia en la ficha: ${orPending(profile.group, "se confirma al cerrar la salida")}; precio, ratio y fecha se confirman por escrito antes de cualquier pago.`,
    },
  ];

  const localSeoSections = buildLocalSeoSections(profile);

  return sanitizeProfile({
    ...profile,
    commercialDescription,
    highlights,
    safetyRequirements,
    itinerary,
    faqs,
    localSeoSections,
  });
}

/**
 * Ningún placeholder interno debe llegar al cliente. Cada campo sin dato
 * verificado se sustituye por una formulación comercial honesta, y los
 * elementos de lista que solo contenían el placeholder se eliminan.
 */
const CONSULT = "se confirma al reservar";
const NO_PRICE = "Consultar precio";
const FALLBACK_WEATHER_POLICY = "Si la meteorología o las condiciones del recorrido no son seguras, proponemos nueva fecha, otra actividad o la devolución del importe.";

const clean = (value: string) =>
  value
    .split(PENDING)
    .join(CONSULT)
    .replace(/\s{2,}/g, " ")
    .replace(/:\s*(?=[.;,])/g, "")
    .trim();

const cleanList = (values: string[], fallback?: string) => {
  const cleaned = values.map(clean).filter((item) => item.length > 0 && item.toLowerCase() !== CONSULT);
  if (cleaned.length === 0 && fallback) return [fallback];
  return cleaned;
};

/** True cuando la actividad tiene datos comerciales suficientes para venderse. */
export const isSellable = (profile: ActivityProfile) => Boolean(profile.priceValue && profile.priceValue > 0);

function sanitizeProfile(profile: ActivityProfile): ActivityProfile {
  const hasPrice = Boolean(profile.priceValue && profile.priceValue > 0);
  return {
    ...profile,
    price: hasPrice ? clean(profile.price) : NO_PRICE,
    priceValue: hasPrice ? profile.priceValue : undefined,
    totalDuration: clean(profile.totalDuration) || "Consultar duración",
    effectiveDuration: clean(profile.effectiveDuration) || CONSULT,
    guideRatio: profile.guideRatio.includes(PENDING)
      ? "Grupos reducidos de máximo 6 personas"
      : clean(profile.guideRatio),
    group: clean(profile.group),
    approachReturn: clean(profile.approachReturn),
    meetingPoint: profile.meetingPoint.includes(PENDING)
      ? "Se confirma al reservar, en un punto accesible en coche cerca del inicio de la actividad"
      : clean(profile.meetingPoint),
    weatherPolicy: profile.weatherPolicy.includes(PENDING)
      ? FALLBACK_WEATHER_POLICY
      : clean(profile.weatherPolicy),
    cancellationPolicy: profile.cancellationPolicy.includes(PENDING)
      ? "Las condiciones de cancelación se facilitan por escrito antes de confirmar la reserva."
      : clean(profile.cancellationPolicy),
    technicalLevel: clean(profile.technicalLevel),
    physicalLevel: clean(profile.physicalLevel),
    minimumAge: clean(profile.minimumAge),
    season: clean(profile.season),
    previousExperience: clean(profile.previousExperience),
    technicalElements: cleanList(profile.technicalElements),
    included: cleanList(
      profile.included,
      "Material técnico homologado y guía titulado; el detalle se confirma al reservar",
    ),
    bring: cleanList(profile.bring, "Te enviamos la lista de material personal al confirmar la reserva"),
    insurancePermits: cleanList(
      profile.insurancePermits,
      "Seguro de accidentes y responsabilidad civil para la actividad",
    ),
    highlights: cleanList(profile.highlights),
    safetyRequirements: cleanList(profile.safetyRequirements),
    itinerary: cleanList(profile.itinerary),
    commercialDescription: clean(profile.commercialDescription),
    shortDescription: clean(profile.shortDescription),
    differentiator: clean(profile.differentiator),
    sourceLabel: clean(profile.sourceLabel),
    faqs: profile.faqs.map((faq) => ({ question: clean(faq.question), answer: clean(faq.answer) })),
    localSeoSections: profile.localSeoSections.map((section) => ({
      heading: clean(section.heading),
      paragraphs: section.paragraphs.map(clean),
    })),
  };
}

function fromBarranco(item: Barranco): ActivityProfile {
  const catalogItem = canyonCatalog.find((c) => c.productoExistenteId === item.id);
  const experience = catalogItem ? COMMERCIAL_LEVEL_LABEL[catalogItem.nivelComercial] : undefined;
  const included = item.incluye.length ? item.incluye : [PENDING];
  const activityImage = getActivityMedia(item.id);
  return buildEditorial({
    id: `barranco-${item.id}`,
    slug: item.id,
    category: "barranquismo",
    categoryLabel: "Barranquismo",
    name: item.nombre,
    type: "Descenso de barrancos",
    province: item.provincia,
    zone: item.poblacion,
    image: activityImage?.src ?? item.imagenGrande,
    imageAlt: activityImage?.alt ?? `Barranquismo en ${item.nombre}, ${item.poblacion}, ${item.provincia}`,
    price: item.precio || PENDING,
    priceValue: parsePrice(item.precio),
    totalDuration: item.duracion,
    effectiveDuration: PENDING,
    technicalLevel: catalogItem?.gradoTecnico ?? `${item.clasificacionTecnica} (${item.nivel})`,
    experienceLevel: experience,
    photoPending: Boolean(catalogItem),
    physicalLevel: cap(item.requisitos.condicionFisica),
    minimumAge: `${item.requisitos.edadMinima} años`,
    season: item.mejorEpoca,
    group: `Mínimo ${item.grupoMinimo}; máximo 6 participantes`,
    guideRatio: PENDING,
    approachReturn:
      item.acceso === "facil"
        ? `Acceso fácil; tiempos exactos ${PENDING}`
        : `Acceso ${item.acceso}; tiempos exactos ${PENDING}`,
    technicalElements: [
      `${item.numRapeles} rápel(es)`,
      `rápel máximo ${item.rapelMaximo}`,
      `desnivel ${item.desnivel}`,
      `longitud ${item.longitud}`,
      ...item.caracteristicas,
    ],
    previousExperience:
      experience
        ? `Nivel de experiencia ${experience.toLowerCase()}; sujeto a valoración previa`
        : item.nivelExperiencia === "principiante"
        ? "No exige experiencia previa "
        : `Sí o experiencia equivalente; nivel ${item.nivelExperiencia}`,
    included,
    bring: BRING_BY_CATEGORY.barranquismo,
    meetingPoint: PENDING,
    insurancePermits: [
      `Seguro y acreditación profesional: ${included.some((v) => /seguro/i.test(v)) ? "incluido según catálogo; documentación concreta " + PENDING : PENDING}`,
      `Permisos y regulación: ${item.regulacion || PENDING}`,
    ],
    weatherPolicy: PENDING,
    cancellationPolicy: PENDING,
    idealClient:
      item.nivelExperiencia === "principiante"
        ? "personas que buscan iniciarse con acompañamiento profesional."
        : `personas con nivel ${item.nivelExperiencia} que buscan un descenso acorde a su experiencia.`,
    differentiator: `Recorrido con clasificación ${item.clasificacionTecnica} en ${item.poblacion}`,
    shortDescription: item.descripcionCorta,
    sourceUrl: item.urlInfo,
    sourceLabel: "Infobarrancos (fuente técnica colaborativa)",
  });
}

function fromCrag(item: Crag): ActivityProfile {
  const activityImage = getActivityMedia(item.id);
  return buildEditorial({
    id: `crag-${item.id}`,
    slug: item.id,
    category: "escalada",
    categoryLabel: "Escalada",
    name: item.nombre,
    type: item.tipo,
    province: item.provincia,
    zone: item.zona,
    image: activityImage?.src ?? item.imagenGrande,
    imageAlt: activityImage?.alt ?? `Escalada en ${item.nombre}, ${item.zona}, ${item.provincia}`,
    price: item.precio || PENDING,
    priceValue: parsePrice(item.precio),
    totalDuration: item.duracion,
    effectiveDuration: PENDING,
    technicalLevel: `${item.gradoMinimo}–${item.gradoMaximo}`,
    physicalLevel: cap(item.requisitos.condicionFisica),
    minimumAge: `${item.requisitos.edadMinima} años`,
    season: item.mejorEpoca,
    group: `Mínimo ${item.grupoMinimo}; máximo 6 participantes`,
    guideRatio: PENDING,
    approachReturn: `Aproximación ${item.aproximacion}; retorno ${PENDING}`,
    technicalElements: [
      `${item.numeroVias} vías en la escuela`,
      `altura ${item.altura}`,
      `orientación ${item.orientacion}`,
      ...item.tipoEscalada,
      ...item.caracteristicas,
    ],
    previousExperience: item.requisitos.experienciaPrevia
      ? "Sí; nivel concreto sujeto a valoración"
      : "No exige experiencia previa ",
    included: item.incluye.length ? item.incluye : [PENDING],
    bring: BRING_BY_CATEGORY.escalada,
    meetingPoint: PENDING,
    insurancePermits: [`Seguro, permisos y acreditaciones: ${PENDING}`],
    weatherPolicy: PENDING,
    cancellationPolicy: PENDING,
    idealClient: item.requisitos.experienciaPrevia
      ? "escaladores con experiencia previa que desean progresar en roca."
      : "personas que quieren iniciarse o mejorar su técnica en roca.",
    differentiator: item.destacados[0] || `Escalada en ${item.zona}`,
    shortDescription: item.descripcionCorta,
    sourceUrl: item.urlInfo,
    sourceLabel: "TheCrag (referencia técnica comunitaria)",
  });
}

function fromFerrata(item: Ferrata): ActivityProfile {
  const activityImage = getActivityMedia(item.id);
  return buildEditorial({
    id: item.id,
    slug: item.id,
    category: "vias-ferratas",
    categoryLabel: "Vía ferrata",
    name: item.nombre,
    type: item.tipo.replace(/-/g, " "),
    province: item.provincia === "cualquiera" ? "Andalucía" : item.provincia,
    zone: item.zona,
    image: activityImage?.src ?? item.imagenGrande,
    imageAlt: activityImage?.alt ?? `Vía ferrata ${item.nombre} en ${item.zona}`,
    price: item.precio || PENDING,
    priceValue: parsePrice(item.precio),
    totalDuration: item.duracion,
    effectiveDuration: item.duracionEfectiva || item.desarrollo || PENDING,
    technicalLevel: `${item.clasificacion} · ${item.dificultad}`,
    physicalLevel: cap(item.requisitos.condicionFisica),
    minimumAge: `${item.requisitos.edadMinima} años`,
    season: item.mejorEpoca,
    group: `${item.grupoMinimo}–${Math.min(item.grupoMaximo, 6)} participantes`,
    guideRatio: PENDING,
    approachReturn: `Aproximación ${item.aproximacion}; retorno ${PENDING}`,
    technicalElements: [
      `desnivel ${item.desnivel}`,
      ...(item.duracionEfectiva ? [`recorrido ${item.desarrollo}`] : []),
      ...(item.alturaMaxima.startsWith("Sin dato") ? [] : [`altura máxima ${item.alturaMaxima}`]),
      `exposición ${item.exposicion}`,
      `${item.elementosDestacados.puentes} puente(s)`,
      `${item.elementosDestacados.tirolinas} tirolina(s)`,
      ...item.caracteristicas,
    ],
    previousExperience: item.requisitos.experienciaPrevia
      ? "Sí; nivel concreto sujeto a valoración"
      : "No exige experiencia previa ",
    included: item.incluye.length ? item.incluye : [PENDING],
    bring: BRING_BY_CATEGORY["vias-ferratas"],
    meetingPoint: PENDING,
    insurancePermits: [
      `Reserva o permiso: ${item.reservaObligatoria ? "obligatorio; trámite concreto " + PENDING : PENDING}`,
      `Seguro y acreditaciones: ${PENDING}`,
      ...(item.regulacion ? [`Regulación: ${item.regulacion}`] : []),
    ],
    weatherPolicy: PENDING,
    cancellationPolicy: PENDING,
    idealClient: item.requisitos.experienciaPrevia
      ? "personas con experiencia previa y tolerancia a la exposición."
      : "personas con condición física adecuada que quieren conocer la progresión por cable y peldaños.",
    differentiator: item.destacados[0] || `Itinerario ${item.clasificacion} en ${item.zona}`,
    shortDescription: item.descripcionCorta,
    sourceUrl: item.fuentesTecnicas?.[0] ?? item.urlInfo,
    sourceLabel: item.fuentesTecnicas ? "Guía técnica oficial (Ayuntamiento de Málaga)" : "RocJumper (referencia técnica)",
  });
}

function fromCave(item: ActividadEspeleologia): ActivityProfile {
  const activityImage = getActivityMedia(item.id);
  return buildEditorial({
    id: `espeleologia-${item.id}`,
    slug: item.id,
    category: "espeleologia",
    categoryLabel: "Espeleología",
    name: item.nombre,
    type: "Actividad de espeleología",
    province: item.provincia,
    zone: item.zona,
    image: activityImage?.src ?? item.imagenGrande,
    imageAlt: activityImage?.alt ?? item.imagenAlt,
    price: item.precio,
    priceValue: item.precioDesde || undefined,
    totalDuration: item.duracion,
    effectiveDuration: PENDING,
    technicalLevel: item.nivel,
    physicalLevel: cap(item.requisitos.condicionFisica),
    minimumAge: `${item.requisitos.edadMinima} años`,
    season: item.mejorEpoca,
    group: `Mínimo ${item.grupoMinimo}; máximo 6 participantes`,
    guideRatio: PENDING,
    approachReturn: item.acceso,
    technicalElements: item.caracteristicas,
    previousExperience: item.requisitos.experienciaPrevia
      ? "Sí; condiciones concretas sujetas a valoración"
      : "No exige experiencia previa ",
    included: item.incluye,
    bring: BRING_BY_CATEGORY.espeleologia,
    meetingPoint: PENDING,
    insurancePermits: [`Seguro, permisos y acreditaciones: ${PENDING}`],
    weatherPolicy: PENDING,
    cancellationPolicy: PENDING,
    idealClient: item.requisitos.experienciaPrevia
      ? "personas con experiencia previa que buscan progresión subterránea."
      : "personas que desean una primera experiencia subterránea guiada.",
    differentiator: item.destacados[0] || "Actividad adaptada al nivel del grupo",
    shortDescription: item.descripcionCorta,
    sourceLabel: "Catálogo propio; cavidad y datos operativos por confirmar",
  });
}

export const activityProfiles: ActivityProfile[] = [
  ...barrancos.map(fromBarranco),
  // Escalada: solo iniciación en /escalada; los sectores no se ofertan.
  ...ferratas.map(fromFerrata),
  ...espeleologiaPublicada().map(fromCave),
];

export const getActivityProfile = (category?: string, slug?: string) =>
  activityProfiles.find((profile) => profile.category === category && profile.slug === slug);

/** Imagen preferida para piezas compactas (p. ej. celdas del calendario): usa la foto local
 * del catálogo base cuando existe, que se sirve de forma fiable también en la vista previa. */
export const getActivityCatalogImage = (category?: string, slug?: string): string | null => {
  const local =
    category === "barranquismo"
      ? barrancosImagenLocal[slug ?? ""]
      : category === "escalada"
        ? cragsImagenLocal[slug ?? ""]
        : category === "vias-ferratas"
          ? ferratasImagenLocal[slug ?? ""]
          : undefined;
  return local ?? getActivityProfile(category, slug)?.image ?? null;
};

export const getRelatedProfiles = (profile: ActivityProfile) =>
  activityProfiles
    .filter(
      (item) => item.id !== profile.id && (item.category === profile.category || item.province === profile.province),
    )
    .sort((a, b) => Number(b.zone === profile.zone) - Number(a.zone === profile.zone))
    .slice(0, 3);
