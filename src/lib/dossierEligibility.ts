/** Seat confirmation is authoritative for open groups; private bookings keep their existing admin confirmation flow. */
export function canPrepareDossier(booking: { event_id?: string | null; status: string; paid_amount_cents?: number | null }, seatState?: string | null): boolean {
  if (booking.event_id) return seatState === 'confirmada';
  return !!booking.paid_amount_cents || booking.status === 'confirmada';
}