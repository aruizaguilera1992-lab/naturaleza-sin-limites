import { activityProfiles, getActivityProfile, isSellable, type ActivityProfile } from "@/data/activityProfiles";
import type { CatalogOverride } from "@/lib/catalogSync";

interface EventLike {
  category: string;
  slug: string;
  title?: string | null;
  price_cents?: number | null;
  meeting_point_public?: string | null;
  catalog_snapshot?: CatalogOverride | null;
}

/**
 * Perfil comercial de una salida. Los productos fijos usan su ficha; las actividades nuevas
 * del catálogo se describen con la copia guardada en la salida y solo son reservables si la
 * salida tiene precio propio (el servidor cobra la señal sobre ese mismo precio).
 */
export function profileForEvent(row: EventLike): ActivityProfile | undefined {
  const known = getActivityProfile(row.category, row.slug);
  if (known) return known;
  const cents = Number.isInteger(row.price_cents) && (row.price_cents as number) > 0 ? (row.price_cents as number) : 0;
  if (!cents) return undefined;
  const sample = activityProfiles.find((p) => p.category === row.category);
  if (!sample) return undefined;
  const snap = row.catalog_snapshot ?? {};
  const euros = cents / 100;
  const name = row.title?.trim() || snap.name?.trim() || sample.categoryLabel;
  const description = snap.description?.trim() || snap.summary?.trim() || "";
  return {
    ...sample,
    id: `${row.category}-${row.slug}`,
    slug: row.slug,
    name,
    zone: snap.zone?.trim() || row.meeting_point_public?.trim() || sample.zone,
    province: snap.province?.trim() || sample.province,
    imageAlt: name,
    photoPending: true,
    price: `${euros} €`,
    priceValue: euros,
    totalDuration: snap.duration?.trim() || "Consultar duración",
    shortDescription: snap.summary?.trim() || description,
    commercialDescription: description,
    highlights: snap.highlights ?? [],
    included: snap.includes ?? [],
    bring: snap.bring ?? [],
    faqs: [],
    localSeoSections: [],
    itinerary: [],
    sourceUrl: undefined,
  };
}

export const isBookableProfile = (p: ActivityProfile | undefined): p is ActivityProfile => Boolean(p && isSellable(p));
