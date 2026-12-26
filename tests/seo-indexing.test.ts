import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * Regressió d'indexació: el canonical del layout arrel s'hereta a TOTES les
 * rutes, de manera que qualsevol pàgina sense canonical propi es comparava
 * amb la portada. A més, /experiencia i /compartir eren noindex alhora que
 * aparecien al sitemap.
 */
function read(path: string): string {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
}

describe('indexació i canonicals', () => {
  it('totes les pàgines indexables tenen canonical propi', () => {
    const indexablePages: Array<[string, string]> = [
      ['app/cookies/page.tsx', '/cookies'],
      ['app/aviso-legal/page.tsx', '/aviso-legal'],
      ['app/desistimiento/page.tsx', '/desistimiento'],
      ['app/condiciones/page.tsx', '/condiciones'],
      ['app/privacidad/page.tsx', '/privacidad'],
      ['app/preguntes/page.tsx', '/preguntes'],
      ['app/whatsapp/layout.tsx', '/whatsapp'],
      ['app/experiencia/layout.tsx', '/experiencia'],
      ['app/compartir/layout.tsx', '/compartir'],
      ['app/gracies/layout.tsx', '/gracies'],
    ];

    for (const [file, path] of indexablePages) {
      const source = read(file);
      expect(source, `${file} ha de definir el seu canonical`).toMatch(/alternates:\s*\{\s*canonical:/);
      expect(source).toContain(path);
    }
  });

  it('el canonical no apunta a la portada des d’una ruta secundària', () => {
    for (const file of [
      'app/cookies/page.tsx',
      'app/aviso-legal/page.tsx',
      'app/desistimiento/page.tsx',
      'app/condiciones/page.tsx',
      'app/privacidad/page.tsx',
    ]) {
      const source = read(file);
      expect(source).not.toContain("canonical: `${SITE_URL}`");
      expect(source).toContain('canonicalUrl(');
    }
  });

  it('el sitemap no inclou pàgines noindex ni la de gràcies', () => {
    const sitemap = read('app/sitemap.ts');
    for (const path of ['/experiencia', '/compartir', '/whatsapp', '/gracies', '/admin', '/ar']) {
      expect(sitemap).not.toContain(`path: '${path}'`);
    }
    for (const path of ['/', '/preguntes', '/aviso-legal', '/privacidad', '/condiciones', '/cookies', '/desistimiento']) {
      expect(sitemap).toContain(`path: '${path}'`);
    }
  });

  it('la data del sitemap és estable entre desplegaments', () => {
    const sitemap = read('app/sitemap.ts');
    expect(sitemap).not.toContain('new Date()');
    expect(sitemap).toContain('LAST_MODIFIED');
  });

  it('robots i sitemap comparteixen la mateixa URL base', () => {
    expect(read('app/robots.ts')).toContain("from '../lib/site-url'");
    expect(read('app/sitemap.ts')).toContain("from '../lib/site-url'");
    expect(read('app/layout.tsx')).toContain("from '../lib/site-url'");
  });
});
