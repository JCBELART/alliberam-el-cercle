import { NextResponse } from 'next/server';
import { getOrder } from '../../../../../lib/orders';
import {
  confirmManualOrder,
  resendOrderEmail,
  setOrderNotes,
  setOrderStatus,
} from '../../../../../lib/admin-orders';
import { executeErasure } from '../../../../../lib/erasure';
import type { OrderStatus } from '../../../../../lib/types';

export const dynamic = 'force-dynamic';

const VALID_STATUSES: OrderStatus[] = [
  'pending_payment',
  'pending_bizum',
  'pending_whatsapp',
  'paid',
  'confirmed',
  'shipped',
  'cancelled',
  'refunded',
];

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  try {
    const order = await getOrder(params.id);
    if (!order) {
      return NextResponse.json({ error: 'Comanda no trobada.' }, { status: 404 });
    }
    return NextResponse.json({ order });
  } catch (error) {
    console.error('Error al cargar la comanda:', error);
    return NextResponse.json({ error: 'No se ha podido cargar la comanda.' }, { status: 500 });
  }
}

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  try {
    const body = await request.json();
    const action = String(body?.action ?? '');

    switch (action) {
      case 'confirm': {
        const { order, emailWarning } = await confirmManualOrder(params.id);
        return NextResponse.json({ success: true, order, warning: emailWarning });
      }
      case 'resend': {
        const { order, emailWarning } = await resendOrderEmail(params.id);
        return NextResponse.json({ success: true, order, warning: emailWarning });
      }
      case 'status': {
        const status = String(body?.status ?? '') as OrderStatus;
        if (!VALID_STATUSES.includes(status)) {
          return NextResponse.json({ error: 'Estat no valid.' }, { status: 400 });
        }
        const order = await setOrderStatus(params.id, status);
        return NextResponse.json({ success: true, order });
      }
      case 'notes': {
        const order = await setOrderNotes(params.id, String(body?.notes ?? ''));
        return NextResponse.json({ success: true, order });
      }
      case 'erase': {
        // Supressió de dades personals (RGPD). Las facturas se conservan por
        // obligación legal; se anonimiza el resto.
        if (body?.confirm !== true) {
          return NextResponse.json(
            { error: 'Cal confirmar explícitament l’esborrat de dades.' },
            { status: 400 }
          );
        }
        const result = await executeErasure(params.id, 'admin');
        return NextResponse.json({ success: true, ...result });
      }
      default:
        return NextResponse.json({ error: 'Accio no reconeguda.' }, { status: 400 });
    }
  } catch (error) {
    console.error('Error al actualizar la comanda:', error);
    const message = error instanceof Error ? error.message : 'Error desconegut.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
