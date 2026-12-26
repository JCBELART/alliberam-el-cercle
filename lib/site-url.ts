/** URL pública canònica. Una sola font per a metadades, sitemap i robots. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://www.alliberamelcercle.digital'
).replace(/\/$/, '');

/** Canonical absolut d'una ruta interna (la portada sense barra final). */
export function canonicalUrl(path = '/'): string {
  if (path === '/' || path === '') return SITE_URL;
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}
