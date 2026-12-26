import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SHIPPING_CENTS } from '../lib/pricing';
import {
  BOX_OF_SIX_PARCEL,
  FALLBACK_GROUPS,
  FALLBACK_OPTION,
  PACKLINK_MARGIN_CENTS,
  PACKLINK_ORIGIN_ZIP,
  SINGLE_BOTTLE_PARCEL,
  buildParcels,
  buildServicesQuery,
  parsePacklinkServices,
} from '../lib/shipping';

const at = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));
const read = (relative: string) => readFileSync(at(relative), 'utf8');

const sampleServices = [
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
  {
    id: 20571,
    carrier_name: 'Correos Express',
    name: 'Paq 24',
    price: { total_price: 5.98 },
    transit_hours: '24',
    delivery_to_parcelshop: false,
  },
  { id: 999, name: 'Sense preu' },
  null,
];

describe('buildParcels (regla acordada: cajas de 6 + sueltas con embalaje protector)', () => {
  it('una botella va en un único bulto protector', () => {
    expect(buildParcels(1)).toEqual([{ ...SINGLE_BOTTLE_PARCEL }]);
  });

  it('de 2 a 5 botellas van sueltas, cada una en su embalaje', () => {
    expect(buildParcels(5)).toHaveLength(5);
    expect(buildParcels(5).every((parcel) => parcel.weight === 1.3)).toBe(true);
  });

  it('seis botellas hacen una caja completa', () => {
    expect(buildParcels(6)).toEqual([{ ...BOX_OF_SIX_PARCEL }]);
  });

  it('siete botellas son una caja más un bulto suelto', () => {
    expect(buildParcels(7)).toEqual([{ ...BOX_OF_SIX_PARCEL }, { ...SINGLE_BOTTLE_PARCEL }]);
  });

  it('el pedido máximo son 20 cajas', () => {
    expect(buildParcels(120)).toHaveLength(20);
  });

  it('rechaza cantidades fuera de rango', () => {
    expect(() => buildParcels(0)).toThrow();
    expect(() => buildParcels(121)).toThrow();
    expect(() => buildParcels(1.5)).toThrow();
  });
});

describe('buildServicesQuery', () => {
  it('usa siempre el origen real de Castellbell y el destino del cliente', () => {
    const query = buildServicesQuery('28001', 7);
    expect(query.get('from[country]')).toBe('ES');
    expect(query.get('from[zip]')).toBe('08296');
    expect(query.get('to[country]')).toBe('ES');
    expect(query.get('to[zip]')).toBe('28001');
    expect(query.get('packages[0][weight]')).toBe('7.5');
    expect(query.get('packages[1][weight]')).toBe('1.3');
  });

  it('no incluye ninguna credencial en la URL', () => {
    const query = buildServicesQuery('08001', 1).toString();
    expect(query.toLowerCase()).not.toContain('authorization');
    expect(query.toLowerCase()).not.toContain('apikey');
  });

  it('rechaza códigos postales que no sean de 5 cifras', () => {
    expect(() => buildServicesQuery('ABC', 1)).toThrow();
    expect(() => buildServicesQuery('2800', 1)).toThrow();
  });
});

describe('parsePacklinkServices', () => {
  it('separa domicilio de recogida y ordena por precio', () => {
    const groups = parsePacklinkServices(sampleServices);
    expect(groups.home.map((option) => option.priceCents)).toEqual([643, 698]);
    expect(groups.pickup.map((option) => option.priceCents)).toEqual([539]);
    expect(groups.pickup[0].kind).toBe('pickup');
    expect(groups.home[0].label).toBe('Correos · Paq Standard Domicilio-Domicilio');
    expect(groups.home[1].transitHours).toBe(24);
  });

  it('acepta también la respuesta envuelta en services', () => {
    const groups = parsePacklinkServices({ services: sampleServices });
    expect(groups.home).toHaveLength(2);
    expect(groups.pickup).toHaveLength(1);
  });

  it('convierte el precio con IVA a céntimos sin perder decimales', () => {
    const groups = parsePacklinkServices([
      { id: 1, carrier_name: 'X', name: 'Y', price: { total_price: 7.28 }, delivery_to_parcelshop: false },
    ]);
    expect(groups.home[0].priceCents).toBe(828);
    expect(groups.home[0].currency).toBe('EUR');
  });

  it('añade exactamente 1 EUR de margen a TODAS las tarifas de Packlink', () => {
    expect(PACKLINK_MARGIN_CENTS).toBe(100);
    const groups = parsePacklinkServices(sampleServices);
    // Coste Packlink original: domicilio 5,43 y 5,98; recogida 4,39.
    expect(groups.home.map((option) => option.priceCents)).toEqual([543 + 100, 598 + 100]);
    expect(groups.pickup.map((option) => option.priceCents)).toEqual([439 + 100]);
  });

  it('ignora entradas sin precio o sin nombre', () => {
    const groups = parsePacklinkServices([{ id: 5, carrier_name: 'X', price: { total_price: 3 } }]);
    expect(groups.home).toHaveLength(0);
    expect(groups.pickup).toHaveLength(0);
  });
});

describe('respuesta de reserva', () => {
  it('mantiene el envío fijo actual si Packlink no responde', () => {
    expect(FALLBACK_OPTION.priceCents).toBe(SHIPPING_CENTS);
    expect(FALLBACK_GROUPS.home).toEqual([FALLBACK_OPTION]);
    expect(FALLBACK_GROUPS.pickup).toEqual([]);
  });
});

describe('protección del canal de WhatsApp', () => {
  it('la nueva ruta usa la variable de entorno y no lleva la clave escrita', () => {
    const route = read('../app/api/shipping/rates/route.ts');
    expect(route).toContain('process.env.PACKLINK_API_KEY');
    expect(route).not.toMatch(/[0-9a-fA-F]{64}/);
  });

  it('el origen real queda fijado en la librería de envíos', () => {
    expect(read('../lib/shipping.ts')).toContain(PACKLINK_ORIGIN_ZIP);
  });

  it('/whatsapp NO usa las tarifas de Packlink', () => {
    const whatsappPage = read('../app/whatsapp/page.tsx');
    expect(whatsappPage).not.toContain('/api/shipping/rates');
    expect(whatsappPage).not.toContain('lib/shipping');
    expect(whatsappPage).toContain('/api/whatsapp-order');
  });
});
