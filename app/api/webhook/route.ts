import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { buildAllocationInputs } from '../../../lib/validation';
import { allocateItems } from '../../../lib/campaign';
import { sendAdminOrderEmailSafely, sendOrderEmailSafely } from '../../../lib/order-notifications';
import {
  createTokenRecords,
  getOrder,
  getOrderByStripeSession,
  linkPaymentIntent,
  markWebhookEvent,
  releaseWebhookEvent,
  updateOrder,
} from '../../../lib/orders';
import { registerStripeRefund } from '../../../lib/refunds';
import { createShipmentSafelyForOrder } from '../../../lib/packlink-shipments';
import { alert, captureError, logEvent } from '../../../lib/monitoring';
import type { Order } from '../../../lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('Falta STRIPE_SECRET_KEY.');
  return new Stripe(key);
}

/**
 * Stripe pot enviar els esdeveniments amb dues formes de càrrega:
 * - «snapshot»: l'objecte complet (el cas normal).
 * - «thin»: només l'identificador.
 *
 * Si detectem que falten dades, es demana l'objecte a l'API. Amb snapshot no
 * es fa cap crida extra, així que no encareix el camí habitual.
 */
async function resolveSession(
  session: Stripe.Checkout.Session
): Promise<Stripe.Checkout.Session> {
  const complete =
    typeof session.payment_status === 'string' &&
    Boolean(session.metadata?.orderId || session.client_reference_id);
  return complete ? session : getStripe().checkout.sessions.retrieve(session.id);
}

async function resolveCharge(charge: Stripe.Charge): Promise<Stripe.Charge> {
  const complete = typeof charge.amount_refunded === 'number' && Boolean(charge.payment_intent);
  return complete ? charge : getStripe().charges.retrieve(charge.id);
}

function paymentIntentId(session: Stripe.Checkout.Session): string | undefined {
  if (!session.payment_intent) return undefined;
  return typeof session.payment_intent === 'string'
    ? session.payment_intent
    : session.payment_intent.id;
}

async function processPaidSession(session: Stripe.Checkout.Session): Promise<void> {
  const orderId = session.metadata?.orderId || session.client_reference_id;
  const order = orderId
    ? await getOrder(orderId)
    : await getOrderByStripeSession(session.id);

  if (!order) {
    console.warn(`Webhook: pedido no encontrado para la sesión ${session.id}.`);
    return;
  }

  if (['cancelled', 'refunded'].includes(order.status)) return;

  const wasAlreadyPaid = order.status === 'paid' && order.items.length > 0;
  let paidOrder: Order = order;

  if (order.status !== 'paid' || order.items.length === 0) {
    const items = await allocateItems(
      buildAllocationInputs(order.quantities, order.wineTypes)
    );

    paidOrder = await updateOrder(order.id, (current) => {
      if (current.status === 'paid' && current.items.length > 0) return current;
      return {
        ...current,
        status: 'paid',
        paidAt: current.paidAt || new Date().toISOString(),
        items,
        stripeSessionId: session.id,
        stripePaymentIntentId: paymentIntentId(session),
        customer: {
          ...current.customer,
          name: current.customer.name || session.customer_details?.name?.toUpperCase() || '',
          email: current.customer.email || session.customer_details?.email || '',
          phone: current.customer.phone || session.customer_details?.phone || '',
        },
        emailError: undefined,
      };
    });

    await createTokenRecords(paidOrder);
  } else {
    const paymentIntent = paymentIntentId(session);
    if (!paidOrder.stripePaymentIntentId && paymentIntent) {
      paidOrder = await updateOrder(order.id, (current) => ({
        ...current,
        stripePaymentIntentId: paymentIntent,
      }));
    }
  }

  // Índex per poder trobar el pedido des d'un `charge.refunded`.
  await linkPaymentIntent(paidOrder.stripePaymentIntentId, paidOrder.id);

  if (!paidOrder.emailSentAt) {
    // Si el correo falla no se relanza el error: el pedido ya está pagado y
    // las botellas asignadas. Stripe no debe reintentar el webhook por esto.
    const result = await sendOrderEmailSafely(paidOrder);
    paidOrder = result.order;
    if (result.emailWarning) {
      console.warn(`Webhook: correo no enviado para ${paidOrder.id}: ${result.emailWarning}`);
    }
  }

  // Aviso interno solo la primera vez que el pedido pasa a pagado.
  if (!wasAlreadyPaid) {
    await sendAdminOrderEmailSafely(paidOrder, 'paid');
  }

  // CREAR EL ENVÍO: solo si el cliente eligió una tarifa verificada.
  // Es un borrador en Packlink (no compra la etiqueta) y es idempotente.
  await createShipmentSafelyForOrder(paidOrder.id);
}

export async function POST(request: Request) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const body = await request.text();
  const signature = request.headers.get('stripe-signature') || '';

  if (!webhookSecret) {
    console.error('Webhook: falta STRIPE_WEBHOOK_SECRET. Se rechaza la petición.');
    return NextResponse.json({ error: 'Webhook no configurado.' }, { status: 500 });
  }

  if (!signature) {
    return NextResponse.json({ error: 'Falta la firma de Stripe.' }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(body, signature, webhookSecret);
  } catch (error) {
    console.error('Webhook: firma no válida.', error);
    await alert('critical', 'Stripe: firma de webhook no vàlida', {
      message: (error as Error)?.message,
    });
    return NextResponse.json({ error: 'Firma no válida.' }, { status: 400 });
  }

  try {
    // Reserva atómica ANTES de procesar. Si Stripe reenvía el mismo evento (o
    // dos invocaciones llegan a la vez), solo una puede continuar: la otra
    // recibe `duplicate: true` sin volver a enviar correos ni asignar botellas.
    const claimed = await markWebhookEvent(event.id, event.type);
    if (!claimed) {
      return NextResponse.json({ received: true, duplicate: true });
    }

    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        const session = await resolveSession(
          event.data.object as Stripe.Checkout.Session
        );
        if (session.payment_status === 'paid') {
          await processPaidSession(session);
        }
        break;
      }
      case 'checkout.session.expired':
      case 'checkout.session.async_payment_failed': {
        const session = await resolveSession(
          event.data.object as Stripe.Checkout.Session
        );
        const orderId = session.metadata?.orderId || session.client_reference_id;
        if (orderId) {
          const order = await getOrder(orderId);
          if (order && order.status === 'pending_payment') {
            await updateOrder(order.id, (current) => ({
              ...current,
              status: 'cancelled',
              cancelledAt: new Date().toISOString(),
            }));
          }
        }
        break;
      }
      case 'charge.refunded': {
        // Reembossament (total o parcial). Emet la factura rectificativa i
        // actualitza l'estat del pedido.
        const charge = await resolveCharge(event.data.object as Stripe.Charge);
        const paymentIntent =
          typeof charge.payment_intent === 'string'
            ? charge.payment_intent
            : charge.payment_intent?.id;
        if (!paymentIntent) break;

        const result = await registerStripeRefund({
          paymentIntentId: paymentIntent,
          chargeId: charge.id,
          cumulativeRefunded: charge.amount_refunded ?? 0,
        });
        logEvent('stripe_refund_processed', {
          orderId: result.order?.id,
          chargeId: charge.id,
          deltaCents: result.deltaCents,
          creditNoteIssued: result.creditNoteIssued,
        });
        break;
      }
      case 'payment_intent.payment_failed': {
        // No es cancel·la el pedido: el client pot reintentar el pagament amb
        // la mateixa sessió. Només s'anota el motiu per a suport.
        const intent = event.data.object as Stripe.PaymentIntent;
        const message =
          intent.last_payment_error?.message ||
          intent.last_payment_error?.decline_code ||
          'Pagament rebutjat';
        const orderId = intent.metadata?.orderId;
        if (orderId) {
          const order = await getOrder(orderId);
          if (order && order.status === 'pending_payment') {
            await updateOrder(order.id, (current) => ({
              ...current,
              lastPaymentError: String(message).slice(0, 300),
            }));
          }
        }
        logEvent(
          'stripe_payment_failed',
          { paymentIntentId: intent.id, orderId, message },
          'warn'
        );
        break;
      }
      default:
        break;
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    // El evento NO se ha procesado: libera la reserva para que el reintento de
    // Stripe pueda hacerlo. Sin esto, un fallo temporal quedaría marcado como
    // "ya visto" y el pedido se quedaría sin correo sin que nadie se enterase.
    try {
      await releaseWebhookEvent(event.id);
    } catch (releaseError) {
      logEvent(
        'webhook_release_failed',
        { eventId: event.id, message: (releaseError as Error)?.message },
        'error'
      );
    }

    // Alerta operativa: un webhook que falla pot deixar un pedido pagado sin
    // botellas o sin factura. Stripe reintenta, pero conviene enterarse.
    await captureError(error, {
      source: 'stripe_webhook',
      eventId: event.id,
      eventType: event.type,
    });
    await alert('critical', 'Stripe webhook failed', {
      eventId: event.id,
      eventType: event.type,
      message: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: 'Error procesando el evento. Stripe reintentará.' },
      { status: 500 }
    );
  }
}
