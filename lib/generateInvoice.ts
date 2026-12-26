// lib/generateInvoice.ts
import fs from 'fs';
import path from 'path';
import { PDFDocument, PDFFont, PDFPage, rgb, StandardFonts } from 'pdf-lib';

export interface InvoiceItem {
  serial?: number;
  labelName: string;
  wineType?: string;
  quantity?: number;
  amount?: number;
}

export interface InvoiceDetails {
  orderId: string;
  invoiceNumber?: string;
  /** `true` per a factures rectificatives (reembossaments). */
  isCreditNote?: boolean;
  /** Número de la factura original que rectifica aquest document. */
  rectifiesInvoiceNumber?: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  customerAddress?: string;
  customerCity?: string;
  customerPostalCode?: string;
  companyName?: string;
  companyNif?: string;
  companyAddress?: string;
  companyCity?: string;
  companyPostalCode?: string;
  /** Import total en euros, IVA inclòs. */
  amount: number;
  /** Import de les ampolles en euros, IVA inclòs. */
  subtotal?: number;
  /** Despeses d'enviament en euros, IVA inclòs. */
  shipping?: number;
  /** Tipus d'IVA aplicat (0.21 per defecte). */
  taxRate?: number;
  paymentMethod?: string;
  date: string;
  items?: InvoiceItem[];
}

const GOLD = rgb(0.831, 0.686, 0.216);
const DARK = rgb(0.067, 0.067, 0.067);
const INK = rgb(0.13, 0.13, 0.13);
const GRAY = rgb(0.42, 0.42, 0.42);
const SOFT = rgb(0.62, 0.62, 0.62);
const LIGHT = rgb(0.965, 0.965, 0.965);
const LINE = rgb(0.85, 0.85, 0.85);

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 45;
// Alçada de la capçalera negra. S'ha augmentat un 20% respecte dels 100 pt
// originals perquè el lema del logotip no toqui el rivet daurat.
const HEADER_HEIGHT = 120;

const COMPANY = {
  name: 'DELIFUSION FOOD & DRINK S.L.',
  nif: 'B16449233',
  address: 'Calle Moriles, 8 Casa 25',
  city: '29740 Vélez-Málaga (Málaga) · España',
  email: 'joancarlesdisseny@hotmail.com',
  phone: '640 543 626',
  web: 'www.alliberamelcercle.digital',
};

function money(value: number): string {
  return `${value.toFixed(2).replace('.', ',')} €`;
}

function dateLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function loadLogo(): Uint8Array | null {
  try {
    return fs.readFileSync(path.join(process.cwd(), 'public', 'LOGO_NEGRE.png'));
  } catch {
    return null;
  }
}

function fit(text: string, font: PDFFont, size: number, maxWidth: number): string {
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return text;
  let slice = text;
  while (slice.length > 4 && font.widthOfTextAtSize(`${slice}...`, size) > maxWidth) {
    slice = slice.slice(0, -1);
  }
  return `${slice}...`;
}

export async function generateInvoicePDF(orderDetails: InvoiceDetails): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const logoBytes = loadLogo();
  const logo = logoBytes ? await pdfDoc.embedPng(logoBytes).catch(() => null) : null;

  const taxRate = orderDetails.taxRate ?? 0.21;
  const total = orderDetails.amount;
  const subtotal = orderDetails.subtotal ?? total;
  const shipping = orderDetails.shipping ?? 0;
  const base = total / (1 + taxRate);
  const tax = total - base;

  const invoiceNumber =
    orderDetails.invoiceNumber ||
    (orderDetails.isCreditNote
      ? `R-${new Date().getFullYear()}-${orderDetails.orderId.slice(-6)}`
      : `FC-${new Date().getFullYear()}-${orderDetails.orderId.slice(-6)}`);
  const invoiceDate = dateLabel(orderDetails.date);
  const isCreditNote = Boolean(orderDetails.isCreditNote);

  const items = (orderDetails.items ?? []).map((item) => {
    const quantity = item.quantity ?? 1;
    const amount = item.amount ?? 0;
    const serial = item.serial ? `Nº ${String(item.serial).padStart(3, '0')} · ` : '';
    const wine = item.wineType ? ` (${item.wineType})` : '';
    return {
      description: `${serial}${item.labelName}${wine} · Vi El Cercle 2026`,
      quantity,
      unit: quantity > 0 ? amount / quantity : amount,
      amount,
    };
  });

  if (items.length === 0) {
    const quantity = shipping > 0 ? Math.max(1, Math.round(subtotal / 7.5)) : 1;
    items.push({
      description: 'Vi El Cercle · Edició Commemorativa i Limitada 2026',
      quantity,
      unit: quantity > 0 ? subtotal / quantity : subtotal,
      amount: subtotal,
    });
  }

  const drawHeader = (page: PDFPage, pageNumber: number) => {
    page.drawRectangle({
      x: 0,
      y: PAGE_HEIGHT - HEADER_HEIGHT,
      width: PAGE_WIDTH,
      height: HEADER_HEIGHT,
      color: DARK,
    });
    page.drawRectangle({
      x: 0,
      y: PAGE_HEIGHT - HEADER_HEIGHT - 3,
      width: PAGE_WIDTH,
      height: 3,
      color: GOLD,
    });

    if (logo) {
      const logoWidth = 118;
      const scale = logoWidth / logo.width;
      page.drawImage(logo, {
        x: MARGIN,
        y: PAGE_HEIGHT - HEADER_HEIGHT + (HEADER_HEIGHT - logo.height * scale) / 2,
        width: logoWidth,
        height: logo.height * scale,
      });
    }

    const title = isCreditNote ? 'FACTURA RECTIFICATIVA' : 'FACTURA';
    const titleSize = isCreditNote ? 15 : 24;
    page.drawText(title, {
      x: PAGE_WIDTH - MARGIN - bold.widthOfTextAtSize(title, titleSize),
      y: PAGE_HEIGHT - 52,
      size: titleSize,
      font: bold,
      color: GOLD,
    });

    const numberLabel = `Nº ${invoiceNumber}`;
    page.drawText(numberLabel, {
      x: PAGE_WIDTH - MARGIN - font.widthOfTextAtSize(numberLabel, 9),
      y: PAGE_HEIGHT - 68,
      size: 9,
      font,
      color: rgb(0.85, 0.85, 0.85),
    });

    const dateText = `Data: ${invoiceDate}`;
    page.drawText(dateText, {
      x: PAGE_WIDTH - MARGIN - font.widthOfTextAtSize(dateText, 9),
      y: PAGE_HEIGHT - 82,
      size: 9,
      font,
      color: rgb(0.7, 0.7, 0.7),
    });

    if (isCreditNote && orderDetails.rectifiesInvoiceNumber) {
      const rectifiesText = `Rectifica la factura Nº ${orderDetails.rectifiesInvoiceNumber}`;
      page.drawText(rectifiesText, {
        x: PAGE_WIDTH - MARGIN - font.widthOfTextAtSize(rectifiesText, 8),
        y: PAGE_HEIGHT - 94,
        size: 8,
        font,
        color: rgb(0.7, 0.7, 0.7),
      });
    }

    return pageNumber;
  };

  const drawFooter = (page: PDFPage, pageNumber: number) => {
    const centerX = PAGE_WIDTH / 2;
    const centerText = (
      text: string,
      y: number,
      size: number,
      textFont: PDFFont,
      color: ReturnType<typeof rgb>
    ) => {
      page.drawText(text, {
        x: centerX - textFont.widthOfTextAtSize(text, size) / 2,
        y,
        size,
        font: textFont,
        color,
      });
    };

    page.drawLine({
      start: { x: MARGIN, y: 92 },
      end: { x: PAGE_WIDTH - MARGIN, y: 92 },
      thickness: 1,
      color: GOLD,
    });
    centerText(`${COMPANY.name} · EL CERCLE`, 76, 8, bold, INK);
    centerText(`${COMPANY.nif} · ${COMPANY.address} · ${COMPANY.city}`, 63, 7.5, font, GRAY);
    centerText(`${COMPANY.email} · ${COMPANY.phone} · ${COMPANY.web}`, 51, 7.5, font, GRAY);
    const fiscalLabel = isCreditNote
      ? 'Factura rectificativa'
      : orderDetails.companyNif
        ? 'Factura completa'
        : 'Factura simplificada';
    centerText(
      `${fiscalLabel} emesa electrònicament. Consum responsable: venda exclusiva a majors de 18 anys.`,
      36,
      7,
      font,
      SOFT
    );
    centerText(`Pàgina ${pageNumber}`, 20, 7.5, font, SOFT);
  };

  let page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let pageNumber = 1;
  drawHeader(page, pageNumber);

  // --- EMISSOR I CLIENT ---
  const blockTop = PAGE_HEIGHT - HEADER_HEIGHT - 30;
  const colRight = 330;

  page.drawText('EMISSOR', { x: MARGIN, y: blockTop, size: 7.5, font: bold, color: GOLD });
  page.drawText(COMPANY.name, { x: MARGIN, y: blockTop - 16, size: 9.5, font: bold, color: INK });
  page.drawText(`NIF: ${COMPANY.nif}`, { x: MARGIN, y: blockTop - 29, size: 8.5, font, color: GRAY });
  page.drawText(COMPANY.address, { x: MARGIN, y: blockTop - 41, size: 8.5, font, color: GRAY });
  page.drawText(COMPANY.city, { x: MARGIN, y: blockTop - 53, size: 8.5, font, color: GRAY });
  page.drawText(COMPANY.email, { x: MARGIN, y: blockTop - 65, size: 8.5, font, color: GRAY });

  page.drawText('CLIENT', { x: colRight, y: blockTop, size: 7.5, font: bold, color: GOLD });
  page.drawText(fit(orderDetails.customerName, bold, 9.5, PAGE_WIDTH - MARGIN - colRight), {
    x: colRight,
    y: blockTop - 16,
    size: 9.5,
    font: bold,
    color: INK,
  });
  page.drawText(fit(orderDetails.customerEmail, font, 8.5, PAGE_WIDTH - MARGIN - colRight), {
    x: colRight,
    y: blockTop - 29,
    size: 8.5,
    font,
    color: GRAY,
  });

  let clientY = blockTop - 41;
  if (orderDetails.customerPhone) {
    page.drawText(`Tel: ${orderDetails.customerPhone}`, { x: colRight, y: clientY, size: 8.5, font, color: GRAY });
    clientY -= 12;
  }
  if (orderDetails.customerAddress) {
    page.drawText(fit(orderDetails.customerAddress, font, 8.5, PAGE_WIDTH - MARGIN - colRight), {
      x: colRight,
      y: clientY,
      size: 8.5,
      font,
      color: GRAY,
    });
    clientY -= 12;
  }
  if (orderDetails.customerCity || orderDetails.customerPostalCode) {
    const cityLine = [orderDetails.customerPostalCode, orderDetails.customerCity].filter(Boolean).join(' ');
    page.drawText(fit(cityLine, font, 8.5, PAGE_WIDTH - MARGIN - colRight), {
      x: colRight,
      y: clientY,
      size: 8.5,
      font,
      color: GRAY,
    });
    clientY -= 12;
  }

  if (orderDetails.companyName || orderDetails.companyNif) {
    page.drawText("DADES FISCALS DE L'EMPRESA", {
      x: colRight,
      y: clientY - 8,
      size: 7.5,
      font: bold,
      color: GOLD,
    });
    let companyY = clientY - 22;
    if (orderDetails.companyName) {
      page.drawText(fit(orderDetails.companyName, font, 8.5, PAGE_WIDTH - MARGIN - colRight), {
        x: colRight,
        y: companyY,
        size: 8.5,
        font,
        color: GRAY,
      });
      companyY -= 12;
    }
    if (orderDetails.companyNif) {
      page.drawText(`NIF/CIF: ${orderDetails.companyNif}`, { x: colRight, y: companyY, size: 8.5, font, color: GRAY });
      companyY -= 12;
    }
    if (orderDetails.companyAddress) {
      page.drawText(fit(orderDetails.companyAddress, font, 8.5, PAGE_WIDTH - MARGIN - colRight), {
        x: colRight,
        y: companyY,
        size: 8.5,
        font,
        color: GRAY,
      });
      companyY -= 12;
    }
    if (orderDetails.companyCity || orderDetails.companyPostalCode) {
      const companyCity = [orderDetails.companyPostalCode, orderDetails.companyCity].filter(Boolean).join(' ');
      page.drawText(fit(companyCity, font, 8.5, PAGE_WIDTH - MARGIN - colRight), {
        x: colRight,
        y: companyY,
        size: 8.5,
        font,
        color: GRAY,
      });
    }
  }

  // --- TAULA DE CONCEPTES ---
  // Si hi ha dades fiscals de l'empresa, baixem la taula un 20% perquè no
  // quedi enganxada al bloc del client.
  const hasCompanyBlock = Boolean(orderDetails.companyName || orderDetails.companyNif);
  const tableTop = blockTop - (hasCompanyBlock ? 156 : 130);
  const tableWidth = PAGE_WIDTH - MARGIN * 2;
  const colQty = 372;
  const colUnit = 432;
  // Deixem 8 pt de marge interior perquè la paraula IMPORT no toqui el rivet.
  const colAmount = PAGE_WIDTH - MARGIN - 8;

  const drawTableHeader = (atY: number) => {
    page.drawRectangle({ x: MARGIN, y: atY - 20, width: tableWidth, height: 22, color: DARK });
    page.drawText('DESCRIPCIÓ', { x: MARGIN + 10, y: atY - 13, size: 7.5, font: bold, color: rgb(1, 1, 1) });
    page.drawText('QTY', {
      x: colQty - bold.widthOfTextAtSize('QTY', 7.5) / 2,
      y: atY - 13,
      size: 7.5,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText('PREU UNIT.', {
      x: colUnit - bold.widthOfTextAtSize('PREU UNIT.', 7.5) / 2,
      y: atY - 13,
      size: 7.5,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText('IMPORT', {
      x: colAmount - bold.widthOfTextAtSize('IMPORT', 7.5),
      y: atY - 13,
      size: 7.5,
      font: bold,
      color: rgb(1, 1, 1),
    });
  };

  drawTableHeader(tableTop);

  let rowY = tableTop - 40;
  let rowIndex = 0;

  for (const item of items) {
    if (rowY < 210) break;
    if (rowIndex % 2 === 1) {
      page.drawRectangle({ x: MARGIN, y: rowY - 5, width: tableWidth, height: 16, color: LIGHT });
    }
    page.drawText(fit(item.description, font, 8.5, colQty - MARGIN - 22), {
      x: MARGIN + 10,
      y: rowY,
      size: 8.5,
      font,
      color: INK,
    });
    page.drawText(String(item.quantity), {
      x: colQty - font.widthOfTextAtSize(String(item.quantity), 8.5) / 2,
      y: rowY,
      size: 8.5,
      font,
      color: INK,
    });
    page.drawText(money(item.unit), {
      x: colUnit - font.widthOfTextAtSize(money(item.unit), 8.5) / 2,
      y: rowY,
      size: 8.5,
      font,
      color: GRAY,
    });
    page.drawText(money(item.amount), {
      x: colAmount - font.widthOfTextAtSize(money(item.amount), 8.5),
      y: rowY,
      size: 8.5,
      font,
      color: INK,
    });
    page.drawLine({
      start: { x: MARGIN, y: rowY - 6 },
      end: { x: PAGE_WIDTH - MARGIN, y: rowY - 6 },
      thickness: 0.4,
      color: LINE,
    });
    rowY -= 18;
    rowIndex += 1;
  }

  if (rowY < 210 && items.length > rowIndex) {
    const remaining = items.length - rowIndex;
    page.drawText(`+ ${remaining} línies més a l'annex`, {
      x: MARGIN + 10,
      y: rowY,
      size: 8,
      font,
      color: GRAY,
    });
    rowY -= 18;
  }

  // --- TOTALS ---
  // Baixem el bloc de totals un 5% de l'alçada de la pàgina: prou aire sota
  // la taula sense deixar un buit excessiu.
  const totalsBase = Math.max(rowY - 30, 150);
  const totalsTop = Math.max(totalsBase - PAGE_HEIGHT * 0.05, 220);
  const boxLeft = 320;
  // El marge dret coincideix amb el de la columna IMPORT perquè la caixa
  // negra del total quedi alineada amb la capçalera.
  const boxRight = colAmount;

  const totalRow = (label: string, value: string, y: number, strong = false) => {
    page.drawText(label, {
      x: boxLeft,
      y,
      size: strong ? 10 : 8.5,
      font: strong ? bold : font,
      color: strong ? INK : GRAY,
    });
    page.drawText(value, {
      x: boxRight - (strong ? bold : font).widthOfTextAtSize(value, strong ? 11 : 8.5),
      y: y - (strong ? 1 : 0),
      size: strong ? 11 : 8.5,
      font: strong ? bold : font,
      color: strong ? INK : INK,
    });
  };

  let totalsY = totalsTop;
  if (shipping > 0) {
    totalRow('Ampolles', money(subtotal - 0), totalsY);
    totalsY -= 16;
    totalRow('Enviament', money(shipping), totalsY);
    totalsY -= 16;
  }
  totalRow('Base imponible', money(base), totalsY);
  totalsY -= 16;
  totalRow(`IVA ${(taxRate * 100).toFixed(0)}%`, money(tax), totalsY);
  // Baixem el bloc negre del total un 2% addicional de l'alçada de la pàgina
  // respecte del desglossament (5% menys el 3% que s'ha pujat).
  totalsY -= 26 + PAGE_HEIGHT * 0.02;

  page.drawRectangle({
    x: boxLeft - 12,
    y: totalsY - 8,
    width: boxRight - boxLeft + 12,
    height: 30,
    color: DARK,
  });
  page.drawText('TOTAL', {
    x: boxLeft,
    y: totalsY + 2,
    size: 10,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText(money(total), {
    x: boxRight - bold.widthOfTextAtSize(money(total), 13),
    y: totalsY + 1,
    size: 13,
    font: bold,
    color: GOLD,
  });

  // --- FORMA DE PAGAMENT ---
  const paymentLabel = isCreditNote
    ? 'Motiu: reembossament de la comanda'
    : orderDetails.paymentMethod === 'whatsapp'
      ? 'Pagament: en mà a la entrega de la comanda'
      : orderDetails.paymentMethod === 'bizum'
        ? 'Pagament: Bizum'
        : orderDetails.paymentMethod === 'stripe'
          ? 'Pagament: targeta'
          : 'Pagament: en mà a la entrega de la comanda';

  page.drawText(paymentLabel, {
    x: MARGIN,
    y: totalsY - 30,
    size: 8.5,
    font,
    color: GRAY,
  });
  page.drawText(`Comanda: ${orderDetails.orderId}`, {
    x: MARGIN,
    y: totalsY - 44,
    size: 8.5,
    font,
    color: GRAY,
  });

  drawFooter(page, pageNumber);

  const bytes = await pdfDoc.save();
  return bytes;
}
