export type BookingCtaKind = "book" | "request" | "consult" | "checking";

export interface BookingCta {
  kind: BookingCtaKind;
  label: string;
}

/**
 * Botón principal de la ficha, igual en móvil y en escritorio:
 * - con salidas programadas con plazas → «Reservar plaza»;
 * - sin fechas → «Solicitar fecha» (solicitud sin cobro);
 * - producto no activo (sin tarifa propia) y sin salidas → «Consultar», nunca se vuelve reservable.
 */
export function bookingCta({ bookable, openDates, loading }: { bookable: boolean; openDates: number; loading: boolean }): BookingCta {
  if (openDates > 0) return { kind: "book", label: "Reservar plaza" };
  if (!bookable) return { kind: "consult", label: "Consultar" };
  if (loading) return { kind: "checking", label: "Comprobando fechas…" };
  return { kind: "request", label: "Solicitar fecha" };
}
