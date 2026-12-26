import { MAX_BOTTLES_PER_ORDER, SHIPPING_CENTS } from './pricing';

/** Origen real de envío: casa del titular, SIEMPRE el mismo. La dirección de Málaga es solo legal/fiscal. */
export const PACKLINK_ORIGIN_COUNTRY = 'ES';
export const PACKLINK_ORIGIN_ZIP = '08296';
export const PACKLINK_API_BASE = 'https://api.packlink.com/v1/services';
export const DESTINATION_COUNTRY = 'ES';

export const BOTTLES_PER_BOX = 6;

/**
 * Margen de seguridad de 1 EUR sobre CADA tarifa que devuelve Packlink.
 *
 * Packlink da un precio al consultar, pero puede cobrar otro (normalmente
 * mayor) al comprar la etiqueta en Packlink PRO. Con este margen esa diferencia
 * no sale de nuestro bolsillo.
 *
 * Se aplica AQUÍ, en el parseo central: la web, Stripe y Bizum cobran exactamente
 * el mismo importe que ve el cliente. El envío FIJO de reserva (5,50 EUR) no se
 * incrementa porque no es una tarifa de Packlink.
 */
export const PACKLINK_MARGIN_CENTS = 100;

/** Cada botella suelta va en su embalaje protector antirotura. */
export const SINGLE_BOTTLE_PARCEL = Object.freeze({
  height: 13,
  width: 13,
  length: 42,
  weight: 1.3,
});

/** Caja completa de 6 botellas, sin los embalajes individuales. */
export const BOX_OF_SIX_PARCEL = Object.freeze({
  height: 17,
  width: 24,
  length: 34,
  weight: 7.5,
});

export interface Parcel {
  height: number;
  width: number;
  length: number;
  weight: number;
}

export type ShippingOptionKind = 'home' | 'pickup';

export interface ShippingOption {
  id: string;
  carrier: string;
  name: string;
  label: string;
  priceCents: number;
  currency: 'EUR';
  transitHours: number | null;
  kind: ShippingOptionKind;
}

export interface ShippingGroups {
  home: ShippingOption[];
  pickup: ShippingOption[];
}

/** Opción de reserva: mantiene la compra funcionando si Packlink no responde. */
export const FALLBACK_OPTION: ShippingOption = Object.freeze({
  id: 'standard-fixed',
  carrier: 'Correos',
  name: 'Enviament estàndard',
  label: 'Enviament estàndard (Península)',
  priceCents: SHIPPING_CENTS,
  currency: 'EUR',
  transitHours: null,
  kind: 'home',
});

export const FALLBACK_GROUPS: ShippingGroups = Object.freeze({
  home: [FALLBACK_OPTION],
  pickup: [],
});

/**
 * n botellas = floor(n/6) cajas de 6 + el resto en embalaje individual.
 * Ejemplos: 5 -> 5 bultos individuales; 6 -> 1 caja; 7 -> 1 caja + 1 bulto.
 */
export function buildParcels(bottleCount: number): Parcel[] {
  if (!Number.isInteger(bottleCount) || bottleCount < 1 || bottleCount > MAX_BOTTLES_PER_ORDER) {
    throw new Error('Nombre d’ampolles no vàlid.');
  }

  const boxes = Math.floor(bottleCount / BOTTLES_PER_BOX);
  const singles = bottleCount % BOTTLES_PER_BOX;

  return [
    ...Array.from({ length: boxes }, () => ({ ...BOX_OF_SIX_PARCEL })),
    ...Array.from({ length: singles }, () => ({ ...SINGLE_BOTTLE_PARCEL })),
  ];
}

/** Construye la query de /v1/services. La clave API NO viaja aquí. */
export function buildServicesQuery(postalCode: string, bottleCount: number): URLSearchParams {
  if (!/^\d{5}$/.test(postalCode)) throw new Error('Codi postal no vàlid.');

  const query = new URLSearchParams();
  query.set('from[country]', PACKLINK_ORIGIN_COUNTRY);
  query.set('from[zip]', PACKLINK_ORIGIN_ZIP);
  query.set('to[country]', DESTINATION_COUNTRY);
  query.set('to[zip]', postalCode);

  buildParcels(bottleCount).forEach((parcel, index) => {
    query.set(`packages[${index}][height]`, String(parcel.height));
    query.set(`packages[${index}][width]`, String(parcel.width));
    query.set(`packages[${index}][length]`, String(parcel.length));
    query.set(`packages[${index}][weight]`, String(parcel.weight));
  });

  return query;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function toCents(value: unknown): number | null {
  const amount = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const cents = Math.round(amount * 100);
  return cents > 0 ? cents : null;
}

function readableName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120);
  return clean || null;
}

/** Convierte la respuesta de Packlink en opciones agrupadas para la web. */
export function parsePacklinkServices(raw: unknown): ShippingGroups {
  const response = asRecord(raw);
  const list: unknown[] = Array.isArray(raw)
    ? raw
    : Array.isArray(response?.services)
      ? (response.services as unknown[])
      : [];

  const options: ShippingOption[] = [];

  for (const entry of list) {
    const service = asRecord(entry);
    if (!service) continue;

    const priceRecord = asRecord(service.price);
    const priceCents = toCents(priceRecord?.total_price ?? service.total_price);
    const id = readableName(String(service.id ?? ''));
    const name = readableName(service.name);
    const carrier = readableName(service.carrier_name ?? service.carrier);

    if (priceCents === null || !id || !name) continue;

    const kind: ShippingOptionKind = service.delivery_to_parcelshop === true ? 'pickup' : 'home';
    const transitRaw = Number(service.transit_hours);
    const transitHours = Number.isFinite(transitRaw) && transitRaw > 0 ? Math.round(transitRaw) : null;
    const carrierName = carrier ?? 'Transportista';

    options.push({
      id,
      carrier: carrierName,
      name,
      label: `${carrierName} · ${name}`,
      priceCents: priceCents + PACKLINK_MARGIN_CENTS,
      currency: 'EUR',
      transitHours,
      kind,
    });
  }

  const byPrice = (a: ShippingOption, b: ShippingOption) => a.priceCents - b.priceCents;

  return {
    home: options.filter((option) => option.kind === 'home').sort(byPrice),
    pickup: options.filter((option) => option.kind === 'pickup').sort(byPrice),
  };
}
