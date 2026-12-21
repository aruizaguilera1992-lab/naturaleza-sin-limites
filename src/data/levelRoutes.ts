/**
 * Recorridos por nivel comercial (allowlist explícita cotejada con el catálogo NSL V204, resumen público).
 * Nivel comercial = categoría explícita del Excel; el grado técnico se guarda aparte y nunca se usa para recategorizar.
 * `profile` solo se rellena cuando la ficha pública existente coincide en recorrido y grado técnico;
 * en ese caso duración/edad del Excel solo se muestran si coinciden con la ficha (si no, se omiten: ver `conflicts`).
 * Sin `profile` el recorrido tiene un detalle público compacto con estos campos no privados. Sin precios.
 */
import { getActivityProfile } from './activityProfiles';

export type RouteLevelId =
  | 'barranquismo-iniciacion' | 'barranquismo-intermedio' | 'barranquismo-avanzado'
  | 'ferratas-iniciacion' | 'ferratas-intermedio' | 'ferratas-avanzado';

export interface LevelRoute {
  id: string;
  level: RouteLevelId;
  name: string;
  zone: string;
  province: string;
  /** Grado técnico tal como figura en el catálogo; puede incluir variantes. */
  grade: string;
  /** Marca «orientativo» del Excel en la categoría comercial. */
  orientative?: boolean;
  duration: string;
  minAge: number;
  profile?: { category: 'barranquismo' | 'vias-ferratas'; slug: string };
  /** Discrepancias con la ficha pública: el dato del Excel no se muestra en el resumen. */
  conflicts?: ('duracion' | 'edad')[];
  note?: string;
}

type Opts = Partial<Pick<LevelRoute, 'orientative' | 'profile' | 'conflicts' | 'note'>>;
const B = (level: 'iniciacion' | 'intermedio' | 'avanzado', id: string, name: string, zone: string, province: string, grade: string, duration: string, minAge: number, o: Opts = {}): LevelRoute =>
  ({ id, level: `barranquismo-${level}`, name, zone, province, grade, duration, minAge, ...o });
const F = (level: 'iniciacion' | 'intermedio' | 'avanzado', id: string, name: string, zone: string, province: string, grade: string, duration: string, minAge: number, o: Opts = {}): LevelRoute =>
  ({ id, level: `ferratas-${level}`, name, zone, province, grade, duration, minAge, ...o });
const pb = (slug: string) => ({ category: 'barranquismo' as const, slug });
const pf = (slug: string) => ({ category: 'vias-ferratas' as const, slug });
const O = true;

export const levelRoutes: LevelRoute[] = [
  // Barranquismo · Iniciación
  B('iniciacion', 'rio-guadalmina', 'Río Guadalmina', 'Benahavís', 'Málaga', 'V1 A3 I', '2,5–3,5 h', 10, { profile: pb('guadalmina'), conflicts: ['duracion', 'edad'] }),
  B('iniciacion', 'sima-del-diablo', 'Sima del Diablo', 'Júzcar', 'Málaga', 'V2 A1 I', '3–4 h', 10, { profile: pb('sima-diablo'), conflicts: ['duracion'] }),
  B('iniciacion', 'zarzalones-tramo-inferior', 'Barranco de Zarzalones (solo tramo inferior)', 'Yunquera', 'Málaga', 'V3 A2 I (tramo inferior)', '3–4 h', 10),
  B('iniciacion', 'jorox', 'Barranco de Jorox', 'Alozaina', 'Málaga', 'V3 A2 II', '2–3 h', 10, { profile: pb('jorox'), conflicts: ['duracion', 'edad'] }),
  B('iniciacion', 'puerto-ramos', 'Barranco de Puerto Ramos', 'Antequera', 'Málaga', 'V3 A1 II', '2–3 h', 10),
  B('iniciacion', 'rio-verde-tramo-inferior', 'Río Verde (solo tramo inferior)', 'Otívar', 'Granada', 'Grado técnico no indicado', '3–4 h', 10),
  B('iniciacion', 'almanchares-tramo-inferior', 'Río Almanchares (tramo inferior regulado)', 'Canillas de Aceituno', 'Málaga', 'V2 A2 II', '3–4 h', 12, { orientative: O, profile: pb('almanchares') }),
  // Barranquismo · Intermedio
  B('intermedio', 'rio-lentegi-clasico', 'Río Lentegí (clásico)', 'Lentegí', 'Granada', 'V3 A3 III', '4–4,5 h', 14, { note: 'La ficha pública antigua de Río Lentegí indica otro grado técnico; se mantiene separada hasta cotejarla.' }),
  B('intermedio', 'arroyo-mijarra', 'Barranco Arroyo de Mijarra', 'Pizarra', 'Málaga', 'V3 A1 II', '3–4 h', 14, { orientative: O }),
  B('intermedio', 'buho-o-santo', 'Barranco del Búho o del Santo', 'Pizarra', 'Málaga', 'V3 A1 I', '4–5 h', 14, { orientative: O }),
  B('intermedio', 'copon', 'Barranco del Copón (Arroyo Fuente de la Teja)', 'Tolox', 'Málaga', 'V3 A2 II', '3,5–4,5 h', 14, { orientative: O }),
  B('intermedio', 'espantaperros', 'Barranco de Espantaperros', 'Salar', 'Granada', 'I (sin V/A indicado)', '4,5–5,5 h', 14, { orientative: O }),
  B('intermedio', 'ligero-amoladoras', 'Barranco Ligero o de las Amoladoras', 'Güéjar Sierra', 'Granada', 'V3 A1 II', '4–5 h', 14, { orientative: O }),
  B('intermedio', 'mina-morenos', 'Barranco de la Mina o de los Morenos', 'Albuñol', 'Granada', 'V3 A1 II', '2–2,5 h', 14, { orientative: O }),
  B('intermedio', 'monchalban', 'Barranco de Monchalbán', 'Istán', 'Málaga', 'V3 A1 II', '4–5 h', 14, { orientative: O }),
  B('intermedio', 'raja-ancha', 'Barranco Raja Ancha', 'Pizarra', 'Málaga', 'V3 A1 II', '3,5–4,5 h', 14, { orientative: O }),
  B('intermedio', 'raja-alicun', 'Barranco de la Raja de Alicún o Rambla Blanca', 'Alicún de las Torres', 'Granada', 'V3 A3 II', '2,5–3,5 h', 14, { orientative: O }),
  B('intermedio', 'rio-verde-integral', 'Río Verde integral', 'Otívar', 'Granada', 'V3 A3 III', '6–7 h', 14, { orientative: O, profile: pb('rio-verde'), conflicts: ['duracion'] }),
  B('intermedio', 'los-majales', 'Los Majales', 'Júzcar', 'Málaga', 'V3 A2 III', '3–4 h', 14, { orientative: O, note: 'La ficha pública antigua de Los Majales sitúa el recorrido en otro municipio; se mantiene separada hasta cotejarla.' }),
  // Barranquismo · Avanzado
  B('avanzado', 'aguilera', 'Barranco Aguilera', 'Tolox–Yunquera', 'Málaga', 'Descenso técnico', '2,5–4 h', 18),
  B('avanzado', 'picapedreros-pastelero', 'Barranco Picapedreros y Arroyo Pastelero', 'Málaga', 'Málaga', 'V4 A1 I / V2 A1 I', '2,5–3,5 h', 18, { orientative: O }),
  B('avanzado', 'buitreras', 'Cañón de las Buitreras (río Guadiaro)', 'Cortes de la Frontera (El Colmenar)', 'Málaga', 'V2 A4 IV', '6–7 h', 18, { orientative: O, note: 'La ficha pública antigua indica otro grado técnico; se mantiene separada hasta cotejarla.' }),
  B('avanzado', 'tajo-ronda-integral', 'Barranco Tajo de Ronda integral', 'Ronda', 'Málaga', 'V4 A2 II', '3–4 h', 18, { orientative: O, note: 'La ficha pública antigua indica otro grado técnico; se mantiene separada hasta cotejarla.' }),
  B('avanzado', 'zarzalones-integral', 'Barranco de Zarzalones (integral: superior + inferior)', 'Yunquera', 'Málaga', 'V4 A2 II (sup.) / V3 A2 I (inf.)', '7–8 h', 16, { orientative: O, profile: pb('zarzalones'), conflicts: ['duracion'] }),
  B('avanzado', 'garganta-verde', 'Garganta Verde', 'Zahara de la Sierra', 'Cádiz', 'V4 A2 IV', '6–7 h (estimación de planificación)', 16, { orientative: O, profile: pb('garganta-verde'), conflicts: ['duracion'] }),
  B('avanzado', 'zarzalones-tramo-superior', 'Barranco de Zarzalones (solo tramo superior)', 'Yunquera', 'Málaga', 'V4 A2 II (tramo superior)', '3–4 h', 16, { orientative: O }),
  // Vías ferratas · Iniciación
  F('iniciacion', 'benaojan-infantil', 'Vía ferrata infantil Benaoján', 'Benaoján', 'Málaga', 'K1 · Muy fácil', '1,5–2 h', 8),
  F('iniciacion', 'benalauria', 'Vía Ferrata de Benalauría (del Canal)', 'Benalauría', 'Málaga', 'K2', '2–3 h', 12, { profile: pf('ferrata-benalauria'), conflicts: ['edad'] }),
  F('iniciacion', 'teba', 'Vía Ferrata San Cristóbal (Teba)', 'Teba', 'Málaga', 'K2', '1,5–2 h', 10, { profile: pf('ferrata-teba'), conflicts: ['duracion'] }),
  F('iniciacion', 'la-bola', 'Vía Ferrata La Bola (Villanueva del Rosario)', 'Villanueva del Rosario', 'Málaga', 'K2', '2–3 h', 10, { profile: pf('ferrata-bola-hondonero') }),
  F('iniciacion', 'alfarnatura', 'Vía Ferrata Alfarnatura', 'Alfarnatejo', 'Málaga', 'K2', '1–2 h', 10, { profile: pf('ferrata-alfarnatura'), conflicts: ['edad'] }),
  F('iniciacion', 'pack-tajo-ronda', 'Pack vías ferratas Tajo de Ronda I + II', 'Ronda', 'Málaga', 'K1–K2', '2–3 h', 8, { note: 'Pack de dos vías; la ficha pública existente solo describe Tajo de Ronda I.' }),
  F('iniciacion', 'barranco-luna', 'Vía Ferrata Barranco de la Luna (Saleres)', 'El Valle (Saleres)', 'Granada', 'K2', '4–5 h', 10, { profile: pf('ferrata-barranco-luna') }),
  F('iniciacion', 'zuheros', 'Vía Ferrata de Zuheros', 'Zuheros', 'Córdoba', 'K2', '2–3 h', 10, { profile: pf('ferrata-zuheros') }),
  // Vías ferratas · Intermedio
  F('intermedio', 'el-chorro', 'Vía Ferrata El Chorro', 'Álora', 'Málaga', 'K3', '3–4 h', 14, { profile: pf('ferrata-el-chorro'), conflicts: ['duracion', 'edad'] }),
  F('intermedio', 'atajate', 'Vía Ferrata de Atajate', 'Atajate', 'Málaga', 'K3', '1,5–2 h', 14, { profile: pf('ferrata-atajate'), conflicts: ['duracion', 'edad'] }),
  F('intermedio', 'benadalid', 'Vía Ferrata de Benadalid (del Techo)', 'Benadalid', 'Málaga', 'K3', '2–3 h', 14, { profile: pf('ferrata-benadalid') }),
  F('intermedio', 'gaucin-castillo', 'Vía Ferrata Castillo del Águila (Gaucín)', 'Gaucín', 'Málaga', 'K3', '1,5–2 h', 14, { profile: pf('ferrata-gaucin-castillo'), conflicts: ['duracion', 'edad'] }),
  F('intermedio', 'gaucin-hacho', 'Vía Ferrata Sierra del Hacho (Gaucín)', 'Gaucín', 'Málaga', 'K4', '2,5–4 h', 14, { profile: pf('ferrata-gaucin-hacho'), conflicts: ['duracion'] }),
  F('intermedio', 'tajo-reloj', 'Vía Ferrata Tajo del Reloj', 'Cuevas de San Marcos', 'Málaga', 'K3', '2–3 h', 14, { profile: pf('ferrata-tajo-reloj'), conflicts: ['edad'] }),
  F('intermedio', 'montejaque', 'Vía Ferrata de Montejaque', 'Montejaque', 'Málaga', 'K4', '3–5 h', 14, { profile: pf('ferrata-montejaque'), conflicts: ['duracion', 'edad'] }),
  F('intermedio', 'turrion-comares', 'Vía Ferrata El Turrión (Comares)', 'Comares', 'Málaga', 'K3', '2–3 h', 14, { profile: pf('ferrata-turrion-comares'), conflicts: ['edad'] }),
  F('intermedio', 'archidona', 'Vía Ferrata de Archidona (Virgen de Gracia)', 'Archidona', 'Málaga', 'K3', '3–4 h', 14, { profile: pf('ferrata-archidona'), conflicts: ['edad'] }),
  F('intermedio', 'john-hogbin', 'Vía Ferrata John Hogbin (Zafarraya)', 'Zafarraya', 'Granada', 'K2 / K3–K3+ / K4 según tramo', 'Norte: 3–3,5 h · Tramo 4: 2,5–3 h · Completo: 4–6 h', 14, { note: 'Agrupa tramos de distinta dificultad; la ficha pública antigua solo indica K4.' }),
  F('intermedio', 'cueva-hora', 'Vía Ferrata Cueva Horá (Loja)', 'Loja', 'Granada', 'K1 / K2 / K3 / K4 según tramo', 'K1–K2: 1,5–2,5 h (orientativo) · Completo: 3,5–5 h', 14, { note: 'Agrupa tramos de distinta dificultad; la ficha pública antigua solo indica K4.' }),
  F('intermedio', 'la-colmena', 'Vía Ferrata La Colmena (Quéntar)', 'Quéntar', 'Granada', 'K4', '2–4 h', 14, { profile: pf('ferrata-colmena-quentar'), conflicts: ['duracion'] }),
  F('intermedio', 'tajo-vinas', 'Vía Ferrata Tajo de las Viñas (Lentegí)', 'Lentegí', 'Granada', 'K3', '3–4 h', 14, { profile: pf('ferrata-tajo-vinas'), conflicts: ['edad'] }),
  F('intermedio', 'benaojan', 'Vía Ferrata de Benaoján', 'Benaoján', 'Málaga', 'K3', '1,5–2 h', 14, { profile: pf('ferrata-benaojan'), conflicts: ['duracion', 'edad'] }),
  // Vías ferratas · Avanzado
  F('avanzado', 'la-arana', 'Vía Ferrata La Araña (Güéjar Sierra)', 'Güéjar Sierra', 'Granada', 'K3+ / K4', 'K3+: 3,5–4 h · K4: 4–5 h', 14),
];

/** Filas sin nivel comercial inequívoco: no se publican hasta que Antonio las clasifique. */
export const unclassifiedRoutes = [
  { name: 'Vía Ferrata La Pita (100 Caños)', reason: 'Agrupa una variante K3 y otra K4+ sin nivel comercial explícito.' },
];

export const routesForLevel = (level: string) => levelRoutes.filter((r) => r.level === level);
export const findLevelRoute = (level?: string, id?: string) => levelRoutes.find((r) => r.level === level && r.id === id);

/** Enlace a la ficha: la pública existente si resuelve, si no el detalle compacto del nivel. */
export const levelRouteHref = (r: LevelRoute) =>
  r.profile && getActivityProfile(r.profile.category, r.profile.slug)
    ? `/actividades/${r.profile.category}/${r.profile.slug}`
    : `/niveles/${r.level}/recorridos/${r.id}`;

export const shownDuration = (r: LevelRoute) => (r.conflicts?.includes('duracion') ? null : r.duration);
export const shownAge = (r: LevelRoute) => (r.conflicts?.includes('edad') ? null : r.minAge);
