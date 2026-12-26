import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));
const read = (relative: string) => readFileSync(at(relative), 'utf8');

const getOrderMock = vi.fn();
const updateOrderMock = vi.fn();
const captureErrorMock = vi.fn().mockResolvedValue(undefined);
const alertMock = vi.fn().mockResolvedValue(undefined);

vi.mock('../lib/orders', () => ({
  getOrder: (...args: unknown[]) => getOrderMock(...args),
  updateOrder: (...args: unknown[]) => updateOrderMock(...args),
}));

vi.mock('../lib/monitoring', () => ({
  captureError: (...args: unknown[]) => captureErrorMock(...args),
  alert: (...args: unknown[]) => alertMock(...args),
}));

import { createPacklinkDraft, createShipmentSafelyForOrder } from '../lib/packlink-shipments';

const paidOrder = () => ({
  id: 'ALB-2026-TEST',
  status: 'paid',
  quantities: { barcelona: 7 },
  wineTypes: { barcelona: 'NEGRE' },
  customer: {
    name: 'JOAN CARLES BELTRAN',
    email: 'joan@example.com',
    phone: '640543626',
    address: 'Carrer Bauma 51',
    city: 'Madrid',
    postalCode: '28001',
    country: 'ES',
  },
  subtotal: 5250,
  shipping: 686,
  total: 5936,
  shippingChoice: {
    optionId: '21029',
    carrier: 'Zeleris',
    name: 'Día siguiente',
    kind: 'home',
    priceCents: 686,
    transitHours: 24,
    verified: true,
  },
});

function mockFetch(reference = 'ES00019732CF') {
  const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
    if (String(url).endsWith('/labels')) {
      return {
        ok: true,
        json: async () => [{ url: 'https://example.com/etiqueta.pdf' }],
      };
    }
    return { ok: true, json: async () => ({ shipment_reference: reference }) };
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('PACKLINK_API_KEY', 'clave-de-prueba');
  vi.stubEnv('ADMIN_NOTIFY_EMAIL', 'admin@example.com');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('createPacklinkDraft', () => {
  it('crea un borrador con el origen real, los bultos correctos y el servicio elegido', async () => {
    const fetchMock = mockFetch();

    const result = await createPacklinkDraft(paidOrder() as never);

    expect(result.reference).toBe('ES00019732CF');
    expect(result.labelUrl).toBe('https://example.com/etiqueta.pdf');

    const calls = fetchMock.mock.calls as Array<[string, RequestInit]>;
    expect(calls).toHaveLength(2);
    expect(calls[0][1].method).toBe('POST');
    expect(String(calls[0][0])).toBe('https://api.packlink.com/v1/shipments');

    const payload = JSON.parse(String(calls[0][1].body));
    expect(payload.from.zip_code).toBe('08296');
    expect(payload.from.city).toBe('CASTELLBELL I EL VILAR');
    expect(payload.to.zip_code).toBe('28001');
    expect(payload.to.name).toBe('JOAN');
    expect(payload.to.surname).toBe('CARLES BELTRAN');
    // 7 botellas = 1 caja de 6 + 1 bulto suelto.
    expect(payload.packages).toHaveLength(2);
    expect(payload.packages.map((p: { weight: number }) => p.weight)).toEqual([7.5, 1.3]);
    expect(payload.service_id).toBe(21029);
    expect(payload.shipment_custom_reference).toBe('ALB-2026-TEST');
  });

  it('NUNCA llama al endpoint de compra de etiquetas', async () => {
    const fetchMock = mockFetch();
    await createPacklinkDraft(paidOrder() as never);
    const urls = (fetchMock.mock.calls as Array<[string]>).map((call) => call[0]).join(' ');
    expect(urls).not.toMatch(/purchase|buy|label\/purchase/i);
  });

  it('se niega si la tarifa no está verificada', async () => {
    const order = paidOrder();
    order.shippingChoice.verified = false;
    await expect(createPacklinkDraft(order as never)).rejects.toThrow(/verificada/);
  });

  it('se niega si el transportista elegido no es un servicio numérico', async () => {
    const order = paidOrder();
    order.shippingChoice.optionId = 'standard-fixed';
    await expect(createPacklinkDraft(order as never)).rejects.toThrow(/servicio de Packlink/);
  });

  it('falla con detalle si Packlink rechaza el borrador', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 400, text: async () => 'service_id inválido' })
    );
    await expect(createPacklinkDraft(paidOrder() as never)).rejects.toThrow(/400/);
  });
});

describe('createShipmentSafelyForOrder', () => {
  it('guarda la referencia en el pedido', async () => {
    mockFetch();
    getOrderMock.mockResolvedValue(paidOrder());
    updateOrderMock.mockImplementation(async (_id, fn) => fn(paidOrder()));

    await createShipmentSafelyForOrder('ALB-2026-TEST');

    expect(updateOrderMock).toHaveBeenCalledTimes(1);
    const saved = updateOrderMock.mock.calls[0][1](paidOrder());
    expect(saved.packlinkShipmentReference).toBe('ES00019732CF');
    expect(saved.packlinkLabelUrl).toBe('https://example.com/etiqueta.pdf');
  });

  it('no crea otro envío si ya existe una referencia', async () => {
    const fetchMock = mockFetch();
    const order = { ...paidOrder(), packlinkShipmentReference: 'ES00019732CF' };
    getOrderMock.mockResolvedValue(order);

    await createShipmentSafelyForOrder('ALB-2026-TEST');

    expect(fetchMock).not.toHaveBeenCalled();
    expect(updateOrderMock).not.toHaveBeenCalled();
  });

  it('no crea envío NI avisa de Packlink en pedidos de /whatsapp', async () => {
    const fetchMock = mockFetch();
    getOrderMock.mockResolvedValue({
      ...paidOrder(),
      paymentMethod: 'whatsapp',
      status: 'confirmed',
      shippingChoice: undefined,
    });

    await createShipmentSafelyForOrder('ALB-2026-TEST');

    expect(fetchMock).not.toHaveBeenCalled();
    expect(captureErrorMock).not.toHaveBeenCalled();
    expect(alertMock).not.toHaveBeenCalled();
    expect(updateOrderMock).not.toHaveBeenCalled();
  });

  it('ignora un shippingChoice accidental en un pedido de WhatsApp', async () => {
    const fetchMock = mockFetch();
    getOrderMock.mockResolvedValue({
      ...paidOrder(),
      paymentMethod: 'whatsapp',
      status: 'confirmed',
    });

    await createShipmentSafelyForOrder('ALB-2026-TEST');

    expect(fetchMock).not.toHaveBeenCalled();
    expect(alertMock).not.toHaveBeenCalled();
  });

  it('no crea envío si la web general no obtuvo tarifa verificada', async () => {
    const fetchMock = mockFetch();
    getOrderMock.mockResolvedValue({ ...paidOrder(), shippingChoice: undefined });

    await createShipmentSafelyForOrder('ALB-2026-TEST');

    expect(fetchMock).not.toHaveBeenCalled();
    expect(alertMock).not.toHaveBeenCalled();
  });

  it('sí crea el borrador en la web general (Bizum con tarifa verificada)', async () => {
    mockFetch();
    getOrderMock.mockResolvedValue({
      ...paidOrder(),
      paymentMethod: 'bizum',
      status: 'confirmed',
    });
    updateOrderMock.mockImplementation(async (_id, fn) => fn(paidOrder()));

    await createShipmentSafelyForOrder('ALB-2026-TEST');

    expect(updateOrderMock).toHaveBeenCalledTimes(1);
    const saved = updateOrderMock.mock.calls[0][1](paidOrder());
    expect(saved.packlinkShipmentReference).toBe('ES00019732CF');
  });

  it('no crea envío mientras el pedido esté pendiente de pago', async () => {
    const fetchMock = mockFetch();
    getOrderMock.mockResolvedValue({ ...paidOrder(), status: 'pending_payment' });

    await createShipmentSafelyForOrder('ALB-2026-TEST');

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('nunca lanza: registra el error y deja la venta intacta', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('red caída')));
    getOrderMock.mockResolvedValue(paidOrder());
    updateOrderMock.mockImplementation(async (_id, fn) => fn(paidOrder()));

    await expect(createShipmentSafelyForOrder('ALB-2026-TEST')).resolves.toBeUndefined();
    expect(captureErrorMock).toHaveBeenCalled();
    expect(alertMock).toHaveBeenCalled();
    const saved = updateOrderMock.mock.calls[0][1](paidOrder());
    expect(saved.packlinkShipmentError).toContain('red caída');
  });
});

describe('enganche con el pago', () => {
  it('el webhook de Stripe crea el envío tras el pago', () => {
    const webhook = read('../app/api/webhook/route.ts');
    expect(webhook).toContain("import { createShipmentSafelyForOrder }");
    expect(webhook).toContain('await createShipmentSafelyForOrder(paidOrder.id)');
  });

  it('la confirmación de Bizum también lo crea, pero la de WhatsApp no', () => {
    const admin = read('../lib/admin-orders.ts');
    expect(admin).toContain('createShipmentSafelyForOrder');
    expect(admin).toContain('await createShipmentSafelyForOrder(current.id);');
    expect(admin).toContain("current.paymentMethod !== 'whatsapp'");
  });

  it('/whatsapp sigue sin tarifas ni envíos de Packlink', () => {
    const whatsappApi = read('../app/api/whatsapp-order/route.ts');
    expect(whatsappApi).not.toContain('packlink');
    expect(whatsappApi).not.toContain('createShipmentSafelyForOrder');
    expect(whatsappApi).toContain("status: 'pending_whatsapp'");
  });
});
