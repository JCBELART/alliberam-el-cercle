import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Regresión de ALB-2026-LFHVGC: un checkout abandonado dejó un pedido
 * `pending_payment` para siempre al lado del pedido pagado real. Los pendientes
 * antiguos se cancelan solos y un doble clic reutiliza la sesión abierta.
 */

const projectRoot = process.cwd();
let tempDir = '';
let originalCwd = '';

const now = 1_793_500_000_000; // 2026-11-23 ~19:00 UTC

function baseOrder(id: string, createdAt: string, stripeSessionId?: string) {
  return {
    id,
    createdAt,
    updatedAt: createdAt,
    status: 'pending_payment' as const,
    paymentMethod: 'stripe' as const,
    customer: {
      name: 'EDUARDO GOMEZ ARACIL',
      email: 'egaracil@hotmail.com',
      phone: '',
      address: '',
      city: '',
      postalCode: '',
      country: 'ES',
    },
    invoice: null,
    quantities: { barcelona: 12 },
    wineTypes: { barcelona: 'NEGRE' as const },
    items: [],
    subtotal: 9180,
    shipping: 563,
    total: 9743,
    currency: 'EUR' as const,
    personalizedName: null,
    acceptsTerms: true,
    marketingConsent: false,
    stripeSessionId,
  };
}

beforeAll(() => {
  originalCwd = process.cwd();
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elcercle-pending-'));
  process.chdir(tempDir);
  vi.resetModules();
});

afterAll(() => {
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('pedidos pendientes de pago', () => {
  it('cancela los abandonados y reutiliza la sesión aún abierta', async () => {
    const { writeJson } = await import('../lib/storage');
    const {
      cancelStalePendingOrders,
      findReusablePendingStripeOrder,
      getOrder,
    } = await import('../lib/orders');

    const old = new Date(now - 31 * 60 * 1000).toISOString();
    const recent = new Date(now - 3 * 60 * 1000).toISOString();

    await writeJson('orders/ALB-2026-OLD1.json', baseOrder('ALB-2026-OLD1', old, 'cs_old'), {
      createOnly: true,
    });
    await writeJson('orders/ALB-2026-NEW1.json', baseOrder('ALB-2026-NEW1', recent, 'cs_new'), {
      createOnly: true,
    });
    await writeJson(
      'orders/ALB-2026-PAID1.json',
      { ...baseOrder('ALB-2026-PAID1', old, 'cs_paid'), status: 'paid' },
      { createOnly: true }
    );

    const cancelled = await cancelStalePendingOrders(now);
    expect(cancelled).toContain('ALB-2026-OLD1');
    expect((await getOrder('ALB-2026-OLD1'))?.status).toBe('cancelled');
    expect((await getOrder('ALB-2026-NEW1'))?.status).toBe('pending_payment');
    expect((await getOrder('ALB-2026-PAID1'))?.status).toBe('paid');

    const reusable = await findReusablePendingStripeOrder('EGARACIL@HOTMAIL.COM', 9743, now);
    expect(reusable?.id).toBe('ALB-2026-NEW1');
  });

  it('el checkout reutiliza la sesión abierta en vez de crear otro pedido', () => {
    const route = fs.readFileSync(path.join(projectRoot, 'app/api/checkout/route.ts'), 'utf8');
    const orders = fs.readFileSync(path.join(projectRoot, 'lib/orders.ts'), 'utf8');

    expect(route).toContain('findReusablePendingStripeOrder');
    expect(route).toContain('previous.status === \'open\'');
    expect(orders).toContain('cancelStalePendingOrders');
    expect(orders).toContain('STALE_PENDING_MS');
  });
});
