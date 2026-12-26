import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));
const read = (relative: string) => readFileSync(at(relative), 'utf8');

describe('selector de transportista en la web general', () => {
  const page = read('../app/page.tsx');

  it('consulta las tarifas reales al escribir el código postal', () => {
    expect(page).toContain('/api/shipping/rates?postalCode=');
    expect(page).toContain('totalBottles=');
    expect(page).toContain('formData.postalCode');
  });

  it('usa el precio de la opción elegida en lugar del 5,50 fijo', () => {
    expect(page).toContain(
      'const shippingCost = selectedShipping ? selectedShipping.priceCents / 100 : 5.50;'
    );
    expect(page).toContain('const grandTotal = subtotal > 0 ? subtotal + shippingCost : 0;');
  });

  it('muestra los dos grupos: domicilio y recogida en punto', () => {
    expect(page).toContain("(['home', 'pickup'] as const)");
    expect(page).toContain("kind === 'home' ? 'A DOMICILI' : 'RECOLLIDA EN PUNT'");
  });

  it('envía la opción elegida al checkout para que el servidor la verifique', () => {
    expect(page).toContain('shipping: selectedShipping');
    expect(page).toContain('priceCents: selectedShipping.priceCents');
    expect(page).toContain("'/api/checkout'");
  });

  it('mantiene el envío fijo como reserva si Packlink no responde', () => {
    expect(page).toContain('shippingFallback');
    expect(page).toContain('data.fallback');
    expect(page).toContain('No hem pogut consultar les tarifes');
  });

  it('no rompe la compra con Bizum', () => {
    expect(page).toContain("'/api/manual-order'");
    expect(page).toContain("channel: 'bizum'");
    expect(page).toContain('640 543 624');
  });

  it('NO introduce tarifas de Packlink en el canal de WhatsApp', () => {
    const whatsapp = read('../app/whatsapp/page.tsx');
    expect(whatsapp).not.toContain('/api/shipping/rates');
    expect(whatsapp).not.toContain('shippingGroups');
    expect(whatsapp).toContain("const shippingCost = 5.50;");
    expect(whatsapp).toContain('/api/whatsapp-order');
  });
});
