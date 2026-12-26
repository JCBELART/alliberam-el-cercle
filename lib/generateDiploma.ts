import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import QRCode from 'qrcode';
import fs from 'fs';
import path from 'path';

export interface DiplomaBottle {
  label: string;
  wineType?: string;
  serial?: number;
  batch?: number;
  token?: string;
}

export interface DiplomaOptions {
  buyerName: string;
  orderNumber: string;
  dateStr: string;
  bottles: DiplomaBottle[];
  verifyUrl?: string;
  /** Contenido del QR impreso. Si no se indica, se usa verifyUrl. */
  qrUrl?: string;
  batchSize?: number;
}

export async function generateDiplomaBuffer(options: DiplomaOptions): Promise<Buffer> {
  const {
    buyerName,
    orderNumber,
    dateStr,
    bottles,
    verifyUrl,
    qrUrl,
    batchSize = 500,
  } = options;

  // 1. Rutas absolutas seguras para el entorno de Next.js
  const pdfPath = path.join(process.cwd(), 'public', 'Diploma_Base.pdf');
  // QR aprobado para el diploma. Se mantiene qr-final.png como respaldo por si
  // el archivo nuevo no estuviera disponible en el despliegue.
  const staticQrPath = path.join(process.cwd(), 'public', 'QR_AR.png');
  const legacyQrPath = path.join(process.cwd(), 'public', 'qr-final.png');

  const existingPdfBytes = fs.readFileSync(pdfPath);
  const pdfDoc = await PDFDocument.load(existingPdfBytes);
  pdfDoc.registerFontkit(fontkit);

  const pages = pdfDoc.getPages();
  const firstPage = pages[0];
  const { height } = firstPage.getSize(); // Altura total DIN-A4 en puntos (841.89 pt)

  // 2. Tipografías
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // Conversión exacta de milímetros a puntos (1 mm = 2.83464 pt)
  const mmToPt = (mm: number) => mm * 2.83464;

  // 3. REGISTRE -> Altura exacta de la fecha con X: 43.4816 mm
  const regFontSize = 13;
  const regTextWidth = fontBold.widthOfTextAtSize(orderNumber, regFontSize);
  const rightHeightY = height - mmToPt(40.6857);
  const regCenterX = mmToPt(43.4816);

  firstPage.drawText(orderNumber, {
    x: regCenterX - regTextWidth / 2,
    y: rightHeightY - regFontSize / 3,
    size: regFontSize,
    font: fontBold,
    color: rgb(0.1, 0.1, 0.1),
  });

  // 4. DATA D'EMISSIÓ -> INTOCABLE
  const dateTextWidth = fontBold.widthOfTextAtSize(dateStr, regFontSize);
  const dateCenterX = mmToPt(166.6687);
  const dateCenterY = height - mmToPt(40.6857);

  firstPage.drawText(dateStr, {
    x: dateCenterX - dateTextWidth / 2,
    y: dateCenterY - regFontSize / 3,
    size: regFontSize,
    font: fontBold,
    color: rgb(0.1, 0.1, 0.1),
  });

  // 5. NOM I COGNOMS COMPRADOR (MAJÚSCULES, BOLD 20 pt, centrat)
  const buyerText = buyerName.toUpperCase();
  const buyerFontSize = 20;
  const buyerTextWidth = fontBold.widthOfTextAtSize(buyerText, buyerFontSize);
  firstPage.drawText(buyerText, {
    x: mmToPt(105.2137) - buyerTextWidth / 2,
    y: height - mmToPt(105.0344) - 5,
    size: buyerFontSize,
    font: fontBold,
    color: rgb(0.1, 0.1, 0.1),
  });

  // 6. RECUADRE BLANC: TOTES LES AMPOLLES DINS, SENSE ANNEXOS NI LOGOTIP
  // El rectangle blanc de la plantilla va de x=51.4 a x=543.9 i de y=211.7 a
  // y=405.5. Les mides següents deixen un marge de 3 mm a cada banda.
  const boxWidth = mmToPt(165);
  const boxHeight = mmToPt(60);
  const boxCenterX = mmToPt(104.775);
  const boxCenterY = height - mmToPt(188.023);
  const margin = mmToPt(3);
  const innerLeft = boxCenterX - boxWidth / 2 + margin;
  const innerRight = boxCenterX + boxWidth / 2 - margin;
  const innerWidth = innerRight - innerLeft;
  const innerTop = boxCenterY + boxHeight / 2 - margin;
  const innerBottom = boxCenterY - boxHeight / 2 + margin;
  const listHeight = innerTop - innerBottom;
  const columnGap = mmToPt(2);

  // Regla única per a tot el lloc: fins a 12 ampolles, una columna; a partir
  // de 13, dues columnes. Sense logotip dins del rectangle, tota l'alçada
  // serveix per a una lletra més gran.
  const columns = bottles.length > 12 ? 2 : 1;
  const rows = Math.ceil(bottles.length / columns);
  const columnWidth = (innerWidth - columnGap * (columns - 1)) / columns;

  const wineLetter = (wineType?: string) => {
    if (wineType === 'NEGRE') return 'N';
    if (wineType === 'BLANC') return 'B';
    return '';
  };
  const fullLine = (bottle: DiplomaBottle, index: number) => {
    const serial = String(bottle.serial ?? index + 1).padStart(3, '0');
    const wine = wineLetter(bottle.wineType);
    return `${serial}/${batchSize} · ${bottle.label.toUpperCase()}${wine ? ` · ${wine}` : ''}`;
  };
  const compactLine = (bottle: DiplomaBottle, index: number) => {
    const serial = String(bottle.serial ?? index + 1);
    const wine = wineLetter(bottle.wineType);
    const label = bottle.label.toUpperCase().slice(0, 12);
    return `${serial}/${batchSize} ${label}${wine ? ` ${wine}` : ''}`;
  };

  type BottleLayout = {
    columns: number;
    rows: number;
    fontSize: number;
    lineHeight: number;
    columnWidth: number;
    line: (bottle: DiplomaBottle, index: number) => string;
  };

  let chosen: BottleLayout | null = null;
  const fontSizes = [
    22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5.5,
    5, 4.5, 4, 3.5, 3,
  ];
  for (const fontSize of fontSizes) {
    const lineHeight = fontSize * 1.15 + 1;
    if (rows * lineHeight > listHeight) continue;
    for (const line of [fullLine, compactLine]) {
      const fits = bottles.every(
        (bottle, index) =>
          fontRegular.widthOfTextAtSize(line(bottle, index), fontSize) <=
          columnWidth - 2
      );
      if (fits) {
        chosen = { columns, rows, fontSize, lineHeight, columnWidth, line };
        break;
      }
    }
    if (chosen) break;
  }

  const layout: BottleLayout = chosen ?? {
    columns,
    rows,
    fontSize: 3,
    lineHeight: Math.max(3.5, listHeight / rows),
    columnWidth,
    line: compactLine,
  };

  // Centrat vertical del bloc de botelles dins del rectangle blanc.
  const usedHeight = layout.rows * layout.lineHeight;
  const listTop = innerTop - (listHeight - usedHeight) / 2;

  bottles.forEach((bottle, index) => {
    const column = Math.floor(index / layout.rows);
    const row = index % layout.rows;
    const text = layout.line(bottle, index);
    const textWidth = fontRegular.widthOfTextAtSize(text, layout.fontSize);
    const startX =
      layout.columns === 1
        ? boxCenterX - textWidth / 2
        : innerLeft + column * (layout.columnWidth + columnGap) +
          (layout.columnWidth - textWidth) / 2;
    const y = listTop - layout.fontSize - row * layout.lineHeight;

    firstPage.drawText(text, {
      x: startX,
      y,
      size: layout.fontSize,
      font: fontRegular,
      color: rgb(0.12, 0.12, 0.12),
    });
  });

  // 7. QR DEL DIPLOMA.
  // Sempre apunta a l'experiència AR. Si no es passa qrUrl/verifyUrl, s'usa /ar
  // per defecte; la imatge QR_AR.png queda només com a últim recurs.
  const qrSize = mmToPt(34);
  const qrX = mmToPt(60.9921) - qrSize / 2;
  const qrY = height - mmToPt(252.8507) - qrSize / 2;

  const qrContent =
    qrUrl || verifyUrl || 'https://www.alliberamelcercle.digital/ar';
  if (qrContent) {
    const qrBuffer = await QRCode.toBuffer(qrContent, {
      type: 'png',
      width: 700,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: { dark: '#111111', light: '#ffffff' },
    });
    const qrImage = await pdfDoc.embedPng(qrBuffer);
    firstPage.drawImage(qrImage, {
      x: qrX,
      y: qrY,
      width: qrSize,
      height: qrSize,
    });
  } else {
    const staticQrFile = fs.existsSync(staticQrPath) ? staticQrPath : legacyQrPath;
    const fallbackQrBytes = fs.readFileSync(staticQrFile);
    const qrImage = await pdfDoc.embedPng(fallbackQrBytes);
    firstPage.drawImage(qrImage, {
      x: qrX,
      y: qrY,
      width: qrSize,
      height: qrSize,
    });
  }

  // 8. Un sol document: el PDF de la plantilla, sense pàgines addicionals.

  // 9. Retornar com a Buffer
  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}
