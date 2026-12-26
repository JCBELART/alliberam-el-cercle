import { NextResponse } from 'next/server';
import { getStock } from '../../../lib/campaign';
import { enforceRateLimit } from '../../../lib/rate-limit';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: Request) {
  const limited = await enforceRateLimit(request, 'stock', {
    limit: 120,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const stock = await getStock();
    return NextResponse.json(stock, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (error) {
    console.error('Error al consultar el stock:', error);
    return NextResponse.json(
      { error: 'No se ha podido consultar la disponibilidad.' },
      { status: 500 }
    );
  }
}
