import 'server-only';

import { sendOrderEmail } from './email';
import { updateOrder } from './orders';
import type { Order } from './types';

export type EmailDeliveryResult = {
  order: Order;
  /** Set when the email could not be delivered. The order is still valid. */
  emailWarning?: string;
};

/**
 * Envía el correo del pedido sin lanzar nunca una excepción.
 *
 * Un fallo de Resend (dominio sin verificar, límite de envíos, etc.) no debe
 * tumbar la confirmación del pedido ni hacer que Stripe reintente el webhook:
 * el pedido queda guardado y el error se anota para revisarlo en el panel.
 */
export async function sendOrderEmailSafely(order: Order): Promise<EmailDeliveryResult> {
  try {
    await sendOrderEmail(order);
    const updated = await updateOrder(order.id, (value) => ({
      ...value,
      emailSentAt: new Date().toISOString(),
      emailError: undefined,
    }));
    return { order: updated };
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
}
