import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Pruebas de integración con almacenamiento real en disco (carpeta temporal).
 *
 * Se cambia el directorio de trabajo ANTES de importar los módulos para que
 * `lib/storage.ts` resuelva `.data/` dentro del directorio temporal y no toque
 * los datos locales del proyecto.
 */

let tempDir = '';
let originalCwd = '';

beforeAll(() => {
  originalCwd = process.cwd();
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elcercle-test-'));
  process.chdir(tempDir);
  vi.resetModules();
});

afterAll(() => {
  process.chdir(originalCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('numeración fiscal', () => {
  it('asigna correlativos, separa series y es idempotente', async () => {
    const { assignFiscalNumber } = await import('../lib/invoice-numbering');
    const date = new Date('2026-05-01T10:00:00Z');

    const first = await assignFiscalNumber({
      orderId: 'ALB-2026-TEST01',
      kind: 'invoice',
      date,
    });
    expect(first).toBe('A-2026-000001');

    // Reintento del webhook/correo: mismo número, no se quema otro.
    const again = await assignFiscalNumber({
      orderId: 'ALB-2026-TEST01',
      kind: 'invoice',
      date,
    });
    expect(again).toBe('A-2026-000001');

    const second = await assignFiscalNumber({
      orderId: 'ALB-2026-TEST02',
      kind: 'invoice',
      date,
    });
    expect(second).toBe('A-2026-000002');

    const credit = await assignFiscalNumber({
      orderId: 'ALB-2026-TEST01',
      kind: 'creditNote',
      reference: 'ch_test_1',
      date,
    });
    expect(credit).toBe('R-2026-000001');

    const creditAgain = await assignFiscalNumber({
      orderId: 'ALB-2026-TEST01',
      kind: 'creditNote',
      reference: 'ch_test_1',
      date,
    });
    expect(creditAgain).toBe('R-2026-000001');
  });

  it('no renumera facturas antiguas ya emitidas con FC-', async () => {
    const { ensureInvoiceNumber } = await import('../lib/invoice-numbering');
    const { writeJson } = await import('../lib/storage');
    const { assignFiscalNumber } = await import('../lib/invoice-numbering');

    const legacyId = 'ALB-2026-LEGACY';
    const created = '2026-03-15T09:00:00.000Z';
    await writeJson(`orders/${legacyId}.json`, {
      id: legacyId,
      createdAt: created,
      updatedAt: created,
      status: 'paid',
      paymentMethod: 'stripe',
      customer: {
        name: 'CLIENT ANTIC',
        email: 'antic@example.com',
        phone: '640543626',
        address: 'Carrer Vell 2',
        city: 'Girona',
        postalCode: '17001',
        country: 'ES',
      },
      invoice: {
        name: 'CLIENT ANTIC SL',
        taxId: 'B16449233',
        address: 'Carrer Vell 2',
        city: 'Girona',
        postalCode: '17001',
      },
      quantities: {},
      wineTypes: {},
      items: [],
      subtotal: 750,
      shipping: 0,
      total: 750,
      currency: 'EUR',
      personalizedName: null,
      acceptsTerms: true,
      marketingConsent: false,
    });

    const legacyOrder = await import('../lib/orders').then((module) =>
      module.getOrder(legacyId)
    );
    expect(legacyOrder).not.toBeNull();

    const updated = await ensureInvoiceNumber(legacyOrder!);
    expect(updated.invoiceNumber).toBe('FC-2026-LEGACY');

    // El contador de la sèrie A no se ve afectado por la factura antigua.
    const next = await assignFiscalNumber({
      orderId: 'ALB-2026-TEST03',
      kind: 'invoice',
      date: new Date('2026-05-01T10:00:00Z'),
    });
    expect(next).toBe('A-2026-000003');
  });
});

describe('supresión de datos (RGPD)', () => {
  it('anonimiza el pedido, elimina leads y conserva la factura', async () => {
    const { createOrder, createLead, createTokenRecords, getOrder, listLeads } =
      await import('../lib/orders');
    const { createErasureRequest, executeErasure, listErasureRequests } =
      await import('../lib/erasure');

    const customer = {
      name: 'MARTA PUIG',
      email: 'marta@example.com',
      phone: '640543626',
      address: 'Carrer Major 1',
      city: 'Girona',
      postalCode: '17001',
      country: 'ES',
    };

    const order = await createOrder({
      status: 'paid',
      paymentMethod: 'stripe',
      customer,
      invoice: {
        name: 'MARTA PUIG',
        taxId: '12345678Z',
        address: 'Carrer Major 1',
        city: 'Girona',
        postalCode: '17001',
      },
      quantities: { barcelona: 1 },
      wineTypes: { barcelona: 'BLANC' },
      items: [
        {
          labelId: 'barcelona',
          labelName: 'Montserrat',
          wineType: 'BLANC',
          serial: 1,
          batch: 1,
          token: 'abcdefghijklmnop123456',
        },
      ],
      subtotal: 750,
      shipping: 550,
      total: 1300,
      currency: 'EUR',
      personalizedName: 'MARTA',
      acceptsTerms: true,
      marketingConsent: true,
      invoiceNumber: 'A-2026-000001',
    });

    await createTokenRecords(order);
    await createLead({
      name: 'MARTA PUIG',
      email: 'marta@example.com',
      phone: '640543626',
      source: 'test',
      consent: true,
    });
    await createLead({
      name: 'OTRA PERSONA',
      email: 'otra@example.com',
      source: 'test',
      consent: true,
    });

    await createErasureRequest({ email: 'marta@example.com', orderId: order.id });

    const result = await executeErasure(order.id, 'test-admin');
    expect(result.deletedLeads).toBe(1);
    expect(result.tokensAnonymized).toBe(1);

    const updated = await getOrder(order.id);
    expect(updated).not.toBeNull();
    expect(updated?.customer.name).toBe('CLIENT ANONIMITZAT');
    expect(updated?.customer.email).toBe(`anon-${order.id.toLowerCase()}@anonimitzat.invalid`);
    expect(updated?.customer.phone).toBe('');
    expect(updated?.personalizedName).toBeNull();
    expect(updated?.marketingConsent).toBe(false);
    expect(updated?.invoice?.taxId).toBe('12345678Z');
    expect(updated?.invoiceNumber).toBe('A-2026-000001');
    expect(updated?.dataErasure?.actor).toBe('test-admin');

    const leads = await listLeads();
    expect(leads).toHaveLength(1);
    expect(leads[0].email).toBe('otra@example.com');

    const requests = await listErasureRequests();
    expect(requests[0].status).toBe('completed');

    // Segunda ejecución: no duplica ni rompe nada.
    const again = await executeErasure(order.id, 'test-admin');
    expect(again.deletedLeads).toBe(0);
    expect(again.tokensAnonymized).toBe(0);
  });
});
