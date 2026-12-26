import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Chat d'ajuda de la campanya NOUS CLIENTS.
 *
 * Protegeix que el chat segueixi sent en català, que no faci servir el número
 * de cobrament de Bizum (640 543 624) i que no es mostri al canal WhatsApp,
 * on el client ja parla directament amb nosaltres.
 */

const at = (relative: string) =>
  fileURLToPath(new URL(relative, import.meta.url));

const read = (relative: string) => readFileSync(at(relative), 'utf8');

describe('chat d’ajuda de la web general (NOUS CLIENTS)', () => {
  it('existeix i està muntat al layout', () => {
    expect(existsSync(at('../components/HelpChat.tsx'))).toBe(true);
    expect(read('../app/layout.tsx')).toContain('<HelpChat />');
  });

  it('és en català i ofereix preguntes freqüents', () => {
    const chat = read('../components/HelpChat.tsx');
    expect(chat).toContain('RESPOSTES RÀPIDES EN CATALÀ');
    expect(chat).toContain('Quant costa?');
    expect(chat).toContain('Com puc comprar?');
    expect(chat).toContain('CERTIFICAT');
    expect(chat).toContain('7,50 €');
    expect(chat).toContain('triar el transport');
  });

  it('no parla del transport fix de 5,50 € del canal WhatsApp', () => {
    const chat = read('../components/HelpChat.tsx');
    expect(chat).not.toContain('5,50 €');
    expect(chat).not.toContain('un sol cop');
  });

  it('explica que el QR imprès al certificat del correu obre l’experiència', () => {
    const chat = read('../components/HelpChat.tsx');
    expect(chat).toContain('Imprimeix el certificat');
    expect(chat).toContain('QR que hi surt imprès');
    expect(chat).toContain('experiència única');
    // Cap enllaç directe que salti el pas del certificat imprès.
    expect(chat).not.toContain("href: '/experiencia'");
  });

  it('no parla del pagament en mà (només del canal WhatsApp)', () => {
    const chat = read('../components/HelpChat.tsx');
    expect(chat).not.toContain('pagament en mà');
    expect(chat).not.toContain('en mà');
  });

  it('tots els textos dels blocs estan centrats', () => {
    const chat = read('../components/HelpChat.tsx');
    expect(chat).toContain("textAlign: 'center'");
    expect(chat).toContain("alignSelf: 'stretch'");
    expect(chat).toContain("justifyContent: 'center'");
  });

  it('el lliurament és genèric: a casa o recollida, sense esmentar canals', () => {
    const chat = read('../components/HelpChat.tsx');
    expect(chat).toContain('rebre-la a casa');
    expect(chat).toContain('recollir-la');
    expect(chat).not.toContain('cotxe');
    expect(chat).not.toContain('província de Barcelona');
    expect(chat).not.toContain('a la web s’envien a domicili');
  });

  it('diu t’enviem per correu (no et enviem)', () => {
    const chat = read('../components/HelpChat.tsx');
    expect(chat).toContain("t'enviem per correu");
    expect(chat).not.toContain('et enviem per correu');
    expect(read('../app/page.tsx')).toContain("t'enviem per correu");
    expect(read('../app/page.tsx')).not.toContain('et enviem per correu');
  });

  it('la recollida la indica el client (no un punt indicat)', () => {
    const chat = read('../components/HelpChat.tsx');
    expect(chat).toContain('al punt que tu ens indiquis');
    expect(chat).not.toContain('al punt que s’indiqui');
  });

  it('no fa servir cap mena de scroll (ni vertical ni horitzontal)', () => {
    const chat = read('../components/HelpChat.tsx');
    expect(chat).not.toContain('overflowY');
    expect(chat).not.toContain('overflowX');
    expect(chat).not.toContain('maxHeight');
    expect(chat).not.toContain('scrollIntoView');
    expect(chat).not.toContain('endRef');
    // El text llarg es trenca dins del recuadro: mai surt cap a la dreta.
    expect(chat).toContain("overflowWrap: 'anywhere'");
    expect(chat).toContain("boxSizing: 'border-box'");
  });

  it('no enllaça amb /compra ni /comprar: només web general i WhatsApp', () => {
    const chat = read('../components/HelpChat.tsx');
    expect(chat).not.toContain("href: '/compra'");
    expect(chat).not.toContain("href: '/comprar'");
    expect(chat).toContain("href: '/'");
  });

  it('fa servir el número de contacte, no el de cobrament de Bizum', () => {
    const chat = read('../components/HelpChat.tsx');
    expect(chat).toContain('640543626');
    expect(chat).not.toContain('640543624');
  });

  it('no es mostra al canal WhatsApp ni a les zones privades', () => {
    const chat = read('../components/HelpChat.tsx');
    expect(chat).toContain("/^\\/(ar|admin|whatsapp)(\\/|$)/");
  });

  it('no carrega scripts de tercers ni toca el checkout', () => {
    const chat = read('../components/HelpChat.tsx');
    expect(chat).not.toContain('api/checkout');
    expect(chat).not.toContain('<script');
    expect(chat).not.toContain('dangerouslySetInnerHTML');
  });

  it('el botó AJUDA és més gran i està centrat a la franja negra dreta', () => {
    const chat = read('../components/HelpChat.tsx');
    const css = read('../app/globals.css');

    // Ja no va a la cantonada (right: 16px), sinó alineat amb DUBTES i A+.
    expect(chat).toContain('className="help-chat-float"');
    expect(chat).toContain('className="help-chat-button"');
    expect(chat).not.toContain("right: '16px'");

    expect(css).toContain('.help-chat-float {');
    expect(css).toContain('.help-chat-button {');
    expect(css).toContain('clamp(36.125px, 9.775vw, 84px)');
    // Mides noves: 88 px a mòbil i 110 px a escriptori (abans 64 px).
    expect(css).toContain('width: 88px');
    expect(css).toContain('width: 110px');
    expect(css).not.toContain('width: 64px');
  });
});
