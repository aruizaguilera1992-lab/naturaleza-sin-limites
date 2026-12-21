/** Only advertise language alternatives that actually exist. */
export const languagePages = [
  { es: '/', en: '/en', label: 'Home' },
  { es: '/barranquismo', en: '/en/canyoning', label: 'Canyoning' },
  { es: '/vias-ferratas', en: '/en/via-ferratas', label: 'Via ferrata' },
  { es: '/espeleologia', en: '/en/caving', label: 'Caving' },
  { es: '/contacto', en: '/en/contact', label: 'Contact' },
] as const;

export function languagePair(path: string) {
  const normalized = path.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  return languagePages.find((page) => page.es === normalized || page.en === normalized);
}

export function isEnglishPath(path: string) {
  return path === '/en' || path.startsWith('/en/');
}