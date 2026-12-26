import type { MetadataRoute } from 'next';
import { SITE_URL } from '../lib/site-url';

// Data fixa: si cada desplegament canviés el lastmod de TOTES les URLs, Google
// tornaria a rastrejar-les sense que el contingut hagi canviat.
const LAST_MODIFIED = new Date('2026-11-24T00:00:00.000Z');

export default function sitemap(): MetadataRoute.Sitemap {
  // Només pàgines indexables. /whatsapp, /experiencia i /compartir són eines
  // internes amb `noindex`; /gracies és la confirmació de pagament (noindex i
  // bloquejada a robots.txt). Posar-les al sitemap genera errors a Search
  // Console. No borrar les pàgines: ho vigilen els tests.
  const pages: Array<{ path: string; priority: number; changeFrequency: 'daily' | 'weekly' | 'monthly' | 'yearly' }> = [
    { path: '/', priority: 1, changeFrequency: 'daily' },
    { path: '/colleccio', priority: 0.9, changeFrequency: 'weekly' },
    { path: '/empreses', priority: 0.85, changeFrequency: 'monthly' },
    { path: '/preguntes', priority: 0.7, changeFrequency: 'weekly' },
    { path: '/aviso-legal', priority: 0.3, changeFrequency: 'yearly' },
    { path: '/privacidad', priority: 0.3, changeFrequency: 'yearly' },
    { path: '/condiciones', priority: 0.3, changeFrequency: 'yearly' },
    { path: '/cookies', priority: 0.3, changeFrequency: 'yearly' },
    { path: '/desistimiento', priority: 0.3, changeFrequency: 'yearly' },
  ];

  return pages.map((page) => ({
    url: `${SITE_URL}${page.path}`,
    lastModified: LAST_MODIFIED,
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }));
}
