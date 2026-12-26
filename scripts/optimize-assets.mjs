/**
 * Recompressió dels assets que ja existien abans de la feina d'optimització.
 *
 *   node scripts/optimize-assets.mjs
 *
 * - PNG amb transparència (logotips, icones, favicons): es queden PNG i amb la
 *   mateixa mida, però amb paleta de color. Els fan servir també la factura
 *   (pdf-lib) i els correus (base64), així que no es poden convertir a WebP.
 * - Fotografies JPEG de les etiquetes: es reconverteixen a JPEG amb mozjpeg,
 *   progressiu i qualitat 86 (visualment igual, molt més lleugeres).
 *
 * Es pot executar tantes vegades com calgui: la font de veritat és sempre
 * l'original desat a assets-source/originals/, així que no hi ha pèrdua per
 * recompressió successiva. Només s'escriu si el resultat és més petit.
 */
import sharp from 'sharp';
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(root, 'public');
const BACKUP = join(root, 'assets-source', 'originals');

const PNG = [
  'LOGO_NEGRE.png',
  'LOGO_BLANC.png',
  'favicon.png',
  'favicon-512.png',
  'favicon-192.png',
  'apple-touch-icon.png',
  'Gernaches.png',
];

const JPEG = [
  'GIRONA.jpg',
  'GIRONA_CIUTAT.jpg',
  'BARCELONA.jpg',
  'TAMBOLIRE_BRUC.jpg',
  'LLEIDA.jpg',
  'SEGADORS.jpg',
  'TARRAGONA.jpg',
  'MANRESA.jpg',
  'VIC.jpg',
  'Girovins.jpg',
];

const kb = (n) => `${(n / 1024).toFixed(0)} kB`;

await mkdir(BACKUP, { recursive: true });

let before = 0;
let after = 0;

/**
 * @param {string} name
 * @param {(input: Buffer) => Promise<Buffer>} encode
 */
async function optimize(name, encode) {
  const file = join(PUBLIC, name);
  const backup = join(BACKUP, name);

  // La primera vegada es desa l'original; a partir d'aquí sempre es parteix
  // d'ell, no del fitxer ja comprimit.
  if (!existsSync(backup)) await copyFile(file, backup);

  const original = await readFile(backup);
  const current = (await stat(file)).size;
  const optimized = await encode(original);

  before += current;
  if (optimized.length < current) {
    await writeFile(file, optimized);
    after += optimized.length;
    console.log(
      `${name.padEnd(22)} ${kb(current).padStart(7)} -> ${kb(optimized.length).padStart(6)}`
    );
  } else {
    after += current;
    console.log(`${name.padEnd(22)} ${kb(current).padStart(7)}    (ja òptim)`);
  }
}

for (const name of PNG) {
  await optimize(name, (input) =>
    sharp(input).png({ palette: true, quality: 90, compressionLevel: 9, effort: 10 }).toBuffer()
  );
}

for (const name of JPEG) {
  await optimize(name, (input) =>
    sharp(input).jpeg({ quality: 86, mozjpeg: true, progressive: true }).toBuffer()
  );
}

// Els correus incrusten el logotip en base64 dins l'HTML i el mostren a
// 120-150 px d'ample. Servir-hi el PNG de 1280 px feia cada correu ~140 kB més
// gran (Gmail retalla els missatges grans). Aquí se'n fa una versió de 300 px
// (el doble del que es veu, per a pantalles retina).
const EMAIL_LOGOS = [
  ['LOGO_NEGRE.png', 'LOGO_NEGRE_email.png'],
  ['LOGO_BLANC.png', 'LOGO_BLANC_email.png'],
];

for (const [name, out] of EMAIL_LOGOS) {
  const input = await readFile(join(PUBLIC, name));
  const buffer = await sharp(input)
    .resize({ width: 300 })
    .png({ palette: true, quality: 90, compressionLevel: 9, effort: 10 })
    .toBuffer();
  await writeFile(join(PUBLIC, out), buffer);
  console.log(`${out.padEnd(22)} ${kb(buffer.length).padStart(7)}  (correu)`);
}

console.log(`\ntotal: ${kb(before)} -> ${kb(after)}`);
