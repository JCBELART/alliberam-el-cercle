import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * La foto de fondo de la portada va ser un JPEG de 3733 × 5600 px i 10 MB que
 * es descarregava a cada visita. Ara se serveixen versions AVIF/WebP de mides
 * raonables. Aquest test evita que hi torni a entrar un fitxer enorme sense
 * que ningú se n'adoni.
 */

const root = fileURLToPath(new URL('..', import.meta.url));
const at = (relative: string) => join(root, relative);
const read = (relative: string) => readFileSync(at(relative), 'utf8');

const MB = 1024 * 1024;

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

describe('foto de fons de la portada (optimitzada)', () => {
  it('la portada serveix AVIF i WebP amb srcset', () => {
    const page = read('app/page.tsx');
    expect(page).toContain('<picture>');
    expect(page).toContain('type="image/avif"');
    expect(page).toContain('type="image/webp"');
    expect(page).toContain('/img/botella-fondo-480.webp');
    expect(page).toContain('/img/botella-fondo-2400.avif');
    // El JPEG queda només com a última xarxa de seguretat.
    expect(page).toContain('src="/Botella_Fondo_Negro.jpg"');
  });

  it('existeixen totes les mides generades', () => {
    for (const width of [480, 720, 960, 1280, 1800, 2400]) {
      for (const ext of ['avif', 'webp']) {
        const file = at(`public/img/botella-fondo-${width}.${ext}`);
        expect(existsSync(file), file).toBe(true);
        expect(statSync(file).size, file).toBeGreaterThan(1000);
      }
    }
  });

  it('cap imatge de la portada supera els 500 kB', () => {
    for (const width of [480, 720, 960, 1280, 1800, 2400]) {
      for (const ext of ['avif', 'webp']) {
        const file = at(`public/img/botella-fondo-${width}.${ext}`);
        expect(statSync(file).size, file).toBeLessThan(500 * 1024);
      }
    }

    const jpg = at('public/Botella_Fondo_Negro.jpg');
    expect(statSync(jpg).size, jpg).toBeLessThan(500 * 1024);
  });

  it('cap fitxer de public supera els 3 MB', () => {
    const big = walk(at('public'))
      .map((file) => ({ file, size: statSync(file).size }))
      .filter((entry) => entry.size > 3 * MB);

    expect(big.map((entry) => `${entry.file} (${Math.round(entry.size / MB)} MB)`)).toEqual([]);
  });

  it("l'original a mida completa queda fora de public (no es desplega)", () => {
    expect(existsSync(at('assets-source/Botella_Fondo_Negro-original.jpg'))).toBe(true);
    expect(existsSync(at('public/img/Botella_Fondo_Negro-original.jpg'))).toBe(false);
  });
});
