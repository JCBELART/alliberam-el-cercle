import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * El buzón genérico antiguo se retiró de código, tests, documentación y
 * configuración. Este test impide que vuelva a aparecer por accidente.
 * La dirección se construye a trozos para que el propio test no la contenga.
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const retiredMailbox = ['hola', 'alliberamelcercle.digital'].join('@');

const skippedDirs = new Set([
  'node_modules',
  '.next',
  '.git',
  '.vercel',
  'coverage',
  'test-results',
]);
const textExtensions = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
  '.md',
  '.txt',
  '.html',
  '.css',
  '.yml',
  '.yaml',
  '.env',
]);
const envFiles = new Set(['.env', '.env.local', '.env.production', '.env.preview']);

const scannedFiles: string[] = [];

function walk(directory: string): void {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!skippedDirs.has(entry.name)) walk(path.join(directory, entry.name));
      continue;
    }

    const fullPath = path.join(directory, entry.name);
    const extension = path.extname(entry.name).toLowerCase();
    if (!textExtensions.has(extension) && !envFiles.has(entry.name)) continue;

    try {
      if (statSync(fullPath).size > 2_000_000) continue;
    } catch {
      continue;
    }
    scannedFiles.push(fullPath);
  }
}

walk(root);

describe('buzón retirado', () => {
  it('no aparece en ningún fichero de texto del proyecto', () => {
    expect(scannedFiles.length).toBeGreaterThan(0);
    const offenders = scannedFiles.filter((file) =>
      readFileSync(file, 'utf8').includes(retiredMailbox)
    );
    expect(offenders).toEqual([]);
  });
});
