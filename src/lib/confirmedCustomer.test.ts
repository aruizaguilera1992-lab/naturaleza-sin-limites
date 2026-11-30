import { describe, expect, it } from 'vitest';
import { confirmedCustomer, confirmedPersonalFields, type ConfirmedDossier } from './confirmedCustomer';
import type { DossierParticipant } from './activityDossier';

const contact = { id: 'contact-a', nombre: 'Ana', contacto: '600111222', phone: '600111222' };
const booking = { id: 'booking-a', contact_id: 'contact-a', status: 'confirmada' };
const ana: DossierParticipant = { fullName: 'Ana López', phone: '+34600111222', docId: '12345678Z', birthDate: '1990-01-01', emergencyName: 'Luis', emergencyPhone: '611222333' };
const other = { ...ana, fullName: 'Luis García', phone: '611222333', docId: '87654321X' };
const dossier: ConfirmedDossier = { id: 'dossier-a', booking_id: 'booking-a', status: 'completado', completed_at: '2026-11-30T13:00:00Z', participants: [ana] };

describe('identidad confirmada del cliente', () => {
  it('uses the sole participant from a completed dossier of the linked confirmed booking', () => { expect(confirmedCustomer(contact, [booking], [dossier])).toEqual(ana); });
  it('requires the firm contact_id even when phones match', () => { expect(confirmedCustomer(contact, [{ ...booking, contact_id: 'other-contact' }], [dossier])).toBeNull(); });
  it('requires a confirmed booking', () => { expect(confirmedCustomer(contact, [{ ...booking, status: 'pendiente_pago' }], [dossier])).toBeNull(); });
  it('does not import uncompleted dossiers', () => { expect(confirmedCustomer(contact, [booking], [{ ...dossier, status: 'enviado' }])).toBeNull(); });
  it('matches the owner in a group by phone and not by array order', () => { expect(confirmedCustomer(contact, [booking], [{ ...dossier, participants: [other, ana] }])).toEqual(ana); });
  it('does not choose among participants sharing one phone', () => { expect(confirmedCustomer(contact, [booking], [{ ...dossier, participants: [ana, { ...other, phone: ana.phone }] }])).toBeNull(); });
  it('does not assign an unmatched accompanying participant', () => { expect(confirmedCustomer(contact, [booking], [{ ...dossier, participants: [other, { ...other, phone: '622333444' }] }])).toBeNull(); });
  it('uses the latest completed data', () => { const latest = { ...ana, fullName: 'Ana López Ruiz' }; expect(confirmedCustomer(contact, [booking], [dossier, { ...dossier, id: 'new', completed_at: '2026-12-01T13:00:00Z', participants: [latest] }])).toEqual(latest); });
  it('imports only name and phone, not email, classification or insurance evidence', () => { expect(confirmedPersonalFields(ana)).toEqual({ nombre: 'Ana López', phone: '+34600111222' }); });
  it('rejects an unusable confirmed phone', () => { expect(confirmedPersonalFields({ ...ana, phone: '123' })).toBeNull(); });
});