import { describe, expect, it } from 'vitest';
import { MAX_BOTTLES_PER_ORDER } from '../lib/pricing';
import { buildAllocationInputs, parseCheckoutBody, ValidationError } from '../lib/validation';

const validBody = () => ({
  quantities: { barcelona: 2 },
  wineTypes: { barcelona: 'NEGRE' },
  customer: {
    name: 'Joan Carles Beltran',
    email: 'JOAN@EXAMPLE.COM',
    phone: '640 543 626',
    address: 'Calle Moriles 8',
    city: 'Velez-Malaga',
    postalCode: '29740',
    country: 'es',
  },
  acceptsTerms: true,
});

describe('parseCheckoutBody', () => {
  it('normaliza el pedido válido', () => {
    const input = parseCheckoutBody(validBody());
    expect(input.totalBottles).toBe(2);
    expect(input.customer.name).toBe('JOAN CARLES BELTRAN');
    expect(input.customer.email).toBe('joan@example.com');
    expect(input.customer.country).toBe('ES');
    expect(input.quantities.barcelona).toBe(2);
    expect(input.wineTypes.barcelona).toBe('NEGRE');
  });

  it('rechaza sin condiciones aceptadas', () => {
    expect(() => parseCheckoutBody({ ...validBody(), acceptsTerms: false })).toThrow(
      ValidationError
    );
  });

  it('rechaza sin botellas', () => {
    expect(() =>
      parseCheckoutBody({ ...validBody(), quantities: {} })
    ).toThrow(/almenys una ampolla/);
  });

  it('rechaza más del máximo permitido', () => {
    expect(() =>
      parseCheckoutBody({
        ...validBody(),
        quantities: { barcelona: MAX_BOTTLES_PER_ORDER + 1 },
      })
    ).toThrow(/contacta directament/);
  });

  it('rechaza email inválido', () => {
    const body = validBody();
    body.customer.email = 'no-es-un-email';
    expect(() => parseCheckoutBody(body)).toThrow(/correu/);
  });

  it('rechaza nombre sin apellido', () => {
    const body = validBody();
    body.customer.name = 'Joan';
    expect(() => parseCheckoutBody(body)).toThrow(/nom i els cognoms/);
  });

  it('rechaza dirección sin número', () => {
    const body = validBody();
    body.customer.address = 'Calle Moriles';
    expect(() => parseCheckoutBody(body)).toThrow(/número/);
  });

  it('exige NIF válido cuando se pide factura', () => {
    const body = {
      ...validBody(),
      needsInvoice: true,
      invoice: { invoiceName: 'ACME SL', taxId: '123' },
    };
    expect(() => parseCheckoutBody(body)).toThrow(/NIF/);
  });

  it('acepta factura con NIF válido', () => {
    const body = {
      ...validBody(),
      needsInvoice: true,
      invoice: { invoiceName: 'ACME SL', taxId: 'B16449233' },
    };
    const input = parseCheckoutBody(body);
    expect(input.invoice?.taxId).toBe('B16449233');
  });

  it('solo permite personalizar con 6 o más botellas', () => {
    const few = parseCheckoutBody({
      ...validBody(),
      personalizedName: 'Marta',
    });
    expect(few.personalizedName).toBeNull();

    const many = parseCheckoutBody({
      ...validBody(),
      quantities: { barcelona: 6 },
      personalizedName: 'Marta',
    });
    expect(many.personalizedName).toBe('MARTA');
  });

  it('elimina caracteres de control del texto libre', () => {
    const body = validBody();
    body.customer.name = 'Joan\u0000 Carles Beltran';
    expect(parseCheckoutBody(body).customer.name).toBe('JOAN CARLES BELTRAN');
  });
});

describe('buildAllocationInputs', () => {
  it('expande las cantidades en una entrada por botella', () => {
    const inputs = buildAllocationInputs(
      { barcelona: 2, girona: 1 },
      { barcelona: 'NEGRE', girona: 'BLANC' }
    );
    expect(inputs).toHaveLength(3);
    expect(inputs.filter((item) => item.labelId === 'barcelona')).toHaveLength(2);
    expect(inputs.find((item) => item.labelId === 'girona')?.wineType).toBe('BLANC');
  });

  it('usa el tipo por defecto si no se indica', () => {
    const inputs = buildAllocationInputs({ barcelona: 1 }, {});
    expect(inputs[0].wineType).toBe('BLANC');
  });
});
