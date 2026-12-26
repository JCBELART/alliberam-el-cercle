import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SHIPPING_CENTS } from '../lib/pricing';
import { resolveShippingForCheckout } from '../lib/shipping-server';
import { parseCheckoutBody } from '../lib/validation';

const { alertMock } = vi.hoisted(() => ({
  alertMock: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('../lib/monitoring', () => ({
  alert: alertMock,
  logEvent: vi.fn(),
  captureError: vi.fn().mockResolvedValue(undefined),
}));

const at = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));
const read = (relative: string) => readFileSync(at(relative), 'utf8');

const packlinkResponse = {
  services: [
    {
      id: 23811,
      carrier_name: 'Correos',
      name: 'Paq Standard Oficina-Oficina',
      price: { total_price: 4.39 },
      transit_hours: '72',
      delivery_to_parcelshop: true,
    },
    {
      id: 20679,
      carrier_name: 'Correos',
      name: 'Paq Standard Domicilio-Domicilio',
      price: { total_price: 5.43 },
      transit_hours: '72',
      delivery_to_parcelshop: false,
    },
  ],
};

function mockPacklink(body: unknown = packlinkResponse, ok = true) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok,
    json: async () => body,
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  alertMock.mockClear();
});

describe('resolveShippingForCheckout (verificación en servidor)', () => {
  it('ignora el precio del navegador y usa el que dice Packlink', async () => {
    vi.stubEnv('PACKLINK_API_KEY', 'clave-de-prueba');
    const fetchMock = mockPacklink();

    const result = await resolveShippingForCheckout('20679', '28001', 1);

    expect(result.verified).toBe(true);
    expect(result.priceCents).toBe(643); // 5,43 de coste + 1 EUR de margen
    expect(result.kind).toBe('home');
    expect(result.optionId).toBe('20679');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain('from%5Bzip%5D=08296');
    expect(url).toContain('to%5Bzip%5D=28001');
  });

  it('acepta también una opción de recogida en punto', async () => {
    vi.stubEnv('PACKLINK_API_KEY', 'clave-de-prueba');
    mockPacklink();

    const result = await resolveShippingForCheckout('23811', '28001', 1);

    expect(result.verified).toBe(true);
    expect(result.priceCents).toBe(539); // 4,39 de coste + 1 EUR de margen
    expect(result.kind).toBe('pickup');
    expect(alertMock).not.toHaveBeenCalled();
  });

  it('cae al fijo de 5,50 € si la opción ya no existe', async () => {
    vi.stubEnv('PACKLINK_API_KEY', 'clave-de-prueba');
    mockPacklink();

    const result = await resolveShippingForCheckout('option-manipulada', '28001', 1);

    expect(result.verified).toBe(false);
    expect(result.priceCents).toBe(SHIPPING_CENTS);
    expect(alertMock).toHaveBeenCalledWith(
      'warning',
      'Envío a 5,50 €: Packlink no ha dado tarifa',
      expect.objectContaining({ reason: 'opcion_no_disponible' })
    );
  });

  it('cae al fijo si no hay clave API', async () => {
    vi.stubEnv('PACKLINK_API_KEY', '');
    const fetchMock = mockPacklink();

    const result = await resolveShippingForCheckout('20679', '28001', 1);

    expect(result.priceCents).toBe(SHIPPING_CENTS);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(alertMock).toHaveBeenCalledWith(
      'warning',
      'Envío a 5,50 €: Packlink no ha dado tarifa',
      expect.objectContaining({ reason: 'sin_tarifas' })
    );
  });

  it('cae al fijo si Packlink responde error', async () => {
    vi.stubEnv('PACKLINK_API_KEY', 'clave-de-prueba');
    mockPacklink({}, false);

    const result = await resolveShippingForCheckout('20679', '28001', 1);

    expect(result.priceCents).toBe(SHIPPING_CENTS);
    expect(result.verified).toBe(false);
    expect(alertMock).toHaveBeenCalledWith(
      'warning',
      'Envío a 5,50 €: Packlink no ha dado tarifa',
      expect.objectContaining({ reason: 'sin_tarifas' })
    );
  });

  it('cae al fijo si no se eligió ninguna opción', async () => {
    vi.stubEnv('PACKLINK_API_KEY', 'clave-de-prueba');
    const fetchMock = mockPacklink();

    const result = await resolveShippingForCheckout(null, '28001', 1);

    expect(result.priceCents).toBe(SHIPPING_CENTS);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(alertMock).toHaveBeenCalledWith(
      'warning',
      'Envío a 5,50 €: Packlink no ha dado tarifa',
      expect.objectContaining({ reason: 'sin_seleccion' })
    );
  });

  it('limita el nombre que se envía a Stripe', async () => {
    vi.stubEnv('PACKLINK_API_KEY', 'clave-de-prueba');
    mockPacklink({
      services: [
        {
          id: 1,
          carrier_name: 'C'.repeat(40),
          name: 'N'.repeat(40),
          price: { total_price: 6 },
          delivery_to_parcelshop: false,
        },
      ],
    });

    const result = await resolveShippingForCheckout('1', '28001', 1);

    expect(result.displayName.length).toBe(50);
  });
});

describe('checkout con tarifa elegida', () => {
  const baseBody = () => ({
    quantities: { barcelona: 2 },
    wineTypes: { barcelona: 'NEGRE' },
    customer: {
      name: 'Joan Carles Beltran',
      email: 'joan@example.com',
      phone: '640 543 626',
      address: 'Calle Moriles 8',
      city: 'Velez-Malaga',
      postalCode: '29740',
      country: 'ES',
    },
    acceptsTerms: true,
  });

  it('extrae el id elegido pero no el precio que manda el navegador', () => {
    const input = parseCheckoutBody({
      ...baseBody(),
      shipping: {
        id: '20679',
        priceCents: 1,
        carrier: 'Falso',
        name: 'Manipulado',
      },
    });
    expect(input.shippingOptionId).toBe('20679');
    expect(JSON.stringify(input)).not.toContain('Manipulado');
    expect(JSON.stringify(input)).not.toContain('"priceCents":1');
  });

  it('funciona igual si no viene selección de envío', () => {
    expect(parseCheckoutBody(baseBody()).shippingOptionId).toBeNull();
  });

  it('la ruta de checkout no usa el importe fijo de Stripe', () => {
    const route = read('../app/api/checkout/route.ts');
    expect(route).toContain('resolveShippingForCheckout');
    expect(route).toContain('fixed_amount: { amount: shipping.priceCents');
    expect(route).toContain('display_name: shipping.displayName');
    expect(route).not.toContain('amount: SHIPPING_CENTS');
    expect(route).toContain('shippingChoice:');
  });

  it('/whatsapp sigue usando su importe fijo y su propia ruta', () => {
    const whatsapp = read('../app/whatsapp/page.tsx');
    const whatsappApi = read('../app/api/whatsapp-order/route.ts');
    expect(whatsapp).toContain('const shippingCost = 5.50;');
    expect(whatsappApi).not.toContain('resolveShippingForCheckout');
    expect(whatsappApi).not.toContain('PACKLINK_API_KEY');
  });

  it('Bizum cobra la tarifa elegida, pero el canal WhatsApp sigue fijo', () => {
    const manual = read('../app/api/manual-order/route.ts');
    expect(manual).toContain('resolveShippingForCheckout');
    expect(manual).toContain("channel === 'bizum'");
    expect(manual).toContain('totalCents: subtotalCents + shipping.priceCents');
    expect(manual).toContain('640 543 624');
  });
});
