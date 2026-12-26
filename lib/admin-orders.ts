import 'server-only';

import { allocateItems } from './campaign';
import { sendOrderEmailSafely } from './order-notifications';
import { createTokenRecords, getOrder, updateOrder } from './orders';
import { registerAdminRefund } from './refunds';
import { buildAllocationInputs } from './validation';
import { createShipmentSafelyForOrder } from './packlink-shipments';
import type { Order, OrderStatus } from './types';

export type AdminActionResult = {
  order: Order;
  /** Set when the order was processed but the email could not be delivered. */
  emailWarning?: string;
};

export async function confirmManualOrder(orderId: string): Promise<AdminActionResult> {
  const order = await getOrder(orderId);
  if (!order) throw new Error('Pedido no encontrado.');
  if (['cancelled', 'refunded'].includes(order.status)) {
    throw new Error('No se puede confirmar un pedido cancelado o reembolsado.');
  }

  let current = order;
  let emailWarning: string | undefined;

  if (current.items.length === 0) {
    const items = await allocateItems(
      buildAllocationInputs(current.quantities, current.wineTypes)
    );
    current = await updateOrder(current.id, (value) => ({
      ...value,
      status: 'confirmed',
      paidAt: value.paidAt || new Date().toISOString(),
      confirmedAt: new Date().toISOString(),
      items,
      emailError: undefined,
    }));
    await createTokenRecords(current);
  } else if (current.status !== 'confirmed' && current.status !== 'shipped') {
    current = await updateOrder(current.id, (value) => ({
      ...value,
      status: 'confirmed',
      paidAt: value.paidAt || new Date().toISOString(),
      confirmedAt: new Date().toISOString(),
    }));
  }

  // En WhatsApp la factura ya se envió al crear el pedido, pero el certificado
  // se genera aquí. Por eso se comprueba el acuse del certificado, no el de
  // cualquier correo: si no, el cliente se quedaría sin él.
  if (!current.certificateEmailSentAt) {
    const result = await sendOrderEmailSafely(current);
    current = result.order;
    emailWarning = result.emailWarning;
  }

  // Bizum (web general) se confirma a mano: aquí se crea el borrador de envío.
  // WhatsApp queda fuera: 5,50 € fijos y entrega en coche por Barcelona.
  // Antes se llamaba a Packlink también aquí y generaba avisos de error
  // ligados a pedidos de WhatsApp que nunca deben tener envío.
  if (current.paymentMethod !== 'whatsapp') {
    await createShipmentSafelyForOrder(current.id);
  }
  const refreshed = await getOrder(current.id);
  if (refreshed) current = refreshed;

  return { order: current, emailWarning };
}

export async function resendOrderEmail(orderId: string): Promise<AdminActionResult> {
  const order = await getOrder(orderId);
  if (!order) throw new Error('Pedido no encontrado.');
  if (order.items.length === 0) {
    throw new Error('Primero confirma el pedido para asignar las botellas.');
  }
  return sendOrderEmailSafely(order);
}

export async function setOrderStatus(orderId: string, status: OrderStatus): Promise<Order> {
  if (status === 'refunded') {
    // Reembolso manual: si el pedido tenía factura, se emite la rectificativa
    // (serie R) y se envía al cliente. Así la devolución queda documentada.
    const order = await getOrder(orderId);
    if (!order) throw new Error('Pedido no encontrado.');
    const result = await registerAdminRefund(orderId);
    if (result.order) return result.order;
  }

  return updateOrder(orderId, (order) => {
    const next: Order = { ...order, status };
    if (status === 'shipped') next.shippedAt = new Date().toISOString();
    if (status === 'cancelled') next.cancelledAt = new Date().toISOString();
    if (status === 'refunded') next.refundedAt = new Date().toISOString();
    return next;
  });
}

export async function setOrderNotes(orderId: string, notes: string): Promise<Order> {
  return updateOrder(orderId, (order) => ({
    ...order,
    adminNotes: notes.slice(0, 2000),
  }));
}
