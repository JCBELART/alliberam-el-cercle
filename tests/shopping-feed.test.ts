import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));
const read = (relative: string) => readFileSync(at(relative), 'utf8');

describe('feed de Google Shopping (campaña nous clients)', () => {
  it('existeix i inclou els dos vins', () => {
    expect(existsSync(at('../public/feed.xml'))).toBe(true);
    const feed = read('../public/feed.xml');
    expect(feed).toContain('<g:id>elcercle-blanc</g:id>');
    expect(feed).toContain('<g:id>elcercle-negre</g:id>');
    expect(feed).toContain('Garnatxa Blanca');
    expect(feed).toContain('Garnatxa Negra');
  });

  it('porta els preus i la categoria correctes', () => {
    const feed = read('../public/feed.xml');
    expect(feed).toContain('<g:price>7.50 EUR</g:price>');
    expect(feed).toContain("7,50 € / ampolla + despeses d'enviament segons destinació");
    // El 5,50 € fix és només del canal WhatsApp, no de la web general.
    expect(feed).not.toContain('5.50 EUR');
    expect(feed).not.toContain('5,50 €');
    expect(feed).not.toContain('<g:shipping>');
    expect(feed).toContain('<g:google_product_category>421</g:google_product_category>');
    expect(feed).toContain('<g:identifier_exists>no</g:identifier_exists>');
  });

  it('apunta a la pagina de compra i no al canal de WhatsApp', () => {
    const feed = read('../public/feed.xml');
    expect(feed).toContain('<g:link>https://www.alliberamelcercle.digital/</g:link>');
    expect(feed).not.toContain('/whatsapp');
    expect(feed).toContain('<g:image_link>https://www.alliberamelcercle.digital/Botella_Fondo_Negro.jpg</g:image_link>');
  });

  it('inclou les sis etiquetes com a imatges addicionals de cada vi', () => {
    const feed = read('../public/feed.xml');
    const etiquetes = [
      'BARCELONA.jpg',
      'GIRONA.jpg',
      'LLEIDA.jpg',
      'SEGADORS.jpg',
      'TARRAGONA.jpg',
      'TAMBOLIRE_BRUC.jpg',
    ];
    for (const etiqueta of etiquetes) {
      expect(feed).toContain(
        `<g:additional_image_link>https://www.alliberamelcercle.digital/${etiqueta}</g:additional_image_link>`,
      );
    }
    // Dues imatges addicionals per producte, en total 12 (6 etiquetes x 2 vins).
    expect((feed.match(/<g:additional_image_link>/g) || []).length).toBe(12);
  });

  it('inclou l’avís de majors de 18 anys que exigeix Google', () => {
    expect(read('../public/feed.xml')).toContain('Venda només a majors de 18 anys');
  });

  it('no envia a URLs eliminades i explica el QR del certificat imprès', () => {
    const feed = read('../public/feed.xml');
    expect(feed).not.toContain('/compra');
    expect(feed).not.toContain('/comprar');
    expect(feed).toContain('imprimeix-lo i escaneja el codi QR imprès');
  });
});
