import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * La web general (portada, FAQ i condicions) NO pot anunciar un transport fix
 * de 5,50 €: les tarifes reals es trien a la plataforma segons destí.
 * El canal WhatsApp (/whatsapp) SÍ que manté els 5,50 € fixos, perquè és un
 * canal diferent amb lliurament propi. /compra i /comprar ja no existeixen.
 */

const at = (relative: string) =>
  fileURLToPath(new URL(relative, import.meta.url));

const read = (relative: string) => readFileSync(at(relative), 'utf8');

describe('preus de la web general', () => {
  it('la portada no anuncia 5,50 € fixos i parla de despeses segons destinació', () => {
    const home = read('../app/page.tsx');
    expect(home).not.toContain("5,50 € d'enviament");
    expect(home).toContain("despeses d'enviament segons destinació");
  });

  it('les preguntes freqüents no diuen 5,50 € per comanda', () => {
    const faq = read('../app/preguntes/page.tsx');
    expect(faq).not.toContain('5,50 € per comanda');
    expect(faq).toContain("despeses d'enviament depenen del destí");
  });

  it('les condicions no diuen 5,50 € per comanda', () => {
    const terms = read('../app/condiciones/page.tsx');
    expect(terms).not.toContain('5,50 € per comanda');
  });

  it('el canal WhatsApp conserva els seus 5,50 € fixos', () => {
    expect(read('../app/whatsapp/page.tsx')).toContain('5,50');
    expect(read('../app/whatsapp/layout.tsx')).toContain('5,50');
  });
});
