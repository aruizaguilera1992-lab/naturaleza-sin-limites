import { describe, expect, it } from 'vitest';
import { defaultDossier, dossierDiscipline, dossierExtras, equipmentParticipantErrors, normalizeDossierForm, syncDossier, type DossierParticipant } from './activityDossier';

describe('formulario exclusivo por actividad', () => {
  const adult: DossierParticipant = { fullName: 'Ana López', phone: '600111222', docId: '12345678Z', birthDate: '1990-01-01', emergencyName: 'Luis', emergencyPhone: '611222333', participantType: 'adult', headCm: 56, waistCm: 80 };
  it('espeleología y escalada requieren solo cabeza y cintura sin estatura ni peso', () => {
    expect(equipmentParticipantErrors(adult)).toEqual([]);
    expect(equipmentParticipantErrors({ ...adult, headCm: null, waistCm: null })).toEqual(['Contorno de cintura', 'Contorno de cabeza']);
  });
  it('los menores de espeleología y escalada necesitan autorización', () => {
    expect(equipmentParticipantErrors({ ...adult, participantType: 'minor', minorAge: 14, guardianName: 'Tutor Prueba' })).toEqual(['Autorización firmada']);
  });
  it('los menores de espeleología y escalada necesitan tutor identificado', () => {
    expect(equipmentParticipantErrors({ ...adult, participantType: 'minor', minorAge: 14, authorization: { path: 'private/file.pdf', name: 'firma.pdf' } })).toEqual(['Nombre y apellidos del tutor/a legal']);
  });
  it('los menores de espeleología y escalada deben tener menos de 18 años', () => {
    expect(equipmentParticipantErrors({ ...adult, participantType: 'minor', minorAge: 18, guardianName: 'Tutor Prueba', authorization: { path: 'private/file.pdf', name: 'firma.pdf' } })).toEqual(['Edad del menor (menos de 18 años)']);
  });
  it('ferratas elimina el formulario de neopreno aunque el dossier antiguo lo activara', () => {
    const c = normalizeDossierForm({ ...defaultDossier('Ferrata'), canyoning: true, extras: ['Mochila', 'Bote estanco', 'Guantes', 'Linterna frontal'] }, dossierDiscipline('ferratas'));
    expect(c).toMatchObject({ discipline: 'ferratas', ferrata: true, canyoning: false, extras: ['Mochila', 'Guantes'] });
  });
  it('barranquismo muestra únicamente el formulario de barranquismo', () => {
    expect(normalizeDossierForm({ ...defaultDossier('Ferrata'), ferrata: true }, dossierDiscipline('barrancos'))).toMatchObject({ discipline: 'barranquismo', ferrata: false, canyoning: true });
  });
  it('la disciplina confirmada prevalece sobre nombre y opciones heredadas', () => {
    expect(dossierDiscipline('espeleologia', 'Barranco antiguo', { canyoning: true, ferrata: true })).toBe('espeleologia');
    expect(dossierDiscipline('ferratas', 'Barranquismo', { canyoning: true })).toBe('ferratas');
  });
  it('reconoce disciplina de fichas privadas y categorías de grupos abiertos', () => {
    expect(dossierDiscipline('barranquismo', 'Río Verde')).toBe('barranquismo');
    expect(dossierDiscipline('barrancos', 'Río Verde')).toBe('barranquismo');
    expect(dossierDiscipline('escalada')).toBe('escalada');
  });
  it('el nombre de ferrata desactiva neopreno en dossiers antiguos', () => {
    expect(dossierDiscipline(null, 'Vía ferrata familiar', { canyoning: true })).toBe('ferratas');
  });
  it('espeleología no activa formularios de otras disciplinas', () => {
    expect(normalizeDossierForm({ ...defaultDossier('Barranquismo'), ferrata: true }, 'espeleologia')).toMatchObject({ canyoning: false, ferrata: false });
    expect(dossierExtras('espeleologia')).toEqual(['Mochila', 'Linterna frontal', 'Guantes']);
  });
  it('escalada no pide medidas de neopreno ni de ferratas', () => {
    expect(normalizeDossierForm(defaultDossier('Ferrata'), 'escalada')).toMatchObject({ canyoning: false, ferrata: false });
    expect(dossierExtras('escalada')).toEqual(['Mochila']);
  });
  it('sincronizar la ficha cambia el tipo sin mezclar formularios', () => {
    expect(syncDossier(defaultDossier('Barranquismo'), { discipline: 'ferratas' })).toMatchObject({ discipline: 'ferratas', canyoning: false, ferrata: true });
  });
  it('conserva material personalizado por el admin y los datos de participación', () => {
    const base = { ...defaultDossier('Ferrata'), extras: ['Guantes', 'Bote estanco', 'Material propio'], notes: 'Nota propia' };
    expect(normalizeDossierForm(base, 'ferratas')).toMatchObject({ extras: ['Guantes', 'Material propio'], notes: 'Nota propia', rules: base.rules, needs: base.needs });
  });
});