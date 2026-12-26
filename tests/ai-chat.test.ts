import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { answerQuestion, FALLBACK_ANSWER } from '../lib/chat-local';
import { INSTRUCTIONS } from '../lib/chat-ai';

/**
 * IA real gratuïta amb Groq (pla Free, sense targeta ni projectes) i Gemini
 * com a segon recurs. Les claus estan només a Vercel. Si tots dos fallen, el
 * respondedor local garanteix una resposta en català amb dades verificades.
 */

const at = (relative: string) =>
  fileURLToPath(new URL(relative, import.meta.url));

const read = (relative: string) => readFileSync(at(relative), 'utf8');

describe('xat amb IA gratuïta i resposta local de reserva', () => {
  it('només fa servir models de cost 0, sense clau ni targeta', () => {
    const ai = read('../lib/chat-ai.ts');
    const route = read('../app/api/chat/route.ts');

    expect(ai).toContain('openai/gpt-oss-20b');
    expect(ai).toContain('openai/gpt-oss-120b');
    expect(ai).toContain('api.groq.com/openai/v1/chat/completions');
    expect(ai).toContain('gemini-3.5-flash-lite');
    expect(ai).toContain('gemini-3.1-flash-lite');
    expect(ai).toContain('generativelanguage.googleapis.com');
    expect(ai).toContain('x-goog-api-key');
    expect(route).toContain('process.env.GROQ_API_KEY');
    expect(route).toContain('process.env.GEMINI_API_KEY');

    expect(ai).not.toContain('ai-gateway.vercel.sh');
    expect(ai).not.toContain('gemini-2.5-flash-lite');
    expect(ai).not.toContain('generateText');
    expect(ai).not.toContain("from 'ai'");
    expect(ai).not.toContain('AI_GATEWAY_API_KEY');
    // Cap clau escrita al codi: Groq comença per "gsk_" i Gemini per "AIza".
    expect(ai).not.toContain('gsk_');
    expect(ai).not.toContain('AIza');

    expect(route).toContain('askFreeAI');
    expect(route).toContain('answerQuestion');
    expect(route).toContain("'x-chat-mode': 'local'");

    const pkg = read('../package.json');
    expect(pkg).not.toContain('"ai":');
    expect(pkg.toLowerCase()).not.toContain('ollama');
  });

  it('el prompt de la IA tanca el coneixement a dades verificades', () => {
    expect(INSTRUCTIONS).toContain('7,50 € per ampolla');
    expect(INSTRUCTIONS).toContain('500 ampolles numerades');
    expect(INSTRUCTIONS).toContain('IMPRIMIR aquest certificat');
    expect(INSTRUCTIONS).toContain('codi QR que hi surt imprès');
    expect(INSTRUCTIONS).toContain('640 543 626');
    expect(INSTRUCTIONS).toContain('No esmentis el 640 543 624, els 5,50 €');
    expect(INSTRUCTIONS).toContain('Packlink');
  });

  it('la resposta local cobreix les preguntes habituals', () => {
    expect(answerQuestion('Quant costa?')).toContain('7,50 €');
    expect(answerQuestion('Com puc comprar?')).toContain('Bizum');
    expect(answerQuestion('Puc posar-hi el meu nom?')).toContain('6 ampolles');

    const certificate = answerQuestion('Què és el certificat?');
    expect(certificate).toContain("t'enviem per correu");
    expect(certificate).toContain('QR que hi surt imprès');

    expect(answerQuestion('Quan rebé la comanda?')).toContain(
      'al punt que tu ens indiquis',
    );
    expect(answerQuestion('Vull parlar amb una persona')).toContain(
      '640 543 626',
    );
  });

  it('la resposta local entén sinònims i preguntes en castellà', () => {
    expect(answerQuestion('¿Cuánto cuesta?')).toContain('7,50 €');
    expect(answerQuestion('¿Cómo puedo comprar?')).toContain('Bizum');
    expect(answerQuestion('Quiero hablar con una persona')).toContain(
      '640 543 626',
    );
    expect(answerQuestion('certificado QR')).toContain('Imprimeix el certificat');
  });

  it('cap resposta trenca les regles comercials tancades', () => {
    const questions = [
      'Quant costa?',
      'Com puc comprar?',
      'Puc posar-hi el meu nom?',
      'Què és el certificat?',
      'Quan rebé la comanda?',
      'Vull parlar amb una persona',
      'Vull accedir a l’experiència directament des de la web',
      'Pagueu en mà? quant costa?',
      'Quantes estrelles té?',
    ];

    for (const question of questions) {
      const answer = answerQuestion(question);
      expect(answer).not.toMatch(/5[.,]50/);
      expect(answer).not.toMatch(/640[\s]?543[\s]?624/);
      expect(answer).not.toMatch(/https?:\/\//);
      expect(answer.toLowerCase()).not.toContain('packlink');
      expect(answer.toLowerCase()).not.toContain('viure l');
      expect(answer.toLowerCase()).not.toContain('/comprar');
    }
  });

  it('si no sap la resposta, dona el telèfon de contacte', () => {
    expect(answerQuestion('Quantes estrelles té?')).toBe(FALLBACK_ANSWER);
    expect(answerQuestion('hola')).toBe(FALLBACK_ANSWER);
  });

  it('el xat segueix centrat, sense scroll i amb camp de pregunta lliure', () => {
    expect(existsSync(at('../app/api/chat/route.ts'))).toBe(true);
    const chat = read('../components/HelpChat.tsx');
    expect(chat).toContain("fetch('/api/chat'");
    expect(chat).toContain('Escriu la teva pregunta');
    expect(chat).toContain('PREGUNTA');
    expect(chat).toContain("textAlign: 'center'");
    expect(chat.toLowerCase()).not.toContain('ollama');
    expect(chat).not.toContain('askAi');
  });
});
