import 'server-only';

import { sendInvoiceEmail, sendOrderEmail } from './email';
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
async function deliverSafely(
  order: Order,
  send: (order: Order) => Promise<unknown>
): Promise<EmailDeliveryResult> {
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
    const updated = await updateOrder(order.id, (value) => ({
      ...value,
      emailSentAt: new Date().toISOString(),
      emailError: undefined,
    }));
    return { order: updated };
  } catch (persistError) {
    console.error('El correo se envió pero no se pudo guardar emailSentAt:', persistError);
    return {
      order: { ...order, emailSentAt: new Date().toISOString(), emailError: undefined },
    };
  }
}

/** Certificado + factura (flujo con pago confirmado). */
export async function sendOrderEmailSafely(order: Order): Promise<EmailDeliveryResult> {
  return deliverSafely(order, sendOrderEmail);
}

/** Solo la factura (pedidos de WhatsApp, enviada en el momento de la compra). */
export async function sendInvoiceEmailSafely(order: Order): Promise<EmailDeliveryResult> {
  return deliverSafely(order, sendInvoiceEmail);
}
