import { NextResponse } from 'next/server';
import { createErasureRequest } from '../../../../lib/erasure';
import { sendErasureRequestEmail } from '../../../../lib/email';
import { captureError, logEvent } from '../../../../lib/monitoring';
import { enforceRateLimit } from '../../../../lib/rate-limit';

export const dynamic = 'force-dynamic';

/**
 * Sol·licitud pública de supressió de dades (RGPD art. 17).
 *
 * Resposta sempre genèrica: no es confirma si el correu existeix o no, per no
 * permetre enumerar clients. L'administrador rep un avís i executa el borrar
 * des del panell.
 */
export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, 'privacy-erasure', {
    limit: 3,
    windowMs: 10 * 60_000,
  });
  if (limited) return limited;

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  const email = String(body?.email ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return NextResponse.json(
      { success: false, error: 'El correu electrònic no és vàlid.' },
      { status: 400 }
    );
  }

  try {
    const erasureRequest = await createErasureRequest({
      email,
      orderId: body?.orderId ? String(body.orderId) : null,
      name: body?.name ? String(body.name) : undefined,
      reason: body?.reason ? String(body.reason) : undefined,
    });

    // L'avís al administrador és best-effort: la sol·licitud ja està desada.
    try {
      await sendErasureRequestEmail({
        id: erasureRequest.id,
        email: erasureRequest.email,
        orderId: erasureRequest.orderId,
        name: erasureRequest.name,
        reason: erasureRequest.reason,
      });
    } catch (emailError) {
      logEvent(
        'gdpr_erasure_notify_failed',
        { requestId: erasureRequest.id, message: (emailError as Error)?.message },
        'warn'
      );
    }

    return NextResponse.json(
      {
        success: true,
        reference: erasureRequest.id,
        message:
          'Hem rebut la teva sol·licitud. La revisarem i la farem efectiva en un termini màxim d’un mes.',
      },
      { status: 202 }
    );
  } catch (error) {
    await captureError(error, { source: 'privacy_erasure' });
    return NextResponse.json(
      {
        success: false,
        error: 'No hem pogut registrar la sol·licitud. Torna-ho a provar o escriu-nos.',
      },
      { status: 500 }
    );
  }
}
