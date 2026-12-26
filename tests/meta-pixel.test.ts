import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Meta Pixel: s'installa sense ID escrit al codi, només amb consentiment i
 * mai a les zones privades (/ar i /admin).
 */

const at = (relative: string) =>
  fileURLToPath(new URL(relative, import.meta.url));

const read = (relative: string) => readFileSync(at(relative), 'utf8');

describe('Meta Pixel', () => {
  it('està instal·lat al layout i no té cap ID escrit al codi', () => {
    const layout = read('../app/layout.tsx');
    expect(layout).toContain('MetaPixel');
    expect(layout).toContain('<MetaPixel />');

    const pixel = read('../components/MetaPixel.tsx');
    expect(pixel).toContain('NEXT_PUBLIC_META_PIXEL_ID');
    // L'ID ve de Vercel: cap literal de 15 dígits al codi.
    expect(pixel).not.toMatch(/\b\d{15}\b/);
  });

  it('només es carrega amb consentiment de cookies', () => {
    const pixel = read('../components/MetaPixel.tsx');
    expect(pixel).toContain("localStorage.getItem('elcercle_cookies')");
    expect(pixel).toContain("choice === 'all' || choice === '1'");
    expect(pixel).toContain("elcercle-cookies-choice");
    expect(pixel).toContain("connect.facebook.net/en_US/fbevents.js");
    expect(pixel).toContain("fbq?.('init', PIXEL_ID)");
    expect(pixel).toContain("fbq?.('track', 'PageView')");
  });

  it('no es carrega a les zones privades ni sense ID', () => {
    const pixel = read('../components/MetaPixel.tsx');
    expect(pixel).toContain('/^\\/(ar|admin)(\\/|$)/');
    expect(pixel).toContain("if (!PIXEL_ID || isPrivatePath(pathname)) return;");
    // Sense <noscript> img: això enviaria dades sense consentiment.
    expect(pixel).not.toContain('<noscript');
  });

  it('l’esdeveniment de compra també s’envia a Meta', () => {
    const analytics = read('../lib/analytics.ts');
    expect(analytics).toContain("fbq('track', 'Purchase'");
    expect(analytics).toContain('content_ids');
  });
});
