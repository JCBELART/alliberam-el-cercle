import 'server-only';

import { sendCreditNoteEmail } from './email';
import { issueCreditNote } from './invoice-numbering';
import { captureError, logEvent } from './monitoring';
import { getOrder, getOrderByPaymentIntent, updateOrder } from './orders';
import type { Order } from './types';

/**
 * Registre de reembossaments.
 *
 * - Marca el pedido com a reembossat (total) o anota l'import (parcial).
 * - Si el pedido ja tenia factura, emet una factura rectificativa (sèrie R) amb
 *   l'import DEVOLT (no l'import total) i l'envia per correu.
 * - És idempotent: la referència del càrrec evita duplicar rectificatives si
 *   Stripe reintenta l'esdeveniment.
 */

export interface RefundResult {
  order: Order | null;
  /** Import nou reembossat en aquesta operació (cèntims). */
  deltaCents: number;
  creditNoteIssued: boolean;
  emailWarning?: string;
}

interface ApplyRefundInput {
  order: Order;
  /** Import ACUMULAT reembossat (cèntims). */
  cumulativeRefunded: number;
  reference: string;
  notifyCustomer: boolean;
}

async function applyRefund({
  order,
  cumulativeRefunded,
  reference,
  notifyCustomer,
}: ApplyRefundInput): Promise<RefundResult> {
  const total = Math.max(0, order.total);
  const capped = Math.min(Math.max(0, Math.round(cumulativeRefunded)), total);
  const previous = Math.min(order.refundedAmount ?? 0, total);
  const deltaCents = Math.max(0, capped - previous);

  if (deltaCents === 0) {
    return { order, deltaCents: 0, creditNoteIssued: false };
  }

  const isFullRefund = capped >= total;
  let current = order;

  if (current.invoiceNumber) {
    current = await issueCreditNote(
      current,
      `${reference}:${capped}`,
      deltaCents
    );
  }

  current = await updateOrder(order.id, (value) => ({
    ...value,
    status: isFullRefund ? 'refunded' : value.status,
    refundedAmount: capped,
    refundedAt: value.refundedAt || new Date().toISOString(),
  }));

  let emailWarning: string | undefined;
  if (notifyCustomer && current.invoiceNumber && current.customer.email) {
    try {
      await sendCreditNoteEmail(current, deltaCents);
      logEvent('refund_credit_note_sent', {
        orderId: current.id,
        creditNoteNumber: current.creditNoteNumber,
        deltaCents,
      });
    } catch (error) {
      emailWarning = error instanceof Error ? error.message : String(error);
      logEvent(
        'refund_credit_note_email_failed',
        { orderId: current.id, message: emailWarning },
        'warn'
      );
    }
  }

  return {
    order: current,
    deltaCents,
    creditNoteIssued: Boolean(current.invoiceNumber),
    emailWarning,
  };
}

/** Reembossament informat per Stripe (`charge.refunded`). */
export async function registerStripeRefund(input: {
  paymentIntentId: string;
  chargeId: string;
  cumulativeRefunded: number;
}): Promise<RefundResult> {
  const order = await getOrderByPaymentIntent(input.paymentIntentId);
  if (!order) {
    await captureError(new Error('Reembossament sense pedido associat.'), {
      paymentIntentId: input.paymentIntentId,
      chargeId: input.chargeId,
      cumulativeRefunded: input.cumulativeRefunded,
    }, 'warn');
    return { order: null, deltaCents: 0, creditNoteIssued: false };
  }

  return applyRefund({
    order,
    cumulativeRefunded: input.cumulativeRefunded,
    reference: input.chargeId || input.paymentIntentId,
    notifyCustomer: true,
  });
}

/** Reembossament marcat manualment des del panell (import total). */
export async function registerAdminRefund(orderId: string): Promise<RefundResult> {
  const order = await getOrder(orderId);
  if (!order) throw new Error('Pedido no encontrado.');
  return applyRefund({
    order,
    cumulativeRefunded: order.total,
    reference: `admin:${order.id}`,
    notifyCustomer: true,
  });
}
