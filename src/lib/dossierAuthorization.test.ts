import { describe, it, expect } from 'vitest';
import { authorizationExtension, dossierAuthorizationPath } from '../../supabase/functions/dossier-authorization/validation';
describe('autorizaciones privadas', () => {
  it('no acepta HTML disfrazado de PDF', () => { expect(authorizationExtension('application/pdf', new TextEncoder().encode('<html>'))).toBeNull(); });
  it('acepta archivos PDF con cabecera válida', () => { expect(authorizationExtension('application/pdf', new TextEncoder().encode('%PDF-1.4'))).toBe('pdf'); });
  it('rechaza archivos de otro dossier y rutas manipuladas', () => {
    expect(dossierAuthorizationPath('abc-123', 'abc-123/def-456.pdf')).toBe(true);
    expect(dossierAuthorizationPath('abc-123', 'abc-124/def-456.pdf')).toBe(false);
    expect(dossierAuthorizationPath('abc-123', 'abc-123/../def-456.pdf')).toBe(false);
  });
});