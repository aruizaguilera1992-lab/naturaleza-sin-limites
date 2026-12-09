/**
 * Dominio canónico único del sitio.
 *
 * Se usa en canonical, og:url, JSON-LD, sitemap y robots. No debe apuntar
 * nunca a dominios de preview (*.lovable.app / *.lovableproject.com):
 * esas URLs son entornos internos y no deben indexarse.
 */
export const SITE_URL = 'https://naturalezasinlimites.es';

/**
 * Logotipo principal. Se sirve como archivo del sitio (no desde el almacén
 * externo) porque en la vista previa las rutas del almacén devuelven HTML.
 */
export const LOGO_SRC = '/images/logo-naturaleza-sin-limites.webp';

/** Devuelve la URL absoluta canónica de una ruta interna. */
export function absoluteUrl(path = '/'): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

/** Imagen para compartir por defecto (1200x630). */
export const DEFAULT_OG_IMAGE = '/images/og-share.jpg';
