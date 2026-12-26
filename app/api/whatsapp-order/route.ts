/*
 * ATENCIÓN: CANAL DE VENTA PROTEGIDO. NO BORRAR ESTA API.
 * Registra los pedidos de /whatsapp (clientes habituales, pago en mano),
 * reserva stock, avisa al vendedor por correo y envía al cliente su comanda
 * con el certificado. NUNCA abre WhatsApp. Lo vigila
 * tests/whatsapp-channel-protected.test.ts.
 */
import { NextResponse } from 'next/server';
import { allocateItems, getStock, SalesClosedError } from '../../../lib/campaign';
import {
  sendAdminOrderEmailSafely,
  sendOrderEmailSafely,
} from '../../../lib/order-notifications';
import {
  createLead,
  createOrder,
  createTokenRecords,
  updateOrder,
} from '../../../lib/orders';
import { calculateTotals } from '../../../lib/pricing';
import { enforceRateLimit } from '../../../lib/rate-limit';
import {
  buildAllocationInputs,
  parseCheckoutBody,
  ValidationError,
} from '../../../lib/validation';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Pedido rápido del canal /whatsapp: reserva las botellas, registra la
 * comanda, avisa al vendedor y envía al cliente pedido + certificado.
 */
export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, 'whatsapp-order', {
    limit: 6,
    windowMs: 60_000,
  });
  if (limited) return limited;

  let createdOrderId: string | null = null;

  try {
    const body = await request.json();
    const input = parseCheckoutBody(body);

    const stock = await getStock();
    if (!stock.salesOpen) {
      return NextResponse.json(
        {
          success: false,
          error: 'Les vendes estan temporalment tancades. Torna-ho a provar aviat.',
        },
        { status: 409 }
      );
    }

    const totals = calculateTotals(input.totalBottles);

    let order = await createOrder({
      status: 'pending_whatsapp',
      paymentMethod: 'whatsapp',
      customer: input.customer,
      invoice: input.invoice,
      quantities: input.quantities,
      wineTypes: input.wineTypes,
      items: [],
      subtotal: totals.subtotalCents,
      shipping: totals.shippingCents,
      total: totals.totalCents,
      currency: 'EUR',
      personalizedName: input.personalizedName,
      acceptsTerms: input.acceptsTerms,
      marketingConsent: input.marketingConsent,
    });
    createdOrderId = order.id;

    try {
      const items = await allocateItems(
        buildAllocationInputs(input.quantities, input.wineTypes)
      );
      order = await updateOrder(order.id, (current) => ({ ...current, items }));

      try {
        await createTokenRecords(order);
      } catch (error) {
        console.error(`No se pudieron crear los tokens del pedido ${order.id}:`, error);
      }
    } catch (error) {
      if (error instanceof SalesClosedError) {
        await updateOrder(order.id, (current) => ({
          ...current,
          status: 'cancelled',
          cancelledAt: new Date().toISOString(),
        })).catch((cancelError) => {
          console.error(`No se pudo cancelar el pedido ${order.id}:`, cancelError);
        });
        return NextResponse.json(
          {
            success: false,
            error: 'Les vendes estan temporalment tancades. Torna-ho a provar aviat.',
          },
          { status: 409 }
        );
      }
      throw error;
    }

    // El vendedor recibe la comanda completa por correo (banner COMANDA
    // WHATSAPP) y el cliente recibe SOLO su pedido con el certificado adjunto.
    // No se abre WhatsApp ni se envía ningún PDF extra al cliente.
    await sendAdminOrderEmailSafely(order, 'pending');
    const result = await sendOrderEmailSafely(order);

    if (input.marketingConsent) {
      try {
        await createLead({
          name: input.customer.name,
          email: input.customer.email,
          phone: input.customer.phone,
          source: 'whatsapp-order',
          consent: true,
        });
      } catch (error) {
        console.error('No se ha podido guardar el lead:', error);
      }
    }

    return NextResponse.json({
      success: true,
      orderId: result.order.id,
      total: result.order.total,
      emailSent: Boolean(result.order.emailSentAt) && !result.emailWarning,
      warning: result.emailWarning,
    });
  } catch (error) {
    if (createdOrderId) {
      try {
        await updateOrder(createdOrderId, (order) => ({
          ...order,
          status: 'cancelled',
          cancelledAt: new Date().toISOString(),
        }));
      } catch (updateError) {
        console.error(
          `No se pudo cancelar el pedido ${createdOrderId} tras un error:`,
          updateError
        );
      }
    }

    if (error instanceof ValidationError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    }

    console.error('Error al crear la comanda de WhatsApp:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'No hem pogut registrar la comanda. Torna-ho a provar o contacta amb nosaltres.',
      },
      { status: 500 }
    );
  }
}
