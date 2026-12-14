import type { PaymentEnvironment } from './bookingPayments';
const PROJECT = 'e8067521-0f87-494a-b789-e89c9f7b9922';
export function collectionBaseUrl(origin: string, environment: PaymentEnvironment) {
  if (environment === 'live') return 'https://naturalezasinlimites.es';
  const url = new URL(origin);
  if (url.protocol === 'https:' && (new RegExp(`^id-preview(?:-\\d+)?--${PROJECT}\\.lovable\\.app$`).test(url.hostname) || url.hostname === `${PROJECT}.lovableproject.com`)) return url.origin;
  // Local preview must never produce a localhost QR that a phone cannot open.
  if (['localhost','127.0.0.1'].includes(url.hostname)) return `https://id-preview-3--${PROJECT}.lovable.app`;
  throw Error('El entorno de pruebas necesita la dirección de vista previa de este proyecto.');
}
export function parseReceivedCents(value: string) {
  if (!/^\d{1,5}([.,]\d{1,2})?$/.test(value.trim())) return null;
  const [euros, decimals = ''] = value.trim().replace(',','.').split('.');
  const cents = Number(euros) * 100 + Number(decimals.padEnd(2,'0'));
  return cents > 0 && cents <= 2000000 ? cents : null;
}
