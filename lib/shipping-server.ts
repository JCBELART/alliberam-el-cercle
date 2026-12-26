import 'server-only';

import { SHIPPING_CENTS } from './pricing';
import { alert } from './monitoring';
import {
  FALLBACK_OPTION,
  PACKLINK_API_BASE,
  buildServicesQuery,
  parsePacklinkServices,
  type ShippingGroups,
  type ShippingOptionKind,
} from './shipping';

export interface ResolvedShipping {
  /** Importe final en céntimos. NUNCA se toma del navegador. */
  priceCents: number;
  /** Nombre que aparecerá en Stripe Checkout (limitado a 50 caracteres). */
  displayName: string;
  optionId: string;
  carrier: string;
  name: string;
  kind: ShippingOptionKind;
  transitHours: number | null;
  /** true si el precio ha sido confirmado por Packlink en este momento. */
  verified: boolean;
}

function fallbackShipping(): ResolvedShipping {
  return {
    priceCents: SHIPPING_CENTS,
    displayName: 'Enviament estàndard',
    optionId: FALLBACK_OPTION.id,
    carrier: FALLBACK_OPTION.carrier,
    name: FALLBACK_OPTION.name,
    kind: FALLBACK_OPTION.kind,
    transitHours: null,
    verified: false,
  };
}

/** Consulta Packlink en el servidor. Devuelve null si no hay clave o falla. */
export async function fetchPacklinkGroups(
  postalCode: string,
  bottleCount: number
): Promise<ShippingGroups | null> {
  const apiKey = process.env.PACKLINK_API_KEY;
  if (!apiKey) return null;

  try {
    const query = buildServicesQuery(postalCode, bottleCount);
    const response = await fetch(`${PACKLINK_API_BASE}?${query.toString()}`, {
      headers: { Authorization: apiKey, Accept: 'application/json' },
      signal: AbortSignal.timeout(12_000),
      cache: 'no-store',
    });
    if (!response.ok) return null;

    const groups = parsePacklinkServices(await response.json());
    return groups.home.length === 0 && groups.pickup.length === 0 ? null : groups;
  } catch {
    return null;
  }
}

type FallbackReason = 'sin_seleccion' | 'sin_tarifas' | 'opcion_no_disponible';

/**
 * El fijo de 5,50 € mantiene la venta viva, pero NO crea borrador de envío
 * (verified: false): alguien tiene que gestionarlo a mano. Por eso avisamos.
 * `alert` nunca lanza y el correo va a ADMIN_NOTIFY_EMAIL (máximo 1 cada 10 min).
 */
async function fallbackWithAlert(
  reason: FallbackReason,
  context: Record<string, unknown> = {}
): Promise<ResolvedShipping> {
  await alert('warning', 'Envío a 5,50 €: Packlink no ha dado tarifa', {
    reason,
    ...context,
    accion: 'Revisar el pedido en /admin y crear el envío a mano en Packlink PRO.',
  });
  return fallbackShipping();
}

/**
 * Vuelve a verificar contra Packlink la opción elegida en la web.
 *
 * El precio que llega del navegador se IGNORA: solo se usa el id para
 * localizar la opción en una consulta nueva. Si no coincide, no hay clave o
 * Packlink falla, se cobra el envío fijo de 5,50 € para no bloquear la venta,
 * y se envía un aviso al administrador.
 */
export async function resolveShippingForCheckout(
  shippingOptionId: string | null,
  postalCode: string,
  bottleCount: number
): Promise<ResolvedShipping> {
  if (!shippingOptionId) {
    return fallbackWithAlert('sin_seleccion', { postalCode, bottleCount });
  }

  const groups = await fetchPacklinkGroups(postalCode, bottleCount);
  if (!groups) {
    return fallbackWithAlert('sin_tarifas', { postalCode, bottleCount, shippingOptionId });
  }

  const option = [...groups.home, ...groups.pickup].find((item) => item.id === shippingOptionId);
  if (!option) {
    return fallbackWithAlert('opcion_no_disponible', { postalCode, bottleCount, shippingOptionId });
  }

  return {
    priceCents: option.priceCents,
    displayName: option.label.slice(0, 50),
    optionId: option.id,
    carrier: option.carrier,
    name: option.name,
    kind: option.kind,
    transitHours: option.transitHours,
    verified: true,
  };
}
