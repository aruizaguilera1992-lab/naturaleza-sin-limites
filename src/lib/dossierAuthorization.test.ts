import { describe, it, expect } from 'vitest';
import { authorizationExtension, dossierAuthorizationPath, supportsDossierAuthorization } from '../../supabase/functions/dossier-authorization/validation';
describe('autorizaciones privadas', () => {
  it('admite autorizaciones para dossiers de barranquismo por su configuración', () => { expect(supportsDossierAuthorization({ canyoning: true }, 'Río Verde')).toBe(true); });
  it('admite barranquismo por el nombre de actividad de dossiers anteriores', () => { expect(supportsDossierAuthorization(null, 'Barranco de Lentegí')).toBe(true); });
  it('mantiene la autorización de ferratas', () => { expect(supportsDossierAuthorization({ ferrata: true }, 'El Chorro')).toBe(true); });
  it('no habilita subidas para actividades sin formulario de material', () => { expect(supportsDossierAuthorization({ discipline: 'general', canyoning: false, ferrata: false }, 'Otra actividad')).toBe(false); });
  it('admite autorización de menores en espeleología', () => { expect(supportsDossierAuthorization({ discipline: 'espeleologia' }, 'Hoyo Conique')).toBe(true); });
  it('admite autorización de menores en escalada', () => { expect(supportsDossierAuthorization({ discipline: 'escalada' }, 'Iniciación E1')).toBe(true); });
  it('no acepta HTML disfrazado de PDF', () => { expect(authorizationExtension('application/pdf', new TextEncoder().encode('<html>'))).toBeNull(); });
  it('acepta archivos PDF con cabecera válida', () => { expect(authorizationExtension('application/pdf', new TextEncoder().encode('%PDF-1.4'))).toBe('pdf'); });
  it('rechaza archivos de otro dossier y rutas manipuladas', () => {
    expect(dossierAuthorizationPath('abc-123', 'abc-123/def-456.pdf')).toBe(true);
    expect(dossierAuthorizationPath('abc-123', 'abc-124/def-456.pdf')).toBe(false);
    expect(dossierAuthorizationPath('abc-123', 'abc-123/../def-456.pdf')).toBe(false);
  });
});