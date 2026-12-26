import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * PROHIBICIÓ ABSOLUTA (petició del client): en cap lloc del projecte es pot
 * posar "VIURE EXPERIÈNCIA" ni cap variant. L'experiència només s'assoleix
 * quan el client IMPRIMEIX el certificat que rep per correu i escaneja el QR.
 *
 * Aquest test falla si algú torna a introduir aquesta expressió.
 */

const root = fileURLToPath(new URL('..', import.meta.url));
const SCAN_DIRS = ['app', 'components', 'lib', 'public', 'tests'];
const EXTENSIONS = /\.(tsx?|jsx?|mjs|json|html|txt|xml|md)$/i;

const FORBIDDEN = [
  /viure\s+l?['’]?experi[eè]ncia/i,
  /viu\s+l?['’]?experi[eè]ncia/i,
  /viure\s+la\s+experi[eè]ncia/i,
];

function sourceFiles(dir: string): string[] {
  let found: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === 'node_modules' || entry === '.next') continue;
      found = found.concat(sourceFiles(full));
    } else if (EXTENSIONS.test(entry)) {
      found.push(full);
    }
  }
  return found;
}

describe('prohibició de "VIURE EXPERIÈNCIA"', () => {
  it('no apareix en cap fitxer del projecte', () => {
    const files = SCAN_DIRS.flatMap((dir) => sourceFiles(join(root, dir)))
      // Aquests fitxers contenen la pròpia expressió prohibida a la descripció.
      .filter(
        (file) =>
          !file.endsWith('no-viure-experiencia.test.ts') &&
          !file.endsWith('certificate-qr-copy.test.ts')
      );
    expect(files.length).toBeGreaterThan(0);

    const offenders: string[] = [];
    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      if (FORBIDDEN.some((pattern) => pattern.test(content))) {
        offenders.push(file.replace(root, ''));
      }
    }

    expect(offenders).toEqual([]);
  });
});
