import 'server-only';

import fs from 'fs';
import path from 'path';
import { Resend } from 'resend';
import { generateDiplomaBuffer } from './generateDiploma';
import { generateInvoicePDF, type InvoiceDetails } from './generateInvoice';
import { contactEmail, emailFrom } from './email-from';
import { ensureInvoiceNumber } from './invoice-numbering';
import { getLabel, LABELS } from './labels';
import { BOTTLE_PRICE_CENTS, formatEuros } from './pricing';
import type { Order } from './types';

function siteUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL ||
    'https://www.alliberamelcercle.digital'
  ).replace(/\/$/, '');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/**
 * Logo como URL HTTPS absoluta. Las imágenes incrustadas en base64 son
 * bloqueadas por Gmail/iOS y salen como imagen rota; una URL pública del
 * mismo PNG pequeño se muestra siempre. No cambia la web, solo los correos.
 */
function emailLogoUrl(fileName = 'LOGO_NEGRE_email.png'): string {
  return `${siteUrl()}/${fileName}`;
}

/**
 * Logotip negre amb rodona incrustat amb CID al correu del certificat.
 * Outlook/Hotmail bloquegen les imatges remotes i només mostren l'alt ("El
 * Cercle"): amb un adjunt inline `cid:` la rodona es veu sempre, sobre fons
 * blanc i sense dependre del client de correu.
 */
function loadEmailLogoBuffer(fileName = 'LOGO_NEGRE_email.png'): Buffer {
  return fs.readFileSync(path.join(process.cwd(), 'public', fileName));
}

function invoiceDetailsFromOrder(order: Order): InvoiceDetails {
  const invoice = order.invoice;
  return {
    orderId: order.id,
    invoiceNumber: order.invoiceNumber,
    customerName: order.customer.name,
    customerEmail: order.customer.email,
    customerPhone: order.customer.phone,
    customerAddress: order.customer.address,
    customerCity: order.customer.city,
    customerPostalCode: order.customer.postalCode,
    companyName: invoice?.name,
    companyNif: invoice?.taxId,
    companyAddress: invoice?.address,
    companyCity: invoice?.city,
    companyPostalCode: invoice?.postalCode,
    amount: order.total / 100,
    subtotal: order.subtotal / 100,
    shipping: order.shipping / 100,
    paymentMethod: order.paymentMethod,
    date: order.paidAt || order.createdAt,
    items: order.items.map((item) => ({
      serial: item.serial,
      labelName: item.labelName,
      wineType: item.wineType,
      quantity: 1,
      amount: BOTTLE_PRICE_CENTS / 100,
    })),
  };
}

export async function buildInvoicePdf(order: Order): Promise<Buffer> {
  // El número fiscal s'assigna just abans d'emetre el PDF i queda desat al
  // pedido. Així la numeració és correlativa i el reenviament reutilitza el
  // mateix número.
  const invoiced = await ensureInvoiceNumber(order);
  return Buffer.from(await generateInvoicePDF(invoiceDetailsFromOrder(invoiced)));
}

/**
 * Genera el PDF de la factura rectificativa d'un reembossament. L'import és
 * negatiu (devolució) i el document referencia la factura original.
 */
export async function buildCreditNotePdf(order: Order, refundCents: number): Promise<Buffer> {
  const details = invoiceDetailsFromOrder(order);
  return Buffer.from(
    await generateInvoicePDF({
      ...details,
      invoiceNumber: order.creditNoteNumber,
      isCreditNote: true,
      rectifiesInvoiceNumber: order.invoiceNumber,
      amount: -Math.abs(refundCents) / 100,
      subtotal: -Math.abs(refundCents) / 100,
      shipping: 0,
      date: order.creditNoteIssuedAt || new Date().toISOString(),
    })
  );
}

export function qualifiesForCertificate(order: Order): boolean {
  const total = Object.values(order.quantities || {}).reduce((a, b) => a + (Number(b) || 0), 0);
  return total >= 6;
}

export async function buildOrderPdfs(order: Order): Promise<{
  certificate: Buffer | null;
  invoice: Buffer | null;
}> {
  const includeCertificate = qualifiesForCertificate(order);
  // El QR del diploma porta DIRECTAMENT a l'experiència AR.
  const certificate = includeCertificate
    ? await generateDiplomaBuffer({
        buyerName: order.personalizedName || order.customer.name,
        orderNumber: order.id,
        dateStr: formatDate(order.paidAt || order.createdAt),
        bottles: order.items.map((item) => ({
          label: item.labelName,
          wineType: item.wineType,
          serial: item.serial,
          batch: item.batch,
          token: item.token,
        })),
        qrUrl: `${siteUrl()}/ar`,
        batchSize: 500,
      })
    : null;

  let invoice: Buffer | null = null;
  // El canal /whatsapp no recibe factura: el cliente quiere SOLO la comanda y
  // el certificado. La web general conserva la factura cuando se solicita.
  if (order.invoice && order.paymentMethod !== 'whatsapp') {
    invoice = await buildInvoicePdf(order);
  }

  return { certificate, invoice };
}

export async function sendOrderEmail(order: Order): Promise<{ id?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error('Falta RESEND_API_KEY.');

  const resend = new Resend(apiKey);
  const isWhatsapp = order.paymentMethod === 'whatsapp';
  const includeCertificate = qualifiesForCertificate(order);
  // El certificat s'adjunta només a partir de 6 ampolles.
  // Al canal /whatsapp NO s'hi afegeix cap factura.
  const { certificate, invoice } = await buildOrderPdfs(order);
  const firstName = order.customer.name.split(' ')[0] || order.customer.name;
  // Els pedidos de WhatsApp es paguen en mà: encara no s'ha cobrat res.
  // La web general (Stripe) conserva "Total pagat" exactament com abans.
  const paymentLabel = isWhatsapp ? 'Total a pagar en mà' : 'Total pagat';
  // El logotip amb lletres blanques viatja incrustat amb CID i sense cap
  // recuatre blanc: sobre el fons fosc del correu es veu directament, també
  // a Outlook/Hotmail i a iPhone sense dependre d'imatges remotes.
  // La web general (Stripe) conserva el seu correu exactament com abans.
  const logoHtml = isWhatsapp
    ? '<img src="cid:el-cercle-logo" alt="EL CERCLE" style="width:150px;height:auto;display:block;margin:0 auto 10px auto;" />'
    : '<h1 style="color: #d4af37; font-size: 22px; letter-spacing: 3px; margin: 0; font-weight: 300;">EL CERCLE</h1>';
  // El PDF va adjunt: no cal cap botó ni enllaç de descàrrega.
  // Text d'introducció segons el nombre d'ampolles: 1-5 o 6+.
  const bottleCount = Object.values(order.quantities || {}).reduce((a, b) => a + (Number(b) || 0), 0) || order.items.length;
  const introText =
    bottleCount >= 6
      ? 'Gràcies per formar part d’aquesta edició limitada. Cada ampolla duu el teu nom i un número de col·lecció únic. Adjunt trobaràs el CERTIFICAT OFICIAL DE PROPIETAT en PDF amb el codi QR que t’obre una experiència de REALITAT AUGMENTADA única creada per a tu. Disfruta-la!'
      : 'Gràcies per formar part d’aquesta edició limitada. Cada ampolla duu un número de col·lecció únic. Hem registrat la teva comanda correctament.';
  // L'accés a l'experiència va pel QR del certificat: al correu no hi ha botó.
  const bottleRows = order.items
    .map(
      (item) => `
        <tr>
          <td style="padding: 7px 0; border-bottom: 1px solid #2b2b2b; color: #d4af37; font-weight: bold; text-align: left;">
            Nº ${String(item.serial).padStart(3, '0')}
          </td>
          <td style="padding: 7px 0; border-bottom: 1px solid #2b2b2b; color: #eeeeee; text-align: left;">
            ${escapeHtml(item.labelName)}
          </td>
          <td style="padding: 7px 0; border-bottom: 1px solid #2b2b2b; color: #bbbbbb; text-align: right;">
            ${item.wineType === 'NEGRE' ? 'VI NEGRE' : 'VI BLANC'}
          </td>
        </tr>`
    )
    .join('');

  const html = `
    <div style="background-color: #111111; padding: 40px 20px; font-family: 'Helvetica Neue', Arial, sans-serif; color: #f5f5f5; text-align: center;">
      <div style="max-width: 620px; margin: 0 auto; background-color: #1c1c1c; border: 1px solid #333333; border-radius: 10px; overflow: hidden; padding: 40px 32px; text-align: center;">
        <div style="margin-bottom: 28px; text-align: center;">
          ${logoHtml}
          <p style="color: #888888; font-size: 11px; letter-spacing: 2px; margin-top: 5px; text-transform: uppercase;">EDICIÓ COMMEMORATIVA I LIMITADA 2026</p>
        </div>

        <div style="font-size: 15px; line-height: 1.65; color: #cccccc; text-align: center;">
          <p style="margin-bottom: 18px;">Benvolgut/da <strong style="color: #ffffff;">${escapeHtml(order.customer.name)}</strong>,</p>
          <p style="margin-bottom: 18px;">
            ${introText}
          </p>

          <div style="background-color: #262626; border: 1px solid #333333; padding: 16px 20px; margin: 24px auto; border-radius: 6px; text-align: center; width: 90%;">
            <p style="margin: 0; color: #ffffff; font-size: 14px;"><strong>Referència de comanda:</strong> ${escapeHtml(order.id)}</p>
            <p style="margin: 8px 0 0 0; color: #d4af37; font-size: 13px;">A partir de la compra de 6 ampolles o més, el client rebrà per mail el CERTIFICAT OFICIAL DE PROPIETAT en PDF (amb el codi QR de l’experiència de REALITAT AUGMENTADA) i a més, personalitzem la contraetiqueta amb el nom que indiquis.${!isWhatsapp && invoice ? ' També adjuntem la factura sol·licitada.' : ''}</p>
          </div>

          <table style="width: 100%; border-collapse: collapse; margin: 22px 0 8px 0; font-size: 13px;">
            <thead>
              <tr>
                <th style="padding: 0 0 8px 0; color: #888888; font-size: 10px; text-align: left; letter-spacing: 1px;">Nº</th>
                <th style="padding: 0 0 8px 0; color: #888888; font-size: 10px; text-align: left; letter-spacing: 1px;">ETIQUETA</th>
                <th style="padding: 0 0 8px 0; color: #888888; font-size: 10px; text-align: right; letter-spacing: 1px;">VI</th>
              </tr>
            </thead>
            <tbody>${bottleRows}</tbody>
          </table>

          <p style="margin: 18px 0 0 0; color: #aaaaaa; font-size: 13px;">
            ${paymentLabel}: <strong style="color: #ffffff;">${formatEuros(order.total)}</strong>
          </p>

        </div>

        <div style="border-top: 1px solid #333333; padding-top: 20px; margin-top: 10px; text-align: center;">
          <p style="margin: 0; font-size: 13px; color: #888888;">Cordialment,</p>
          <p style="margin: 5px 0 5px 0; font-size: 14px; color: #d4af37; font-weight: bold;">L'equip d'EL CERCLE</p>
          <p style="margin: 15px 0 5px 0; font-size: 14px; color: #ffffff; font-weight: bold;">JOAN CARLES BELTRÁN ARTOLA</p>
          <p style="margin: 0; font-size: 13px; color: #aaaaaa;">Tel: 640 543 626</p>
          <p style="margin: 3px 0 0 0; font-size: 13px; color: #aaaaaa;">joancarlesdisseny@hotmail.com</p>
        </div>

        <div style="border-top: 1px solid #222222; padding-top: 18px; margin-top: 24px; text-align: center;">
          <p style="margin: 0; font-size: 10px; color: #666666; line-height: 1.5;">
            Aquest correu electrònic i els seus fitxers adjunts són confidencials i dirigits exclusivament al seu destinatari. Si l’heu rebut per error, notifiqueu-ho immediatament al remitent i elimineu-lo del vostre sistema.<br>
            Compliment de la normativa de protecció de dades (RGPD). Podeu exercir els vostres drets d’accés, rectificació i supressió contactant amb nosaltres.<br>
            Consum responsable. Venda exclusiva a persones majors de 18 anys.<br>
            &copy; 2026 EL CERCLE. Tots els drets reservats.
          </p>
        </div>
      </div>
    </div>
  `;

  const attachments: Array<{
    filename: string;
    content: Buffer;
    contentType?: string;
    contentId?: string;
  }> = [];
  if (certificate) {
    attachments.push({
      filename: `Certificat_El_Cercle_${order.id}.pdf`,
      content: certificate,
    });
  }
  if (isWhatsapp) {
    // Imatge inline: no és un fitxer que el client hagi de descarregar.
    attachments.push({
      filename: 'logo.png',
      content: loadEmailLogoBuffer('LOGO_NEGRE_email.png'),
      contentType: 'image/png',
      contentId: 'el-cercle-logo',
    });
  }
  if (invoice && !isWhatsapp) {
    attachments.push({
      filename: `Factura_El_Cercle_${order.id}.pdf`,
      content: invoice,
    });
  }

  // Versió en text pla: els filtres antispam la valoren i alguns clients la mostren.
  const plainText = [
    `Hola ${order.customer.name},`,
    '',
    introText,
    '',
    `Referència de comanda: ${order.id}`,
    '',
    ...order.items.map(
      (item) =>
        `Nº ${String(item.serial).padStart(3, '0')} · ${item.labelName} · ${
          item.wineType === 'NEGRE' ? 'VI NEGRE' : 'VI BLANC'
        }`
    ),
    '',
    `${paymentLabel}: ${formatEuros(order.total)}`,
    'A partir de la compra de 6 ampolles o més, el client rebrà per mail el CERTIFICAT OFICIAL DE PROPIETAT en PDF (amb el codi QR de l’experiència de REALITAT AUGMENTADA) i a més, personalitzem la contraetiqueta amb el nom que indiquis.',
    ...(isWhatsapp ? [] : [invoice ? 'La factura també s’adjunta perquè l’has sol·licitada.' : 'La factura no s’ha sol·licitat.']),
    '',
    'Cordialment,',
    "L'equip d'EL CERCLE",
    'JOAN CARLES BELTRÁN ARTOLA',
    'Tel: 640 543 626',
    'joancarlesdisseny@hotmail.com',
  ].join('\n');

  const result = await resend.emails.send({
    from: emailFrom(),
    to: [order.customer.email],
    replyTo: contactEmail(),
    subject: certificate ? `El Cercle · Certificat d'autenticitat de ${firstName}` : `El Cercle · Confirmació de comanda ${order.id}`,
    html,
    text: plainText,
    attachments,
    // Cabeceres que els filtres antispam penalitzen si falten: X-Entity-Ref-ID
    // identifica el missatge com a transaccional únic i evita que el classifiquin
    // com a correu massiu; X-Auto-Response-Suppress evita respostes automàtiques
    // que generen fils buits i fan sospitosos els missatges següents.
    headers: {
      'X-Entity-Ref-ID': order.id,
      'X-Auto-Response-Suppress': 'All',
      'List-Unsubscribe': `<mailto:${contactEmail()}?subject=Baixa%20de%20comunicacions>`,
    },
  });

  if (result.error) {
    throw new Error(result.error.message || 'Resend ha rebutjat l’enviament.');
  }

  return { id: result.data?.id };
}

/**
 * Envía únicamente la factura (sin el certificado) en el momento en que se
 * registra un pedido de WhatsApp. El cliente recibe el PDF al instante.
 */
export async function sendInvoiceEmail(order: Order): Promise<{ id?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error('Falta RESEND_API_KEY.');

  const resend = new Resend(apiKey);
  const invoice = await buildInvoicePdf(order);
  const logoUrl = emailLogoUrl('LOGO_NEGRE.png');
  const firstName = order.customer.name.split(' ')[0] || order.customer.name;
  const paymentText =
    order.paymentMethod === 'whatsapp'
      ? 'Pagament en mà a la entrega de la comanda.'
      : order.paymentMethod === 'bizum'
        ? 'Pagament per Bizum.'
        : 'Pagament amb targeta.';

  const html = `
    <div style="background-color: #0d0d0d; padding: 40px 20px; font-family: 'Helvetica Neue', Arial, sans-serif; color: #f5f5f5; text-align: center;">
      <div style="max-width: 620px; margin: 0 auto; background-color: #1c1c1c; border: 1px solid #333333; border-radius: 12px; overflow: hidden; padding: 40px 32px; text-align: center;">

        <div style="margin-bottom: 28px; text-align: center;">
          ${logoUrl ? `<img src="${logoUrl}" alt="El Cercle" style="width: 150px; height: auto; display: block; margin: 0 auto 16px auto;" />` : ''}
          <h1 style="color: #d4af37; font-size: 21px; letter-spacing: 4px; margin: 0; font-weight: 300;">LA TEVA FACTURA</h1>
          <p style="color: #888888; font-size: 10px; letter-spacing: 2px; margin-top: 8px; text-transform: uppercase;">EL CERCLE 2026</p>
        </div>

        <div style="font-size: 15px; line-height: 1.65; color: #cccccc; text-align: center;">
          <p style="margin-bottom: 18px;">Hola <strong style="color: #ffffff;">${escapeHtml(firstName)}</strong>,</p>
          <p style="margin-bottom: 18px;">
            Gràcies per la teva comanda. Adjunt trobaràs la factura en format PDF amb les teves dades.
          </p>

          <div style="background-color: #262626; border: 1px solid #333333; padding: 18px 20px; margin: 24px auto; border-radius: 8px; text-align: center; width: 90%;">
            <p style="margin: 0; color: #ffffff; font-size: 14px;"><strong>Referència de comanda:</strong> ${escapeHtml(order.id)}</p>
            <p style="margin: 8px 0 0 0; color: #d4af37; font-size: 15px;"><strong>Total: ${formatEuros(order.total)}</strong></p>
            <p style="margin: 8px 0 0 0; color: #aaaaaa; font-size: 12px;">${paymentText}</p>
          </div>

          <p style="margin: 18px 0 10px 0; color: #aaaaaa; font-size: 13px; line-height: 1.6;">
            Si necessites qualsevol aclariment o vols modificar les dades de la factura, respon a aquest correu o truca'ns al 640 543 626.
          </p>

          <p style="margin: 18px 0 30px 0; color: #999999; font-size: 12px; line-height: 1.5;">
            A partir de la compra de 6 ampolles o més, el client rebrà per mail el CERTIFICAT OFICIAL DE PROPIETAT en PDF (amb el codi QR de l’experiència de REALITAT AUGMENTADA) i a més, personalitzem la contraetiqueta amb el nom que indiquis.
          </p>
        </div>

        <div style="border-top: 1px solid #333333; padding-top: 20px; margin-top: 10px; text-align: center;">
          <p style="margin: 0; font-size: 13px; color: #888888;">Cordialment,</p>
          <p style="margin: 5px 0 5px 0; font-size: 14px; color: #d4af37; font-weight: bold;">L'equip d'EL CERCLE</p>
          <p style="margin: 15px 0 5px 0; font-size: 14px; color: #ffffff; font-weight: bold;">JOAN CARLES BELTRÁN ARTOLA</p>
          <p style="margin: 0; font-size: 13px; color: #aaaaaa;">Tel: 640 543 626</p>
          <p style="margin: 3px 0 0 0; font-size: 13px; color: #aaaaaa;">${contactEmail()}</p>
        </div>

        <div style="border-top: 1px solid #222222; padding-top: 18px; margin-top: 24px; text-align: center;">
          <p style="margin: 0; font-size: 10px; color: #666666; line-height: 1.5;">
            Aquest correu electrònic i els seus fitxers adjunts són confidencials i dirigits exclusivament al seu destinatari. Si l'heu rebut per error, notifiqueu-ho immediatament al remitent i elimineu-lo del vostre sistema.<br>
            Compliment de la normativa de protecció de dades (RGPD). Podeu exercir els vostres drets d'accés, rectificació i supressió contactant amb nosaltres.<br>
            Consum responsable. Venda exclusiva a persones majors de 18 anys.<br>
            &copy; 2026 EL CERCLE. Tots els drets reservats.
          </p>
        </div>
      </div>
    </div>
  `;

  const result = await resend.emails.send({
    from: emailFrom(),
    to: [order.customer.email],
    replyTo: contactEmail(),
    subject: `El Cercle · Factura de la teva comanda ${order.id}`,
    html,
    attachments: [
      {
        filename: `Factura_El_Cercle_${order.id}.pdf`,
        content: invoice,
      },
    ],
  });

  if (result.error) {
    throw new Error(result.error.message || 'Resend ha rebutjat l’enviament.');
  }

  return { id: result.data?.id };
}

/**
 * Envia al client la factura rectificativa d'un reembossament.
 *
 * Un error de correu no ha de fer fallar el webhook de Stripe: el número ja
 * queda desat al pedido i l'administrador pot reenviar-lo.
 */
export async function sendCreditNoteEmail(
  order: Order,
  refundCents: number
): Promise<{ id?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error('Falta RESEND_API_KEY.');

  const resend = new Resend(apiKey);
  const pdf = await buildCreditNotePdf(order, refundCents);
  const logoUrl = emailLogoUrl('LOGO_NEGRE.png');
  const firstName = order.customer.name.split(' ')[0] || order.customer.name;

  const html = `
    <div style="background-color: #0d0d0d; padding: 40px 20px; font-family: 'Helvetica Neue', Arial, sans-serif; color: #f5f5f5; text-align: center;">
      <div style="max-width: 620px; margin: 0 auto; background-color: #1c1c1c; border: 1px solid #333333; border-radius: 12px; overflow: hidden; padding: 40px 32px; text-align: center;">
        <div style="margin-bottom: 28px; text-align: center;">
          ${logoUrl ? `<img src="${logoUrl}" alt="El Cercle" style="width: 150px; height: auto; display: block; margin: 0 auto 16px auto;" />` : ''}
          <h1 style="color: #d4af37; font-size: 21px; letter-spacing: 4px; margin: 0; font-weight: 300;">FACTURA RECTIFICATIVA</h1>
          <p style="color: #888888; font-size: 10px; letter-spacing: 2px; margin-top: 8px; text-transform: uppercase;">EL CERCLE 2026</p>
        </div>

        <div style="font-size: 15px; line-height: 1.65; color: #cccccc; text-align: center;">
          <p style="margin-bottom: 18px;">Hola <strong style="color: #ffffff;">${escapeHtml(firstName)}</strong>,</p>
          <p style="margin-bottom: 18px;">
            Hem emès la factura rectificativa del reembossament de la teva comanda. L'adjuntem en format PDF.
          </p>

          <div style="background-color: #262626; border: 1px solid #333333; padding: 18px 20px; margin: 24px auto; border-radius: 8px; text-align: center; width: 90%;">
            <p style="margin: 0; color: #ffffff; font-size: 14px;"><strong>Comanda:</strong> ${escapeHtml(order.id)}</p>
            <p style="margin: 8px 0 0 0; color: #ffffff; font-size: 14px;"><strong>Factura original:</strong> ${escapeHtml(order.invoiceNumber || '”')}</p>
            <p style="margin: 8px 0 0 0; color: #d4af37; font-size: 15px;"><strong>Import reembossat: ${formatEuros(-Math.abs(refundCents))}</strong></p>
          </div>

          <p style="margin: 18px 0 10px 0; color: #aaaaaa; font-size: 13px; line-height: 1.6;">
            Si necessites qualsevol aclariment, respon a aquest correu o truca'ns al 640 543 626.
          </p>
        </div>

        <div style="border-top: 1px solid #333333; padding-top: 20px; margin-top: 10px; text-align: center;">
          <p style="margin: 0; font-size: 13px; color: #888888;">Cordialment,</p>
          <p style="margin: 5px 0 5px 0; font-size: 14px; color: #d4af37; font-weight: bold;">L'equip d'EL CERCLE</p>
        </div>

        <div style="border-top: 1px solid #222222; padding-top: 18px; margin-top: 24px; text-align: center;">
          <p style="margin: 0; font-size: 10px; color: #666666; line-height: 1.5;">
            Compliment de la normativa de protecció de dades (RGPD). Consum responsable. Venda exclusiva a persones majors de 18 anys.<br>
            &copy; 2026 EL CERCLE. Tots els drets reservats.
          </p>
        </div>
      </div>
    </div>
  `;

  const result = await resend.emails.send({
    from: emailFrom(),
    to: [order.customer.email],
    replyTo: contactEmail(),
    subject: `El Cercle · Factura rectificativa de la comanda ${order.id}`,
    html,
    attachments: [
      {
        filename: `Rectificativa_El_Cercle_${order.id}.pdf`,
        content: pdf,
      },
    ],
  });

  if (result.error) {
    throw new Error(result.error.message || 'Resend ha rebutjat l’enviament.');
  }

  return { id: result.data?.id };
}

/**
 * Avisa l'administrador que ha arribat una sol·licitud de supressió (RGPD).
 * No inclou dades innecessàries: només les que cal per localitzar el pedido.
 */
export async function sendErasureRequestEmail(request: {
  id: string;
  email: string;
  orderId?: string | null;
  name?: string;
  reason?: string;
}): Promise<{ id?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error('Falta RESEND_API_KEY.');

  const resend = new Resend(apiKey);
  const logoUrl = emailLogoUrl('LOGO_NEGRE.png');
  const adminUrl = `${siteUrl()}/admin/comandes`;

  const row = (label: string, value: string) => `
    <tr>
      <td style="padding: 4px 0; color: #888888; font-size: 12px; text-align: left; vertical-align: top; width: 150px;">${label}</td>
      <td style="padding: 4px 0; color: #f0f0f0; font-size: 13px; text-align: left; vertical-align: top;">${escapeHtml(value || '”')}</td>
    </tr>`;

  const html = `
    <div style="background-color: #0d0d0d; padding: 40px 20px; font-family: 'Helvetica Neue', Arial, sans-serif; color: #f5f5f5;">
      <div style="max-width: 620px; margin: 0 auto; background-color: #1c1c1c; border: 1px solid #333333; border-radius: 12px; overflow: hidden; padding: 36px 32px;">
        <div style="text-align: center; margin-bottom: 24px;">
          ${logoUrl ? `<img src="${logoUrl}" alt="El Cercle" style="width: 140px; height: auto; display: block; margin: 0 auto 14px auto;" />` : ''}
          <h1 style="color: #d4af37; font-size: 19px; letter-spacing: 3px; margin: 0; font-weight: 300;">SOL·LICITUD DE SUPRESSIÓ</h1>
          <p style="color: #888888; font-size: 10px; letter-spacing: 2px; margin-top: 8px; text-transform: uppercase;">RGPD · ART. 17</p>
        </div>

        <p style="font-size: 14px; line-height: 1.65; color: #cccccc; margin: 0 0 18px 0;">
          Ha arribat una sol·licitud de supressió de dades. Cal atendre-la en un termini màxim d'<strong style="color:#ffffff;">un mes</strong>.
        </p>

        <table style="width: 100%; border-collapse: collapse; margin: 0 0 20px 0;">
          ${row('Referència', request.id)}
          ${row('Nom indicat', request.name || '')}
          ${row('Correu', request.email)}
          ${row('Comanda', request.orderId || '')}
          ${row('Motiu', request.reason || '')}
        </table>

        <p style="font-size: 12px; line-height: 1.7; color: #aaaaaa; margin: 0 0 20px 0;">
          Passos: obrir la comanda al panell i prémer <strong style="color:#ffffff;">Esborrar dades personals</strong>. S'anonimitzen les dades de contacte i la personalització; les factures es conserven pel deure legal, però sense dades personals més enllà de les fiscals.
        </p>

        <a href="${adminUrl}" style="display: inline-block; padding: 13px 24px; background-color: #d4af37; color: #111111; text-decoration: none; border-radius: 100px; font-weight: bold; font-size: 12px; letter-spacing: 1px; text-transform: uppercase;">
          Obrir el panell
        </a>
      </div>
    </div>
  `;

  const result = await resend.emails.send({
    from: emailFrom(),
    to: [process.env.ADMIN_NOTIFY_EMAIL || 'joancarlesdisseny@hotmail.com'],
    replyTo: request.email,
    subject: `RGPD · Sol·licitud de supressió · ${request.id}`,
    html,
  });

  if (result.error) {
    throw new Error(result.error.message || 'Resend ha rebutjat l’avís de supressió.');
  }

  return { id: result.data?.id };
}

export type AdminOrderEvent = 'paid' | 'pending';

function adminChannelLabel(order: Order): string {
  if (order.paymentMethod === 'whatsapp') return 'WhatsApp';
  if (order.paymentMethod === 'bizum') return 'Bizum';
  if (order.paymentMethod === 'stripe') return 'Targeta (Stripe)';
  return order.paymentMethod;
}

function adminStatusLabel(order: Order, event: AdminOrderEvent): string {
  if (event === 'paid') return 'Pagado con tarjeta';
  if (order.paymentMethod === 'whatsapp') return 'Pendiente de cobro en mano';
  return 'Pendiente de verificar Bizum';
}

function adminItemLines(order: Order): string[] {
  if (order.items.length > 0) {
    return order.items.map(
      (item) =>
        `Nº ${String(item.serial).padStart(3, '0')} · ${item.labelName} · ${
          item.wineType === 'NEGRE' ? 'NEGRE' : 'BLANC'
        }`
    );
  }
  return LABELS.filter((label) => (order.quantities[label.id] ?? 0) > 0).map((label) => {
    const quantity = order.quantities[label.id] ?? 0;
    const wine = order.wineTypes[label.id] === 'NEGRE' ? 'NEGRE' : 'BLANC';
    return `${quantity} — ${getLabel(label.id)?.name ?? label.name} · ${wine}`;
  });
}

/**
 * Aviso interno al administrador cuando entra un pedido. Es independiente del
 * correo del cliente: si falla, el pedido sigue siendo válido.
 */
export async function sendAdminOrderEmail(
  order: Order,
  event: AdminOrderEvent = 'pending'
): Promise<{ id?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error('Falta RESEND_API_KEY.');

  const resend = new Resend(apiKey);
  const logoUrl = emailLogoUrl('LOGO_NEGRE.png');
  const isWhatsapp = order.paymentMethod === 'whatsapp';
  // Diferenciació GRAN al primer cop d'ull: el venedor ha de saber al moment
  // si és una comanda del canal /whatsapp o de la web general (Stripe/Bizum).
  const channelBanner = isWhatsapp
    ? '<div style="background-color:#d4af37;color:#111111;padding:16px 12px;border-radius:10px;margin:0 0 18px 0;font-size:34px;line-height:1.1;font-weight:800;letter-spacing:3px;text-transform:uppercase;">COMANDA WHATSAPP</div>'
    : '<div style="background-color:#1f4e79;color:#ffffff;padding:16px 12px;border-radius:10px;margin:0 0 18px 0;font-size:34px;line-height:1.1;font-weight:800;letter-spacing:3px;text-transform:uppercase;">COMANDA WEB</div>';
  const channel = adminChannelLabel(order);
  const status = adminStatusLabel(order, event);
  const itemLines = adminItemLines(order);
  const adminUrl = `${siteUrl()}/admin/comandes/${encodeURIComponent(order.id)}`;

  const row = (label: string, value: string) => `
    <tr>
      <td style="padding: 4px 0; color: #888888; font-size: 12px; text-align: left; vertical-align: top; width: 130px;">${label}</td>
      <td style="padding: 4px 0; color: #f0f0f0; font-size: 13px; text-align: left; vertical-align: top;">${value || '”'}</td>
    </tr>`;

  const invoiceRows = order.invoice
    ? `
      <tr><td colspan="2" style="padding: 16px 0 6px 0; color: #d4af37; font-size: 11px; letter-spacing: 1px; text-align: left;">DATOS DE FACTURA</td></tr>
      ${row('Razón social', escapeHtml(order.invoice.name))}
      ${row('NIF/CIF', escapeHtml(order.invoice.taxId))}
      ${row('Dirección', escapeHtml(order.invoice.address))}
      ${row('Población', escapeHtml(`${order.invoice.postalCode} ${order.invoice.city}`.trim()))}
    `
    : '';

  const html = `
    <div style="background-color: #0d0d0d; padding: 32px 18px; font-family: 'Helvetica Neue', Arial, sans-serif; color: #f5f5f5; text-align: center;">
      <div style="max-width: 620px; margin: 0 auto; background-color: #1c1c1c; border: 1px solid #333333; border-radius: 12px; overflow: hidden; padding: 32px 28px; text-align: center;">
        <div style="margin-bottom: 22px;">
          ${logoUrl ? `<img src="${logoUrl}" alt="El Cercle" style="width: 120px; height: auto; display: block; margin: 0 auto 12px auto;" />` : ''}
          ${channelBanner}
          <h1 style="color: #d4af37; font-size: 20px; letter-spacing: 3px; margin: 0; font-weight: 400;">NUEVO PEDIDO</h1>
          <p style="color: #888888; font-size: 10px; letter-spacing: 2px; margin-top: 8px; text-transform: uppercase;">${escapeHtml(channel)} · ${escapeHtml(status)}</p>
        </div>

        <div style="background-color: #262626; border: 1px solid #333333; padding: 16px 20px; margin: 18px auto; border-radius: 8px; text-align: center;">
          <p style="margin: 0; color: #ffffff; font-size: 14px;"><strong>${escapeHtml(order.id)}</strong></p>
          <p style="margin: 8px 0 0 0; color: #d4af37; font-size: 20px;"><strong>${formatEuros(order.total)}</strong></p>
        </div>

        <table style="width: 100%; border-collapse: collapse; margin: 0 0 8px 0; text-align: left;">
          ${row('Cliente', escapeHtml(order.customer.name))}
          ${row('Teléfono', escapeHtml(order.customer.phone))}
          ${row('Email', escapeHtml(order.customer.email))}
          ${row('Entrega', escapeHtml(`${order.customer.address}, ${order.customer.postalCode} ${order.customer.city}`))}
          ${invoiceRows}
        </table>

        <div style="border-top: 1px solid #333333; margin-top: 14px; padding-top: 14px; text-align: left;">
          <p style="margin: 0 0 8px 0; color: #d4af37; font-size: 11px; letter-spacing: 1px;">BOTELLAS</p>
          <ul style="margin: 0; padding: 0 0 0 18px; color: #dddddd; font-size: 13px; line-height: 1.7;">
            ${itemLines.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}
          </ul>
          <p style="margin: 12px 0 0 0; color: #aaaaaa; font-size: 12px;">
            Ampollas: ${formatEuros(order.subtotal)} · Envío: ${formatEuros(order.shipping)}
          </p>
        </div>

        <a href="${adminUrl}" style="display: inline-block; margin: 24px 0 6px 0; padding: 14px 26px; background-color: #d4af37; color: #111111; text-decoration: none; border-radius: 100px; font-weight: bold; font-size: 13px; letter-spacing: 1px; text-transform: uppercase;">
          Abrir en el panel
        </a>
        ${order.paymentMethod === 'bizum' && event === 'pending' ? '<p style="margin: 10px 0 0 0; color: #fbbf24; font-size: 12px;">Verifica el Bizum antes de confirmar el pedido.</p>' : ''}
      </div>
    </div>
  `;

  const result = await resend.emails.send({
    from: emailFrom(),
    to: [process.env.ADMIN_NOTIFY_EMAIL || 'joancarlesdisseny@hotmail.com'],
    replyTo: order.customer.email || contactEmail(),
    subject: `Nuevo pedido ${channel} · ${order.id} · ${formatEuros(order.total)}`,
    html,
  });

  if (result.error) {
    throw new Error(result.error.message || 'Resend ha rebutjat l’avís al administrador.');
  }

  return { id: result.data?.id };
}
