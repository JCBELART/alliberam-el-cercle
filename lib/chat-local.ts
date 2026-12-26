/**
 * Respondedor local del xat de la web general.
 *
 * - 0 € permanents: cap API externa, cap clau, cap targeta, cap crèdit, cap
 *   model que pugui desaparèixer. Només codi que corre al nostre servidor.
 * - Només respon amb les dades verificades del negoci (les mateixes que les
 *   6 respostes guiades). Si no sap la resposta, dona el telèfon de contacte.
 * - El client rep sempre una resposta en català, perquè no hi ha cap petició
 *   a un tercer ni cap saldo que s'esgoti.
 */

export const FALLBACK_ANSWER =
  'No ho sé amb certesa. Truca al 640 543 626 i t’ho expliquem.';

/** Textos verificats, els mateixos que mostra el xat de respostes ràpides. */
const ANSWERS = {
  price:
    'Cada ampolla costa 7,50 €. A la nostra plataforma podràs triar el transport i el preu que prefereixis: veuràs les opcions disponibles amb els seus preus abans de confirmar la compra.',
  purchase:
    'A la nostra plataforma pots pagar amb targeta o Bizum de forma segura. Només cal que triïs les ampolles, les etiquetes i el transport que prefereixis, i confirmis la compra.',
  name:
    "Sí. A partir de 6 ampolles, l'etiqueta contraetiqueta es personalitza gratuïtament amb el nom que triïs. És una edició limitada de 500 ampolles numerades.",
  certificate:
    "Quan confirmem la comanda t'enviem per correu el certificat personal d'autenticitat en PDF, amb el número de col·lecció de cada ampolla. Imprimeix el certificat i escaneja amb la càmera del mòbil el QR que hi surt imprès: et portarà a una experiència única en realitat augmentada, creada per a la teva ampolla. No cal instal·lar res.",
  delivery:
    'El lliurament depèn de l’opció que triïs en fer la comanda: pots rebre-la a casa o recollir-la al punt que tu ens indiquis. Un cop confirmada, t’informarem dels terminis i de com es farà el lliurament. Si tens qualsevol dubte, truca’ns.',
  contact:
    "Sense problema: som nosaltres qui t'atenem un a un. Truca al 640 543 626 (contacte i consultes) o escriu-nos per WhatsApp.",
  wine:
    'El CERCLE és un vi de la Terra Alta d’edició limitada: 500 ampolles numerades. Cada ampolla costa 7,50 € i les despeses d’enviament depenen del destí i de l’opció de transport triada; es mostren abans de confirmar la compra.',
} as const;

/** Treu accents, majúscules i signes per comparar preguntes escrites a mà. */
function normalizeQuestion(question: string): string {
  return question
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Entén també paraules habituals en castellà, sense canviar el text mostrat. */
function withSynonyms(text: string): string {
  return text
    .replace(/\bprecio\b/g, 'preu')
    .replace(/\bcuanto\b|\bcuanta\b|\bquanto\b/g, 'quant')
    .replace(/\benvio\b/g, 'enviament')
    .replace(/\bpago\b/g, 'pagament')
    .replace(/\btarjeta\b/g, 'targeta')
    .replace(/\bentrega\b/g, 'lliurament')
    .replace(/\btelefono\b/g, 'telefon')
    .replace(/\bcontacto\b/g, 'contacte')
    .replace(/\bcertificado\b/g, 'certificat')
    .replace(/\bdevolucion\b/g, 'devolucio');
}

/** Ordre important: el cas més específic va primer. */
const INTENTS: ReadonlyArray<{ test: RegExp; answer: string }> = [
  {
    // Abans que "correu" o "enviament": el certificat també arriba per correu.
    test: /certificat|autenticitat|\bqr\b|escanej|imprimeix|imprimir|camera|realitat augmentada|experiencia|col.leccio|\bpdf\b/i,
    answer: ANSWERS.certificate,
  },
  { test: /persona|humana?\b|parlar|hablar|truca|telefon|contacte|whatsapp|atencio|dubte|consulta/i, answer: ANSWERS.contact },
  { test: /personalitz|nom\b|etiqueta|contraetiqueta|\b6\b|\bfranc\b/i, answer: ANSWERS.name },
  // Abans que "lliurament": "quant costa l'enviament" és una pregunta de preu.
  { test: /preu|precio|costa|quant\b|val\b|tarifa|despeses|despesa/i, answer: ANSWERS.price },
  { test: /enviament|enviar|transport|lliurament|entrega|rebre|rebe|recollir|arribar|termini|paquet|correu|\bon\b|\bquan\b/i, answer: ANSWERS.delivery },
  { test: /pagament|pagar|targeta|bizum|comprar|compra|plataforma|\bweb\b|segur|checkout|confirmar/i, answer: ANSWERS.purchase },
  { test: /\bvi\b|terra alta|ampolla|edicio|numerad|\b500\b/i, answer: ANSWERS.wine },
];

/** Darrera barrera: cap resposta pot contradir les regles comercials tancades. */
export function safeAnswer(text: string): string {
  const forbidden = [
    /viure\s+l?['’]?experi[eè]ncia/i,
    /viu\s+l?['’]?experi[eè]ncia/i,
    /5[.,]50/,
    /640[\s]?543[\s]?624/,
    /pagament\s+en\s+mà/i,
    /packlink/i,
    /ollama/i,
    /\/comprar?\b/i,
    /https?:\/\//i,
  ];

  return !text || forbidden.some((pattern) => pattern.test(text))
    ? FALLBACK_ANSWER
    : text;
}

/** Respon sempre, sense xarxa, sense claus i sense cost. */
export function answerQuestion(question: string): string {
  const normalized = withSynonyms(normalizeQuestion(question));
  if (normalized.length < 3) return FALLBACK_ANSWER;

  const intent = INTENTS.find(({ test }) => test.test(normalized));
  return safeAnswer(intent ? intent.answer : FALLBACK_ANSWER);
}
