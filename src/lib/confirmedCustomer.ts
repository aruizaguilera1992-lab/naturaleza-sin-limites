import { normalizePhone } from '@/lib/crmContact';
import type { DossierParticipant } from '@/lib/activityDossier';

export interface ConfirmedDossier {
  id: string;
  booking_id: string;
  status: string;
  completed_at: string | null;
  participants: DossierParticipant[];
}
export interface ConfirmedBooking { id: string; contact_id: string | null; status: string }
export interface PersonalContact { id: string; nombre: string; contacto: string; phone?: string | null; email?: string | null }

/** Only a firmly linked, confirmed booking can contribute a completed dossier. Never infer the owner from array order. */
export function confirmedCustomer(contact: PersonalContact, bookings: ConfirmedBooking[], dossiers: ConfirmedDossier[]): DossierParticipant | null {
  const bookingIds = new Set(bookings.filter((b) => b.contact_id === contact.id && b.status === 'confirmada').map((b) => b.id));
  const phone = normalizePhone(contact.phone || contact.contacto);
  for (const d of [...dossiers].filter((d) => d.status === 'completado' && bookingIds.has(d.booking_id)).sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''))) {
    if (d.participants.length === 1) return d.participants[0];
    const matches = phone ? d.participants.filter((p) => normalizePhone(p.phone) === phone) : [];
    if (matches.length === 1) return matches[0];
  }
  return null;
}

export function confirmedPersonalFields(p: DossierParticipant): { nombre: string; phone: string } | null {
  const nombre = p.fullName.trim(), phone = (p.phone ?? '').trim();
  return nombre.length >= 3 && normalizePhone(phone) ? { nombre, phone } : null;
}