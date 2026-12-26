import 'server-only';

import {
  sendAdminOrderEmail,
  sendInvoiceEmail,
  sendOrderEmail,
  type AdminOrderEvent,
} from './email';
import { updateOrder } from './orders';
import type { Order } from './types';

export type EmailDeliveryResult = {
  order: Order;
  /** Set when the email could not be delivered. The order is still valid. */
  emailWarning?: string;
};

/**
 * Envía un correo del pedido sin lanzar nunca una excepción.
 *
 * Un fallo de Resend (dominio sin verificar, límite de envíos, etc.) no debe
 * tumbar la confirmación del pedido ni hacer que Stripe reintente el webhook:
 * el pedido queda guardado y el error se anota para revisarlo en el panel.
 */
type SentAtField = 'invoiceEmailSentAt' | 'certificateEmailSentAt';

async function deliverSafely(
  order: Order,
  send: (order: Order) => Promise<unknown>,
  field: SentAtField
): Promise<EmailDeliveryResult> {
  const sentAt = new Date().toISOString();

  const markSent = (value: Order): Order => ({
    ...value,
    emailSentAt: sentAt,
    ...(field === 'invoiceEmailSentAt' ? { invoiceEmailSentAt: sentAt } : {}),
    ...(field === 'certificateEmailSentAt' ? { certificateEmailSentAt: sentAt } : {}),
    emailError: undefined,
  });
  try {
    await send(order);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const trimmed = message.slice(0, 500);
    try {
      const updated = await updateOrder(order.id, (value) => ({
        ...value,
        emailError: trimmed,
      }));
      return { order: updated, emailWarning: trimmed };
    } catch (persistError) {
      console.error('No se pudo guardar el error de correo:', persistError);
      return { order: { ...order, emailError: trimmed }, emailWarning: trimmed };
    }
  }

  // El correo ya se ha entregado a Resend: si falla el guardado del acuse, no
  // es un fallo de envío y no debe mostrarse como aviso al administrador.
  try {
    const updated = await updateOrder(order.id, markSent);
    return { order: updated };
  } catch (persistError) {
    console.error('El correo se envió pero no se pudo guardar el acuse:', persistError);
    return { order: markSent(order) };
  }
}

/** Certificado + factura (flujo con pago confirmado). */
export async function sendOrderEmailSafely(order: Order): Promise<EmailDeliveryResult> {
  return deliverSafely(order, sendOrderEmail, 'certificateEmailSentAt');
}

/** Solo la factura (pedidos de WhatsApp, enviada en el momento de la compra). */
export async function sendInvoiceEmailSafely(order: Order): Promise<EmailDeliveryResult> {
  return deliverSafely(order, sendInvoiceEmail, 'invoiceEmailSentAt');
}

/**
 * Aviso interno al administrador. Nunca lanza: un fallo de Resend no debe
 * tumbar el pedido ni hacer que Stripe reintente el webhook.
 */
export async function sendAdminOrderEmailSafely(
  order: Order,
  event: AdminOrderEvent = 'pending'
): Promise<void> {
  try {
    await sendAdminOrderEmail(order, event);
  } catch (error) {
    console.error(`No se pudo avisar al administrador del pedido ${order.id}:`, error);
  }
}
