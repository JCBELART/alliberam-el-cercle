import { describe, expect, it } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Els correus fan servir el logotip com a URL HTTPS absoluta: els data URI
 * surten com a imatge rota a Gmail/iOS. El PNG ha de ser la versió lleugera
 * _email.png perquè el correu no creixi i alguns clients no el retallin.
 */

const at = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

describe('logotip dels correus (lleuger)', () => {
  const email = readFileSync(at('../lib/email.ts'), 'utf8');

  it('usa LOGO_NEGRE.png sobre fons fosc i no base64', () => {
    const calls = Array.from(email.matchAll(/emailLogoUrl\(\s*(?:'([^']+)')?\s*\)/g)).map(
      (match) => match[1] ?? '(per defecte)'
    );

    expect(calls.length).toBeGreaterThan(0);
    for (const file of calls) {
      if (file === '(per defecte)') continue;
      expect(file, `emailLogoUrl(${file}) no és vàlid`).toMatch(
        /^LOGO_NEGRE\.png$|^LOGO_(NEGRE|BLANC)_email\.png$/
      );
    }

    expect(email).toContain("fileName = 'LOGO_NEGRE_email.png'");
    expect(email).toContain('return `${siteUrl()}/${fileName}`;');
    expect(email).not.toContain('data:image/png;base64');
    expect(email).not.toContain("emailLogoUrl('LOGO_BLANC.png')");
    expect(email).not.toContain("emailLogoUrl('LOGO_BLANC_email.png')");
    expect(
      Array.from(email.matchAll(/emailLogoUrl\('LOGO_NEGRE\.png'\)/g)).length
    ).toBeGreaterThanOrEqual(4);
  });

  it('el correu del certificat porta el logotip incrustat amb CID i sense recuatre blanc', () => {
    const send = email.slice(
      email.indexOf('export async function sendOrderEmail'),
      email.indexOf('export async function sendInvoiceEmail')
    );

    // Outlook/Hotmail no mostren imatges remotes: sinó surt només l'alt text
    // "EL CERCLE" i falta la rodona. Amb CID la imatge viatja dins del correu.
    expect(send).toContain('src="cid:el-cercle-logo"');
    expect(send).toContain("contentId: 'el-cercle-logo'");
    expect(send).toContain("contentType: 'image/png'");
    expect(send).toContain("loadEmailLogoBuffer('LOGO_NEGRE_email.png')");
    expect(send).toContain("'<img src=\"cid:el-cercle-logo\"");
    expect(send).not.toContain('background-color:#ffffff;padding:8px 10px');
    expect(send).toContain('const isWhatsapp = order.paymentMethod === \'whatsapp\'');

    const logo = readFileSync(at('../public/LOGO_NEGRE_email.png'));
    expect(logo.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  });

  it('la AR sobre fons fosc també usa LOGO_NEGRE.png', () => {
    const ar = readFileSync(at('../app/ar/page.jsx'), 'utf8');
    expect(ar).toContain('src="/LOGO_NEGRE.png"');
    expect(ar).not.toContain('src="/LOGO_BLANC.png"');
  });

  it('les versions de correu pesen menys de 30 kB (18 kB en base64)', () => {
    for (const file of ['LOGO_NEGRE_email.png', 'LOGO_BLANC_email.png']) {
      const size = statSync(at(`../public/${file}`)).size;
      expect(size, file).toBeLessThan(30 * 1024);
      expect(size, file).toBeGreaterThan(2000);
    }
  });
});
