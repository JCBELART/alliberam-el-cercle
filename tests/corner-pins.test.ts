import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * El cercle DUBTES i el botó A+ LLETRA GRAN viuen a la cantonada dreta de la
 * portada. Ja han desaparegut una vegada (el contingut els tapava perquè el
 * botó tenia z-index automàtic) i una altra se n'ha pintat un de duplicat.
 *
 * Aquest test no mira el navegador: llegeix el codi i falla si algú trenca
 * alguna de les condicions que els fan visibles.
 */

const at = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));
const read = (relative: string) => readFileSync(at(relative), 'utf8');

const css = read('../app/globals.css');
const toggleSource = read('../components/EasyModeToggle.tsx');
const layout = read('../app/layout.tsx');
const home = read('../app/page.tsx');

describe('cercle DUBTES i botó A+ (cantonada dreta)', () => {
  it('hi ha un sol botó A+ a tota la portada', () => {
    // Es pinta des del layout, una sola vegada: si la portada en pintés un
    // altre, n'hi hauria dos de superposats.
    expect(layout.match(/<EasyModeToggle\s*\/>/g) ?? []).toHaveLength(1);
    expect(home).not.toContain('<EasyModeToggle');
    expect(layout).toContain("import EasyModeToggle from '../components/EasyModeToggle'");
  });

  it('el botó i el cercle comparteixen el mateix z-index (950)', () => {
    expect(toggleSource).toContain('zIndex: 950');

    // Regla comuna dels dos elements quan van en el flux de la pàgina.
    const block = css.match(/\.dubtes-badge-flow,\s*\.easy-toggle-flow\s*\{([^}]*)\}/);
    expect(block, 'falta la regla .dubtes-badge-flow, .easy-toggle-flow').not.toBeNull();
    expect(block![1]).toContain('position: absolute !important;');
    expect(block![1]).toContain('z-index: 950 !important;');
  });

  it('el cercle també porta z-index 950 per si sol', () => {
    const badge = css.match(/\.dubtes-badge\s*\{([^}]*)\}/);
    expect(badge).not.toBeNull();
    expect(badge![1]).toContain('z-index: 950');
  });

  it("l'etiqueta del botó és A+ / LLETRA GRAN", () => {
    expect(toggleSource).toContain("'A+'");
    expect(toggleSource).toContain("'LLETRA GRAN'");
    expect(toggleSource).toContain("'LLETRA NORMAL'");
  });

  it('el botó fa com a mínim 44 px d\'alt en mòbil (objectiu tàctil)', () => {
    // El valor antic (39,6 px) no ha de tornar.
    expect(css).not.toMatch(/min-height:\s*39\.6px/);

    // Hi ha d'haver un bloc de mòbil amb la regla del botó a 44 px.
    const mobileBlocks = Array.from(
      css.matchAll(/@media \(max-width: 767\.99px\)\s*\{([\s\S]*?)\n\}/g)
    ).map((match) => match[1]);
    const toggleRule = mobileBlocks
      .map((block) => block.match(/\.easy-toggle\s*\{([^}]*)\}/))
      .find((rule) => rule !== null);

    expect(toggleRule, 'falta la regla .easy-toggle al bloc de mòbil').toBeTruthy();
    expect(toggleRule![1]).toContain('min-height: 44px !important;');
  });

  it('no apareix a /ar ni a /admin', () => {
    expect(toggleSource).toContain("pathname.startsWith('/ar')");
    expect(toggleSource).toContain("pathname.startsWith('/admin')");
  });
});
