import 'server-only';

import { getOrder, updateOrder } from './orders';
import { buildParcels } from './shipping';
import type { Order } from './types';
import { alert, captureError } from './monitoring';

const PACKLINK_API_BASE = 'https://api.packlink.com/v1';

/** Origen fijo: casa del titular. La dirección de Málaga es solo legal/fiscal. */
const ORIGIN_ADDRESS = {
  name: 'DELIFUSION FOOD & DRINK',
  surname: 'S.L.',
  company: 'EL CERCLE',
  street1: 'CALLE BAUMA 51 BAJOS 4A',
  city: 'CASTELLBELL I EL VILAR',
  state: 'BARCELONA',
  zip_code: '08296',
  country: 'ES',
  phone: '640543626',
};

function senderEmail(): string {
  return process.env.ADMIN_NOTIFY_EMAIL || 'joancarlesdisseny@hotmail.com';
}

function splitName(fullName: string): { name: string; surname: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { name: 'CLIENT', surname: 'EL CERCLE' };
  if (parts.length === 1) return { name: parts[0], surname: 'CLIENT' };
  return { name: parts[0], surname: parts.slice(1).join(' ') };
}

function bottleCount(order: Order): number {
  return Object.values(order.quantities).reduce((sum, value) => sum + value, 0);
}

function packlinkHeaders(apiKey: string): Record<string, string> {
  return {
    Authorization: apiKey,
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
}

export interface PacklinkDraftResult {
  reference: string;
  labelUrl: string | null;
}

/**
 * Crea un BORRADOR de envío en Packlink. NO compra la etiqueta: el alta y el
 * pago de la etiqueta se hacen desde la cuenta de Packlink PRO. Así un fallo
 * nuestro nunca genera un gasto.
 */
export async function createPacklinkDraft(order: Order): Promise<PacklinkDraftResult> {
  const apiKey = process.env.PACKLINK_API_KEY;
  if (!apiKey) throw new Error('Falta PACKLINK_API_KEY.');

  const choice = order.shippingChoice;
  if (!choice?.verified) throw new Error('El pedido no tiene una tarifa verificada.');

  const serviceId = Number(choice.optionId);
  if (!Number.isInteger(serviceId) || serviceId <= 0) {
    throw new Error('El transportista elegido no es un servicio de Packlink.');
  }

  const count = bottleCount(order);
  if (count < 1) throw new Error('El pedido no tiene botellas.');

  const { name, surname } = splitName(order.customer.name);
  const payload = {
    from: { ...ORIGIN_ADDRESS, email: senderEmail() },
    to: {
      name,
      surname,
      street1: order.customer.address.slice(0, 120),
      city: order.customer.city.slice(0, 80),
      state: '',
      zip_code: order.customer.postalCode.slice(0, 12),
      country: order.customer.country || 'ES',
      phone: order.customer.phone.slice(0, 30),
      email: order.customer.email.slice(0, 180),
    },
    packages: buildParcels(count).map((parcel) => ({
      width: parcel.width,
      height: parcel.height,
      length: parcel.length,
      weight: parcel.weight,
    })),
    content: 'Ampolles de vi El Cercle',
    contentvalue: Math.round((order.subtotal / 100) * 100) / 100,
    service_id: serviceId,
    shipment_custom_reference: order.id,
    source: 'PRO',
  };

  const response = await fetch(`${PACKLINK_API_BASE}/shipments`, {
    method: 'POST',
    headers: packlinkHeaders(apiKey),
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15_000),
    cache: 'no-store',
  });

  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 300);
    throw new Error(`Packlink ha rechazado el borrador (${response.status}). ${detail}`);
  }

  const data = (await response.json()) as Record<string, unknown>;
  const reference =
    (typeof data.shipment_reference === 'string' && data.shipment_reference) ||
    (typeof data.reference === 'string' && data.reference) ||
    (typeof data.shipmentReference === 'string' && data.shipmentReference) ||
    '';
  if (!reference) throw new Error('Packlink no ha devuelto una referencia de envío.');

  let labelUrl: string | null = null;
  try {
    const labels = await fetch(
      `${PACKLINK_API_BASE}/shipments/${encodeURIComponent(reference)}/labels`,
      {
        headers: packlinkHeaders(apiKey),
        signal: AbortSignal.timeout(10_000),
        cache: 'no-store',
      }
    );
    if (labels.ok) {
      const labelData = (await labels.json()) as unknown;
      const first = Array.isArray(labelData) ? labelData[0] : labelData;
      if (typeof first === 'string') labelUrl = first;
      else if (first && typeof first === 'object') {
        const record = first as Record<string, unknown>;
        const candidate = record.url ?? record.label_url ?? record.link;
        if (typeof candidate === 'string') labelUrl = candidate;
      }
    }
  } catch {
    // La etiqueta se puede consultar después; no bloquea el pedido.
  }

  return { reference, labelUrl };
}

/**
 * Crea el borrador como máximo una vez por pedido. NUNCA lanza: un fallo de
 * Packlink no debe hacer que Stripe reintente el webhook ni retrasar el correo.
 */
export async function createShipmentSafelyForOrder(orderId: string): Promise<void> {
  try {
    const current = await getOrder(orderId);
    if (!current) return;

    // WhatsApp NO es un canal de Packlink: envío fijo de 5,50 € y entrega
    // propia en coche por la provincia de Barcelona. Salir aquí, antes de
    // llamar a Packlink, evita también los avisos de error por correo.
    if (current.paymentMethod === 'whatsapp') return;

    // Solo se crea borrador si la web general obtuvo una tarifa real
    // verificada. Si Packlink no dio tarifa, se cobran 5,50 € fijos y no
    // se genera ningún envío ni aviso.
    const choice = current.shippingChoice;
    if (!choice?.verified || !/^\d+$/.test(choice.optionId)) return;

    if (!['paid', 'confirmed', 'shipped'].includes(current.status)) return;
    if (current.packlinkShipmentReference) return;

    const result = await createPacklinkDraft(current);

    await updateOrder(orderId, (order) => {
      if (order.packlinkShipmentReference) return order;
      return {
        ...order,
        packlinkShipmentReference: result.reference,
        packlinkLabelUrl: result.labelUrl ?? undefined,
        packlinkShipmentCreatedAt: new Date().toISOString(),
        packlinkShipmentError: undefined,
      };
    });
  } catch (error) {
    await captureError(error, { source: 'packlink_create_shipment', orderId });
    await alert('warning', 'Packlink: no se ha podido crear el borrador de envío', {
      orderId,
      message: error instanceof Error ? error.message : String(error),
    });
    try {
      await updateOrder(orderId, (order) => ({
        ...order,
        packlinkShipmentError: String(
          error instanceof Error ? error.message : error
        ).slice(0, 400),
      }));
    } catch {
      // Solo informativo.
    }
  }
}
