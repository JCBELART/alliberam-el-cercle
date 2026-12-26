import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));
const read = (relative: string) => readFileSync(at(relative), 'utf8');

describe('pàgina de preguntes freqüents (campaña nous clients)', () => {
  it('la pàgina existeix i porta dades estructurades FAQPage', () => {
    expect(existsSync(at('../app/preguntes/page.tsx'))).toBe(true);
    const page = read('../app/preguntes/page.tsx');
    expect(page).toContain("'@type': 'FAQPage'");
    expect(page).toContain("'@type': 'Question'");
    expect(page).toContain("'@type': 'Answer'");
    expect(page).toContain('application/ld+json');
  });

  it('parla del que de veritat pregunta el nostre públic', () => {
    const page = read('../app/preguntes/page.tsx');
    expect(page).toContain('Què és EL CERCLE?');
    expect(page).toContain('certificat');
    expect(page).toContain('realitat augmentada');
    expect(page).toContain('500 ampolles');
    expect(page).toContain('Quan s’esgota, s’inicia automàticament una nova tirada de 500 ampolles amb una numeració nova des de 001.');
  });

  it('és indexable i està enllaçada des del peu i el sitemap', () => {
    const page = read('../app/preguntes/page.tsx');
    expect(page).toContain('robots: { index: true, follow: true }');
    expect(read('../app/sitemap.ts')).toContain("path: '/preguntes'");
    expect(read('../components/SiteFooter.tsx')).toContain("href: '/preguntes'");
  });

  it('no toca el canal de WhatsApp ni el enlace de compra', () => {
    expect(read('../app/whatsapp/layout.tsx')).toContain('robots: { index: false, follow: false }');
    expect(read('../app/preguntes/page.tsx')).toContain('href="/"');
  });
});
