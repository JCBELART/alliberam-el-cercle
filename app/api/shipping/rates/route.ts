import { NextResponse } from 'next/server';
import { enforceRateLimit } from '../../../../lib/rate-limit';
import { captureError } from '../../../../lib/monitoring';
import { MAX_BOTTLES_PER_ORDER } from '../../../../lib/pricing';
import {
  FALLBACK_GROUPS,
  PACKLINK_API_BASE,
  buildServicesQuery,
  parsePacklinkServices,
  type ShippingGroups,
} from '../../../../lib/shipping';

export const dynamic = 'force-dynamic';
export const maxDuration = 20;

const NO_STORE = { 'Cache-Control': 'no-store' };

function fallbackResponse() {
  return NextResponse.json(
    {
      success: true,
      fallback: true,
      currency: 'EUR',
      groups: FALLBACK_GROUPS,
    },
    { headers: NO_STORE }
  );
}

/** Tarifas reales de Packlink para el checkout de la web general. Nunca expone la clave. */
export async function GET(request: Request) {
  const limited = await enforceRateLimit(request, 'shipping_rates', {
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const url = new URL(request.url);
  const postalCode = (url.searchParams.get('postalCode') ?? '').trim();
  const totalBottles = Number(url.searchParams.get('totalBottles'));

  if (!/^\d{5}$/.test(postalCode)) {
    return NextResponse.json(
      { success: false, error: 'El codi postal ha de tenir 5 xifres.' },
      { status: 400, headers: NO_STORE }
    );
  }

  if (!Number.isInteger(totalBottles) || totalBottles < 1 || totalBottles > MAX_BOTTLES_PER_ORDER) {
    return NextResponse.json(
      { success: false, error: 'El nombre d’ampolles no és vàlid.' },
      { status: 400, headers: NO_STORE }
    );
  }

  const apiKey = process.env.PACKLINK_API_KEY;
  if (!apiKey) return fallbackResponse();

  try {
    const query = buildServicesQuery(postalCode, totalBottles);
    const response = await fetch(`${PACKLINK_API_BASE}?${query.toString()}`, {
      headers: {
        Authorization: apiKey,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(12_000),
      cache: 'no-store',
    });

    if (!response.ok) throw new Error(`Packlink ha respost ${response.status}`);

    const groups: ShippingGroups = parsePacklinkServices(await response.json());
    if (groups.home.length === 0 && groups.pickup.length === 0) {
      throw new Error('Packlink no ha retornat cap opció de enviament');
    }

    return NextResponse.json(
      {
        success: true,
        fallback: false,
        currency: 'EUR',
        groups,
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    await captureError(error, { source: 'api_shipping_rates', postalCode, totalBottles });
    return fallbackResponse();
  }
}
