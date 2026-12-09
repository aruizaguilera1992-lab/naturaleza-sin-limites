import { describe, it, expect } from 'vitest';
import { participantsFromDossiers } from './activityDossier';
import { suggestWetsuit, suggestBootie, participantErrors, ferrataParticipantErrors, canyoningParticipantErrors, isFerrata, isCanyoning, SELAND_WETSUIT, SELAND_BOOTIES, type DossierParticipant } from './activityDossier';
const ok = { fullName: 'Ana López', docId: '12345678Z', birthDate: '1990-01-01', phone: '600000000', emergencyName: 'Luis', emergencyPhone: '611111111' };
const adult: DossierParticipant = { ...ok, participantType: 'adult', heightCm: 170, weightKg: 65, waistCm: 80, headCm: 56 };
const canyonAdult: DossierParticipant = { ...adult, chestCm: 95, hipCm: 96, footEu: 42, sizeGroup: 'hombre' };
describe('participantes del dossier en inscritos', () => {
  it('recupera medidas cuando la relación devuelve un dossier único', () => {
    expect(participantsFromDossiers({ participants: [adult] })).toEqual([adult]);
  });
  it('conserva medidas cuando la relación devuelve una lista de dossiers', () => {
    expect(participantsFromDossiers([{ participants: [canyonAdult] }])).toEqual([canyonAdult]);
  });
  it('sin dossier devuelve cero participantes', () => {
    expect(participantsFromDossiers(null)).toEqual([]);
  });
});
describe('ficha de medidas de barranquismo', () => {
  it('un adulto con todas las medidas no necesita tutor ni autorización', () => { expect(canyoningParticipantErrors(canyonAdult)).toEqual([]); });
  it('requiere pecho, cadera y número de pie para el equipo de barranquismo', () => { expect(canyoningParticipantErrors({ ...canyonAdult, chestCm: null, hipCm: null, footEu: null })).toEqual(['Contorno de pecho', 'Contorno de cadera', 'Número de pie']); });
  it('requiere la tabla SELAND sin inferirla del tipo de participante', () => { expect(canyoningParticipantErrors({ ...canyonAdult, sizeGroup: '' })).toEqual(['Tabla de neopreno']); });
  it('requiere las medidas de casco y arnés además del neopreno', () => { expect(canyoningParticipantErrors({ ...canyonAdult, headCm: null, waistCm: null })).toEqual(['Contorno de cintura', 'Contorno de cabeza']); });
  it('un menor de barranquismo requiere autorización firmada', () => { expect(canyoningParticipantErrors({ ...canyonAdult, participantType: 'minor', minorAge: 14, guardianName: 'Tutor Ejemplo' })).toEqual(['Autorización firmada']); });
  it('un menor requiere tutor identificado', () => { expect(canyoningParticipantErrors({ ...canyonAdult, participantType: 'minor', minorAge: 14, authorization: { path: 'private/file.pdf', name: 'firma.pdf' } })).toEqual(['Nombre y apellidos del tutor/a legal']); });
  it('la edad del menor debe ser inferior a 18 años', () => { expect(canyoningParticipantErrors({ ...canyonAdult, participantType: 'minor', minorAge: 18, guardianName: 'Tutor Ejemplo', authorization: { path: 'private/file.pdf', name: 'firma.pdf' } })).toEqual(['Edad del menor (menos de 18 años)']); });
  it('admite las medidas y autorización completas del menor', () => { expect(canyoningParticipantErrors({ ...canyonAdult, participantType: 'minor', minorAge: 14, guardianName: 'Tutor Ejemplo', authorization: { path: 'private/file.pdf', name: 'firma.pdf' } })).toEqual([]); });
});
describe('ficha de medidas de ferratas', () => {
  it('solo activa la ficha para ferratas', () => { expect(isFerrata('Vía Ferrata El Chorro')).toBe(true); expect(isFerrata('Espeleología')).toBe(false); });
  it('un adulto no necesita edad ni tutor ni autorización', () => { expect(ferrataParticipantErrors(adult)).toEqual([]); });
  it('pide los cuatro datos de medidas', () => { expect(ferrataParticipantErrors({ ...adult, heightCm: null, weightKg: null, waistCm: null, headCm: null })).toEqual(['Estatura', 'Peso', 'Contorno de cintura', 'Contorno de cabeza']); });
  it('un menor requiere edad inferior a 18 años', () => { expect(ferrataParticipantErrors({ ...adult, participantType: 'minor', minorAge: 18, guardianName: 'Tutor Ejemplo', authorization: { path: 'private/file.pdf', name: 'firma.pdf' } })).toEqual(['Edad del menor (menos de 18 años)']); });
  it('un menor debe identificar a su tutor legal', () => { expect(ferrataParticipantErrors({ ...adult, participantType: 'minor', minorAge: 14, authorization: { path: 'private/file.pdf', name: 'firma.pdf' } })).toEqual(['Nombre y apellidos del tutor/a legal']); });
  it('un menor debe adjuntar autorización firmada', () => { expect(ferrataParticipantErrors({ ...adult, participantType: 'minor', minorAge: 14, guardianName: 'Tutor Ejemplo' })).toEqual(['Autorización firmada']); });
  it('admite los datos completos de un menor', () => { expect(ferrataParticipantErrors({ ...adult, participantType: 'minor', minorAge: 14, guardianName: 'Tutor Ejemplo', authorization: { path: 'private/file.pdf', name: 'firma.pdf' } })).toEqual([]); });
});
describe('dossier', () => {
  it('talla SELAND según tabla oficial', () => {
    expect(SELAND_WETSUIT.length).toBe(33);
    expect(suggestWetsuit({ sizeGroup: 'hombre', heightCm: 175, weightKg: 80 })).toBe('L');
    expect(suggestWetsuit({ sizeGroup: 'mujer', heightCm: 165, weightKg: 60 })).toBe('SW**');
    expect(suggestWetsuit({ sizeGroup: 'nino', heightCm: 130, weightKg: 28 })).toBe('C5');
    expect(suggestWetsuit({ sizeGroup: 'hombre', heightCm: 150, weightKg: 40 })).toBeNull();
    expect(suggestWetsuit({ heightCm: 175, weightKg: 80 })).toBeNull();
  });
  it('escarpín SELAND según tabla oficial', () => {
    expect(SELAND_BOOTIES.length).toBe(8);
    expect(suggestBootie(42)).toBe('M');
    expect(suggestBootie(37)).toBe('XS');
    expect(suggestBootie(40)).toBe('S');
    expect(suggestBootie(44)).toBe('L');
    expect(suggestBootie(47)).toBe('2XL');
    expect(suggestBootie(35)).toBe('3XS');
    expect(suggestBootie(36)).toBe('2XS');
    expect(suggestBootie(33)).toBeNull();
    expect(suggestBootie(49)).toBeNull();
    expect(suggestBootie(null)).toBeNull();
  });
  it('escarpín usa la tabla cuando exista', () => {
    expect(suggestBootie(42, [{ size: '42-43', footMin: 42, footMax: 43 }])).toBe('42-43');
  });
  it('solo exige el nombre, sin datos del seguro', () => { expect(participantErrors({ ...ok, docId: '', emergencyPhone: '1' })).toEqual([]); expect(participantErrors({ ...ok, fullName: '' })).toEqual(['Nombre y apellidos']); });
  it('detecta barranquismo', () => { expect(isCanyoning('Río Guadalmina · Barranquismo')).toBe(true); expect(isCanyoning('Vía ferrata')).toBe(false); });
});

import { syncDossier as _sync, defaultDossier as _dd } from './activityDossier';
describe('syncDossier', () => {
  it('activa las medidas por disciplina para rutas con nombre sin barranquismo', () => {
    expect(_sync(_dd('Río Verde'), { discipline: 'barrancos', title: 'Río Verde' }).canyoning).toBe(true);
    expect(_sync(_dd('Cueva'), { discipline: 'espeleologia' }).canyoning).toBe(false);
  });
  it('activa medidas de ferratas por disciplina aunque el nombre no la mencione', () => {
    expect(_sync(_dd('El Chorro'), { discipline: 'ferratas', title: 'El Chorro' }).ferrata).toBe(true);
  });
  it('usa pasos, material y normas de la salida y el catálogo', () => {
    const out = _sync({ ..._dd('Barranquismo'), extras: ['Mochila'] }, { steps: 'Rápel\nPozas', rules: 'Casco siempre', bring: ['Bañador'], meetingPoint: 'Lentegí', duration: '4 h', startsAt: '2026-06-01T07:00:00Z' });
    expect(out.schedule[0]).toEqual({ time: '09:00', label: 'Quedada en el punto de encuentro: Lentegí' });
    expect(out.schedule.map((s) => s.label).slice(1)).toEqual(['Rápel', 'Pozas']);
    expect(out.needs).toEqual(['Bañador']); expect(out.rules).toEqual(['Casco siempre']);
    expect(out.extras).toEqual(['Mochila']); expect(out.notes).toContain('Duración: 4 h');
  });
  it('sin datos mantiene el contenido actual', () => {
    const base = _dd('Espeleología'); expect(_sync(base, {}).needs).toEqual(base.needs);
  });
  it('lleva el grupo de WhatsApp de la salida al dossier', () => {
    const base = _dd('Barranquismo');
    expect(_sync(base, { whatsappGroup: 'https://chat.whatsapp.com/AbCdEf1234567890' }).whatsappGroup).toBe('https://chat.whatsapp.com/AbCdEf1234567890');
  });
  it('un enlace no válido no borra el grupo ya escrito', () => {
    const base = { ..._dd('Barranquismo'), whatsappGroup: 'https://chat.whatsapp.com/AbCdEf1234567890' };
    expect(_sync(base, { whatsappGroup: 'https://evil.example/x' }).whatsappGroup).toBe('https://chat.whatsapp.com/AbCdEf1234567890');
  });
});

import { safeWhatsappGroup as _wa } from './activityDossier';
describe('safeWhatsappGroup', () => {
  it('acepta solo invitaciones de grupo de WhatsApp', () => {
    expect(_wa('https://chat.whatsapp.com/AbCdEf1234567890')).toBe('https://chat.whatsapp.com/AbCdEf1234567890');
    expect(_wa('https://wa.me/34685609542')).toBeNull();
    expect(_wa('javascript:alert(1)')).toBeNull();
  });
});
