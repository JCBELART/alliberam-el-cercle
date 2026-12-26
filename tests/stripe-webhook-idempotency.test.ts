import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Regresión del pedido ALB-2026-QXJZDJ: Stripe reenvió el mismo evento y la
 * segunda invocación lanzó AlreadyExistsError al final del webhook, generando
 * dos correos de alerta falsos. El marcadOR debe reservarse de forma atómica
 * ANTES de procesar y un duplicado debe ser un éxito silencioso.
 */

const projectRoot = process.cwd();
let tempDir = '';
let originalCwd = '';

beforeAll(() => {
  originalCwd = process.cwd();
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elcercle-webhook-'));
  process.chdir(tempDir);
  vi.resetModules();
});

afterAll(() => {
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('idempotencia del webhook de Stripe', () => {
  it('un evento repetido se marca una sola vez y no se libera hasta que falla', async () => {
    const { hasWebhookEvent, markWebhookEvent, releaseWebhookEvent } = await import(
      '../lib/orders'
    );

    expect(await markWebhookEvent('evt_regresion_1', 'checkout.session.completed')).toBe(true);
    expect(await hasWebhookEvent('evt_regresion_1')).toBe(true);

    // El segundo intento es un duplicado: devuelve false, NO lanza excepción.
    expect(await markWebhookEvent('evt_regresion_1', 'checkout.session.completed')).toBe(false);

    // Si el procesamiento falló, se libera y el reintento de Stripe puede entrar.
    await releaseWebhookEvent('evt_regresion_1');
    expect(await hasWebhookEvent('evt_regresion_1')).toBe(false);
    expect(await markWebhookEvent('evt_regresion_1', 'checkout.session.completed')).toBe(true);
  });

  it('solo una de varias invocaciones concurrentes gana la reserva', async () => {
    const { markWebhookEvent } = await import('../lib/orders');
    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        markWebhookEvent('evt_regresion_concurrente', 'checkout.session.completed')
      )
    );
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it('la ruta reserva antes de procesar y libera si falla', () => {
    const route = fs.readFileSync(
      path.join(projectRoot, 'app/api/webhook/route.ts'),
      'utf8'
    );

    expect(route).toContain('const claimed = await markWebhookEvent(event.id, event.type)');
    expect(route).toContain('if (!claimed)');
    expect(route).toContain('await releaseWebhookEvent(event.id)');
    // El antiguo check-then-write (con ventana de carrera) ya no debe existir.
    expect(route).not.toContain('hasWebhookEvent');
  });
});
