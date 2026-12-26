import { safeAnswer } from './chat-local';

/**
 * IA real gratuïta amb dos proveïdors sense targeta:
 *  1. Groq (pla Free): clau GROQ_API_KEY, modeles gpt-oss, sense projectes de
 *     Cloud i sense ús de les dades per entrenar.
 *  2. Gemini (pla gratis de Google): clau GEMINI_API_KEY, com a segon recurs.
 *
 * Si un proveïdor arriba al límit o falla, es prova l'altre. Si cap respon,
 * s'usa el respondedor local (lib/chat-local.ts): el client sempre rep una
 * resposta en català i el cost continua sent 0 €.
 *
 * Les claus es desem només a Vercel, mai al codi ni al xat.
 */

const GROQ_MODELS = ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'] as const;
const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'] as const;

export const INSTRUCTIONS = `Ets l'ajudant oficial d'EL CERCLE, un vi de la Terra Alta. Respon sempre en català, en text pla (sense HTML, markdown ni enllaços), de forma breu (màxim 80 paraules) i centrada en la pregunta.

DADES VERIFICADES. NOMÉS pots afirmar això:
- Edició limitada de 500 ampolles numerades de vi de la Terra Alta.
- Preu: 7,50 € per ampolla. Les despeses d'enviament depenen del destí i de l'opció de transport triada; es mostren abans de confirmar la compra.
- Pagament segur amb targeta o Bizum a la web general.
- A partir de 6 ampolles, la contraetiqueta es personalitza amb el nom de franc.
- En confirmar la comanda s'envia per correu el certificat personal d'autenticitat en PDF. Cal IMPRIMIR aquest certificat i escanejar amb la càmera del mòbil el codi QR que hi surt imprès per accedir a una experiència única en realitat augmentada. No cal instal·lar res.
- Lliurament: rebre l'ampolla a casa o recollir-la al punt que el client indiqui. Els terminis s'informen en confirmar la comanda.
- Contacte i consultes: 640 543 626.
- El canal de WhatsApp és atès personalment per l'equip.

PROHIBICIONS ABSOLUTES:
- L'experiència només s'assoleix després d'imprimir el certificat rebut per correu i escanejar el seu QR. No ho presentis com a quelcom que es pugui fer directament des de la web ni abreugis aquest pas.
- No esmentis el 640 543 624, els 5,50 €, el pagament en mà, el cotxe, la província de Barcelona, Packlink ni cap model d'IA.
- No inventis preus, descomptes, dates, terminis, premis ni dades que no apareguin en aquesta llista.
- No donis enllaços ni instruccions tècniques.
- Si no saps la resposta amb certesa, respon exactament: "No ho sé amb certesa. Truca al 640 543 626 i t'ho expliquem."`;

export type FreeAIResult = { answer: string | null; detail: string };
export type FreeAIKeys = { groq: string; gemini: string };

/** Darrera barrera: descarta qualsevol resposta que trenqui les regles. */
function accept(text: string, tag: string, failures: string[]): string | null {
  if (!text) {
    failures.push(`${tag}:buit`);
    return null;
  }
  if (safeAnswer(text) !== text) {
    failures.push(`${tag}:bloquejat`);
    return null;
  }
  return text;
}

async function askGroq(
  question: string,
  apiKey: string,
  failures: string[],
): Promise<string | null> {
  if (!apiKey) return null;

  for (const model of GROQ_MODELS) {
    try {
      const response = await fetch(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: INSTRUCTIONS },
              { role: 'user', content: question },
            ],
            max_tokens: 1024,
            temperature: 0,
          }),
          signal: AbortSignal.timeout(5000),
        },
      );

      if (!response.ok) {
        failures.push(`groq:${model}:${response.status}`);
        console.error('[chat-ai] Groq ha fallat:', model, response.status);
        continue;
      }

      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = payload.choices?.[0]?.message?.content?.trim();
      const accepted = accept(text ?? '', `groq:${model}`, failures);
      if (accepted) return accepted;
    } catch (error) {
      failures.push(`groq:${model}:error`);
      console.error(
        '[chat-ai] Groq sense resposta:',
        model,
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  return null;
}

async function askGemini(
  question: string,
  apiKey: string,
  failures: string[],
): Promise<string | null> {
  if (!apiKey) return null;

  for (const model of GEMINI_MODELS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'x-goog-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: INSTRUCTIONS }] },
          contents: [{ role: 'user', parts: [{ text: question }] }],
          generationConfig: { maxOutputTokens: 1024, temperature: 0 },
        }),
        signal: AbortSignal.timeout(5000),
      });

      if (!response.ok) {
        failures.push(`gemini:${model}:${response.status}`);
        console.error('[chat-ai] Gemini ha fallat:', model, response.status);
        continue;
      }

      const payload = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = payload.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      const accepted = accept(text ?? '', `gemini:${model}`, failures);
      if (accepted) return accepted;
    } catch (error) {
      failures.push(`gemini:${model}:error`);
      console.error(
        '[chat-ai] Gemini sense resposta:',
        model,
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  return null;
}

/** Prova Groq i després Gemini; retorna null si cap ha funcionat. */
export async function askFreeAI(
  question: string,
  keys: FreeAIKeys,
): Promise<FreeAIResult> {
  if (!keys.groq && !keys.gemini) {
    return { answer: null, detail: 'sense-clau' };
  }

  const failures: string[] = [];
  const answer =
    (await askGroq(question, keys.groq, failures)) ??
    (await askGemini(question, keys.gemini, failures));

  return answer
    ? { answer, detail: 'ok' }
    : { answer: null, detail: failures.join('|') || 'sense-resposta' };
}
