import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * L'experiència ONLY s'assoleix imprimint el certificat que arriba per correu.
 * Cap text de la web general pot dir que el QR de l'ampolla obre l'experiència
 * directament, ni fer servir l'expressió prohibida "VIURE EXPERIÈNCIA".
 */

const at = (relative: string) =>
  fileURLToPath(new URL(relative, import.meta.url));

const read = (relative: string) => readFileSync(at(relative), 'utf8');

describe('text del certificat i el QR', () => {
  it('la portada explica que el QR és al certificat imprès', () => {
    const home = read('../app/page.tsx');
    expect(home).toContain('Imprimeix el certificat');
    expect(home).toContain('codi QR imprès');
    expect(home).not.toContain('un codi QR exclusiu que desplega');
  });

  it('les preguntes freqüents expliquen el QR del certificat imprès', () => {
    const faq = read('../app/preguntes/page.tsx');
    expect(faq).toContain('codi QR');
    expect(faq).toContain("Imprimeix el certificat que t'hem enviat");
  });

  it('el chat no enllaça directament amb l’experiència', () => {
    const chat = read('../components/HelpChat.tsx');
    expect(chat).not.toContain("href: '/experiencia'");
  });

  it('la pàgina de gràcies no permet saltar-se el certificat imprès', () => {
    const gracies = read('../app/gracies/page.tsx');
    expect(gracies).not.toContain('/experiencia?token=');
    expect(gracies).not.toContain("Obri l'experiència");
    expect(gracies).not.toContain('Obri l&apos;experiència');
    expect(gracies).toContain('Descarregar certificat per imprimir');
    expect(gracies).toContain('codi QR imprès');
  });
});
