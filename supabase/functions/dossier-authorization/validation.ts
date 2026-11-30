export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export function supportsDossierAuthorization(content: { ferrata?: boolean; canyoning?: boolean; discipline?: string } | null, activity: string): boolean {
  if (content?.discipline) return ['ferratas', 'barranquismo', 'espeleologia', 'escalada'].includes(content.discipline);
  return content?.ferrata === true || content?.canyoning === true || /ferrata|barran|cañon|canyon|espeleo|cueva|escalada/i.test(activity);
}
export function authorizationExtension(type: string, bytes: Uint8Array): string | null {
  if (type === 'application/pdf' && String.fromCharCode(...bytes.slice(0, 5)) === '%PDF-') return 'pdf';
  if (type === 'image/jpeg' && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpg';
  if (type === 'image/png' && [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v)) return 'png';
  return null;
}
export function dossierAuthorizationPath(id: string, path: string): boolean {
  return path.startsWith(`${id}/`) && /^[a-f0-9-]+\/[a-f0-9-]+\.(pdf|jpg|png)$/.test(path);
}