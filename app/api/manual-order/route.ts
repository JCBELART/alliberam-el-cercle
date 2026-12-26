import { NextResponse } from 'next/server';
import { BOTTLE_PRICE_CENTS, calculateTotals } from '../../../lib/pricing';
import { resolveShippingForCheckout } from '../../../lib/shipping-server';
import { createLead, createOrder } from '../../../lib/orders';
import { getStock } from '../../../lib/campaign';
import { sendAdminOrderEmailSafely } from '../../../lib/order-notifications';
import { enforceRateLimit } from '../../../lib/rate-limit';
import { parseCheckoutBody, ValidationError } from '../../../lib/validation';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, 'manual-order', {
    limit: 8,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const body = await request.json();
    const input = parseCheckoutBody(body);
    const channel = body?.channel === 'whatsapp' ? 'whatsapp' : 'bizum';

    const stock = await getStock();
    if (!stock.salesOpen) {
      return NextResponse.json(
        { success: false, error: 'Les vendes estan temporalment tancades. Torna-ho a provar aviat.' },
        { status: 409 }
      );
    }

    // Bizum usa las mismas tarifas elegidas en la web. El canal WhatsApp
    // (clientes habituales, efectivo al entregar) NO se toca: sigue fijo.
    const shipping =
      channel === 'bizum'
        ? await resolveShippingForCheckout(
            input.shippingOptionId,
            input.customer.postalCode,
            input.totalBottles
          )
        : null;
    const baseTotals = calculateTotals(input.totalBottles);
    const subtotalCents = input.totalBottles * BOTTLE_PRICE_CENTS;
    const totals = shipping
      ? {
          subtotalCents,
          shippingCents: shipping.priceCents,
          totalCents: subtotalCents + shipping.priceCents,
        }
      : baseTotals;
    const order = await createOrder({
      status: 'pending_bizum',
      paymentMethod: channel,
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
      ...(shipping
        ? {
            shippingChoice: {
              optionId: shipping.optionId,
              carrier: shipping.carrier,
              name: shipping.name,
              kind: shipping.kind,
              priceCents: shipping.priceCents,
              transitHours: shipping.transitHours,
              verified: shipping.verified,
            },
          }
        : {}),
    });

    if (input.marketingConsent) {
      try {
        await createLead({
          name: input.customer.name,
          email: input.customer.email,
          phone: input.customer.phone,
          source: `${channel}-order`,
          consent: true,
        });
      } catch (error) {
        console.error('No se ha podido guardar el lead:', error);
      }
    }

    // Aviso interno: el Bizum hay que verificarlo antes de confirmar.
    await sendAdminOrderEmailSafely(order, 'pending');

    return NextResponse.json({
      success: true,
      orderId: order.id,
      total: order.total,
      channel,
      message:
        channel === 'bizum'
          ? `Comanda ${order.id} reservada. Fes el Bizum (només pagaments) al 640 543 624 posant el teu nom i el codi de comanda al concepte. Atenció al client / WhatsApp: 640 543 626.`
          : `Comanda ${order.id} reservada. Envia'ns el missatge de WhatsApp per confirmar-la.`,
    });
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    }
    console.error('Error al crear la comanda manual:', error);
    return NextResponse.json(
      { success: false, error: 'No hem pogut registrar la comanda. Torna-ho a provar.' },
      { status: 500 }
    );
  }
}
