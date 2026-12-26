import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PDFDocument, PDFArray, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { generateDiplomaBuffer, type DiplomaBottle } from '../lib/generateDiploma';

const at = (relative: string) =>
  fileURLToPath(new URL(relative, import.meta.url));

const LABELS = [
  'Montserrat',
  'Costa Brava',
  'Seu Vella',
  'Els Segadors',
  'Catedral de Tarragona',
  'El Timbaler del Bruc',
];

const bottles = (count: number): DiplomaBottle[] =>
  Array.from({ length: count }, (_, index) => ({
    label: LABELS[index % LABELS.length],
    wineType: index % 2 === 0 ? 'BLANC' : 'NEGRE',
    serial: index + 1,
    batch: 1,
    token: `TOKEN-${index + 1}`,
  }));

const generate = (count: number) =>
  generateDiplomaBuffer({
    buyerName: 'JOAN CARLES BELTRÁN ARTOLA',
    orderNumber: 'ELC-TEST-0001',
    dateStr: '25/11/2026',
    bottles: bottles(count),
    qrUrl: 'https://www.alliberamelcercle.digital/ar',
    batchSize: 500,
  });

type BottleText = { x: number; y: number; fontSize: number };

/** Llegeix les posicions i la mida de lletra de les línies de botelles del PDF. */
const readBottleText = async (pdf: Buffer): Promise<BottleText[]> => {
  const doc = await PDFDocument.load(pdf);
  const contents = doc.getPages()[0].node.Contents();
  const refs: unknown[] = contents instanceof PDFArray ? contents.asArray() : [contents];
  let raw = '';
  for (const ref of refs) {
    const stream = doc.context.lookup(ref as never) as PDFRawStream | undefined;
    if (!stream?.contents) continue;
    const decodeFn: any = decodePDFRawStream;
    let part = decodeFn(stream).decode().toString('latin1');
    if (/^\s*[\d,]+\s*$/.test(part)) {
      part = part
        .replace(/\s+/g, '')
        .split(',')
        .map((n) => String.fromCharCode(Number(n)))
        .join('');
    }
    raw += part + '\n';
  }

  const lines = raw.split('\n');
  const result: BottleText[] = [];
  lines.forEach((line, index) => {
    const pos = line.match(/^1 0 0 1 ([\d.-]+) ([\d.-]+) Tm$/);
    if (!pos) return;
    const x = Number(pos[1]);
    const y = Number(pos[2]);
    if (y < 230 || y > 390 || x < 50 || x > 540) return;
    let fontSize = 0;
    for (let back = index - 1; back >= 0 && index - back < 8; back -= 1) {
      const font = lines[back].match(/\/Helvetica-\d+ ([\d.]+) Tf$/);
      if (font) {
        fontSize = Number(font[1]);
        break;
      }
    }
    result.push({ x, y, fontSize });
  });
  return result;
};

const columnCount = (text: BottleText[]) => {
  const xs = Array.from(new Set(text.map((t) => t.x))).sort((a, b) => a - b);
  const gaps = xs.slice(1).map((x, i) => x - xs[i]);
  return 1 + gaps.filter((gap) => gap > 80).length;
};

describe('certificat: un sol document, totes les ampolles', () => {
  it('no genera annexos, no talla la llista i no posa logotip al PDF', () => {
    const source = readFileSync(at('../lib/generateDiploma.ts'), 'utf8');
    expect(source).not.toContain('pdfDoc.addPage');
    expect(source).not.toContain('ANNEX ·');
    expect(source).not.toContain('slice(0, 6)');
    expect(source).not.toContain('AMPOLLES MÉS');
    expect(source).not.toContain('LOGO_NEGRE_email.png');
    expect(source).not.toContain('logoImage');
    expect(source).toContain('bottles.length > 12 ? 2 : 1');

    // La web general i el correu comparteixen el mateix generador.
    const route = readFileSync(at('../app/api/certificate/route.ts'), 'utf8');
    expect(route).toContain('generateDiplomaBuffer');
  });

  it('sempre és un PDF d’una sola pàgina, fins i tot amb 40 ampolles', async () => {
    const doc = await PDFDocument.load(await generate(40));
    expect(doc.getPageCount()).toBe(1);
    const { width, height } = doc.getPages()[0].getSize();
    expect(width).toBeCloseTo(595.276, 2);
    expect(height).toBeCloseTo(841.89, 2);
  });

  it('12 ampolles o menys: una columna i lletra gran', async () => {
    const text = await readBottleText(await generate(12));
    expect(text).toHaveLength(12);
    expect(columnCount(text)).toBe(1);
    expect(Math.min(...text.map((t) => t.fontSize))).toBeGreaterThanOrEqual(9);
  });

  it('més de 12 ampolles: dues columnes i lletra més gran que abans', async () => {
    const thirteen = await readBottleText(await generate(13));
    expect(thirteen).toHaveLength(13);
    expect(columnCount(thirteen)).toBe(2);

    const twentyFour = await readBottleText(await generate(24));
    expect(twentyFour).toHaveLength(24);
    expect(columnCount(twentyFour)).toBe(2);
    expect(Math.min(...twentyFour.map((t) => t.fontSize))).toBeGreaterThanOrEqual(10);

    const forty = await readBottleText(await generate(40));
    expect(forty).toHaveLength(40);
    expect(columnCount(forty)).toBe(2);
    expect(Math.min(...forty.map((t) => t.fontSize))).toBeGreaterThanOrEqual(5);
  });
});
