/**
 * Genera les versions optimitzades de la foto de fons de la portada.
 *
 *   node scripts/optimize-images.mjs
 *
 * Entrada:  assets-source/Botella_Fondo_Negro-original.jpg  (mestre, no es desplega)
 * Sortida:  public/img/botella-fondo-<ample>.{avif,webp}
 *           public/Botella_Fondo_Negro.jpg  (JPEG lleuger: xarxes socials,
 *                                            pòster de /ar i imatge per defecte)
 */
import sharp from 'sharp';
import { mkdir, stat } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'assets-source', 'Botella_Fondo_Negro-original.jpg');
const OUT_DIR = join(root, 'public', 'img');
const JPG_OUT = join(root, 'public', 'Botella_Fondo_Negro.jpg');

const WIDTHS = [480, 720, 960, 1280, 1800, 2400];

const kb = (bytes) => `${(bytes / 1024).toFixed(0)} kB`;

const base = sharp(SRC).rotate();

await mkdir(OUT_DIR, { recursive: true });

const meta = await sharp(SRC).metadata();
console.log(`origen: ${meta.width}x${meta.height} (${kb((await stat(SRC)).size)})`);

for (const width of WIDTHS) {
  const pipeline = () => base.clone().resize({ width, withoutEnlargement: true });

  const avif = join(OUT_DIR, `botella-fondo-${width}.avif`);
  await pipeline().avif({ quality: 60, effort: 5 }).toFile(avif);

  const webp = join(OUT_DIR, `botella-fondo-${width}.webp`);
  await pipeline().webp({ quality: 82, effort: 6 }).toFile(webp);

  console.log(
    `${width}px  avif ${kb((await stat(avif)).size)}  webp ${kb((await stat(webp)).size)}`
  );
}

// JPEG lleuger: el fan servir les xarxes socials (Open Graph), el pòster de
// /ar i la imatge per defecte d'/experiencia.
await base.clone().resize({ width: 1280 }).jpeg({ quality: 82, mozjpeg: true }).toFile(JPG_OUT);
console.log(`JPEG ${kb((await stat(JPG_OUT)).size)} -> public/Botella_Fondo_Negro.jpg`);
