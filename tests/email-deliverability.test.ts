import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * El certificat ha d'arribar a la caixa d'entrada, no a correu brossa.
 * L'autenticació (DKIM de Resend, SPF del subdomini de retorn i DMARC) està
 * verificada al DNS; aquest test vigila que el codi no la trenqui i que el
 * missatge porti les cabeceres i el text pla que els filtres valoren.
 */

const at = (relative: string) =>
  fileURLToPath(new URL(relative, import.meta.url));
const email = readFileSync(at('../lib/email.ts'), 'utf8');

describe('lliurabilitat del correu del certificat', () => {
  it('envia el certificat amb remitent verificat i resposta al buzó real', () => {
    const send = email.slice(
      email.indexOf('export async function sendOrderEmail'),
      email.indexOf('export async function sendInvoiceEmail')
    );
    expect(send).toContain('from: emailFrom()');
    expect(send).toContain('replyTo: contactEmail()');
    const retiredMailbox = ['hola', 'alliberamelcercle.digital'].join('@');
    expect(send).not.toContain(retiredMailbox);
    expect(send).toContain('text: plainText');
  });

  it('porta cabeceres anti-spam i un assumpte que identifica el certificat', () => {
    const send = email.slice(
      email.indexOf('export async function sendOrderEmail'),
      email.indexOf('export async function sendInvoiceEmail')
    );
    expect(send).toContain("'X-Entity-Ref-ID': order.id");
    expect(send).toContain("'X-Auto-Response-Suppress': 'All'");
    // Mayúsculas en el asunto son un disparador clásico de spam: se usa
    // mayúscula solo en la primera letra y se mantiene "autenticitat".
    expect(send).toContain("subject: certificate ? `El Cercle · Certificat d'autenticitat de ${firstName}` : `El Cercle · Confirmació de comanda ${order.id}`,");
    expect(send).not.toContain("subject: `El Cercle · CERTIFICAT D'AUTENTICITAT");
  });

  it('adjunta el certificat PDF i mai la factura al canal /whatsapp', () => {
    expect(email).toContain("filename: `Certificat_El_Cercle_${order.id}.pdf`");
    expect(email).not.toContain('DESCARGA EL CERTIFICAT PDF');
    expect(email).not.toContain('/api/certificate?token=');
    expect(email).toContain("order.paymentMethod !== 'whatsapp'");
    expect(email).toContain('if (invoice && !isWhatsapp) {');
    // La web general conserva la factura; el canal /whatsapp no rep res més.
    expect(email).toContain("filename: `Factura_El_Cercle_${order.id}.pdf`");
  });
});
