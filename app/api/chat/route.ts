import { askFreeAI } from '../../../lib/chat-ai';
import { answerQuestion } from '../../../lib/chat-local';

/**
 * Endpoint del xat lliure de la web general.
 *
 * 1. Prova la IA real de Groq (pla Free, sense targeta ni projectes) i després
 *    Gemini (pla gratis). Les claus estan només a Vercel.
 * 2. Si cap proveïdor respon, fa servir el respondedor local en català.
 *    Així sempre hi ha resposta i el cost és 0 €.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function POST(request: Request) {
  let question = '';
  try {
    const body = (await request.json()) as { question?: unknown };
    question =
      typeof body.question === 'string' ? body.question.trim().slice(0, 300) : '';
  } catch {
    return Response.json({ error: 'Pregunta no vàlida.' }, { status: 400 });
  }

  if (question.length < 3) {
    return Response.json({ error: 'Pregunta massa curta.' }, { status: 400 });
  }

  const ai = await askFreeAI(question, {
    groq: process.env.GROQ_API_KEY ?? '',
    gemini: process.env.GEMINI_API_KEY ?? '',
  });
  if (ai.answer) {
    return Response.json(
      { answer: ai.answer },
      { headers: { 'x-chat-mode': 'ai', 'x-chat-detail': 'ok' } },
    );
  }

  return Response.json(
    { answer: answerQuestion(question) },
    { headers: { 'x-chat-mode': 'local', 'x-chat-detail': ai.detail } },
  );
}
