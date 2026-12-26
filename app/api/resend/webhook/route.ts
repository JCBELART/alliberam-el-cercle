import { NextResponse } from 'next/server';
import { logEvent, alert } from '../../../../lib/monitoring';
import { verifySvixSignature } from '../../../../lib/resend-signature';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALERT_EVENTS = new Set([
  'email.bounced',
  'email.complained',
  'email.delivery_delayed',
  'email.failed',
]);

export async function POST(request: Request) {
  const body = await request.text();

  if (!(await verifySvixSignature(body, request.headers))) {
    logEvent('resend_webhook_invalid_signature', {}, 'warn');
    return NextResponse.json({ error: 'Firma no válida.' }, { status: 400 });
  }

  let event: {
    type?: string;
    data?: {
      email_id?: string;
      to?: string[] | string;
      subject?: string;
      bounce?: { message?: string; subType?: string };
      complaint?: { feedback?: { feedbackType?: string } };
    };
  };
  try {
    event = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: 'JSON no válido.' }, { status: 400 });
  }

  const type = String(event.type || 'unknown');
  const data = event.data || {};
  const to = Array.isArray(data.to) ? data.to.join(', ') : String(data.to || '');

  if (ALERT_EVENTS.has(type)) {
    const reason =
      data.bounce?.message ||
      data.bounce?.subType ||
      data.complaint?.feedback?.feedbackType ||
      'sin detalle';
    logEvent('resend_delivery_issue', { type, emailId: data.email_id, to, reason }, 'warn');
    await alert('warning', `Resend · ${type}`, {
      emailId: data.email_id,
      para: to,
      asunto: data.subject,
      motivo: reason,
    });
  } else {
    logEvent('resend_webhook', { type, emailId: data.email_id }, 'info');
  }

  return NextResponse.json({ received: true });
}
