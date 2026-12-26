import 'server-only';

import {
  fiscalCounterKey,
  formatFiscalNumber,
  type FiscalDocumentKind,
} from './invoice-format';
import { updateOrder } from './orders';
import { readJson, updateJson } from './storage';
import type { Order } from './types';

/**
 * Assignació de números fiscals correlatius.
 *
 * El comptador viu a `invoices/counters.json` i es desa amb `updateJson`, que
 * fa servir ETag/`ifMatch` i reintents perquè dos pedidos simultanis no puguin
 * agafar el mateix número.
 *
 * A més del comptador es guarda un mapa d'assignacions (`kind:orderId:ref`), de
 * manera que si Stripe reintenta un webhook o es reenvia un correu, es recupera
 * el MATEIX número en lloc de cremar-ne un de nou. Així s'eviten salts.
 */

const COUNTERS_PATH = 'invoices/counters.json';

/**
 * Data d'entrada en vigor de la sèrie A. Els pedidos anteriors ja podien haver
 * estat facturats amb la nomenclatura antiga `FC-<any>-<6 caràcters>`. Aquests
 * NO es renumeren: en reenviar la factura es reconstrueix el mateix número.
 */
const LEGACY_CUTOFF = '2026-11-11T00:00:00.000Z';

interface CounterDocument {
  /** Últim correlatiu emès per sèrie+any. */
  counters: Record<string, number>;
  /** Número assignat a cada document, per idempotència. */
  allocations: Record<string, string>;
}

const EMPTY_COUNTERS: CounterDocument = { counters: {}, allocations: {} };

function allocationKey(
  kind: FiscalDocumentKind,
  orderId: string,
  reference: string
): string {
  return `${kind}:${orderId}:${reference}`;
}

export interface AssignFiscalNumberInput {
  orderId: string;
  kind: FiscalDocumentKind;
  /** Referència estable per idempotència (p. ex. l'ID del càrrec reembossat). */
  reference?: string;
  /** Data d'emissió; per defecte, ara. */
  date?: Date;
}

/**
 * Retorna el número fiscal del document, creant-lo si encara no existeix.
 * És idempotent per (tipus, pedido, referència).
 */
export async function assignFiscalNumber({
  orderId,
  kind,
  reference = '1',
  date = new Date(),
}: AssignFiscalNumberInput): Promise<string> {
  const year = date.getFullYear();
  const key = allocationKey(kind, orderId, reference);
  const seriesKey = fiscalCounterKey(kind, year);

  // Lectura ràpida: si ja està assignat no cal escriure res.
  const current = await readJson<CounterDocument>(COUNTERS_PATH);
  const already = current?.data?.allocations?.[key];
  if (already) return already;

  const next = await updateJson<CounterDocument>(COUNTERS_PATH, EMPTY_COUNTERS, (document) => {
    const counters = document.counters ?? {};
    const allocations = document.allocations ?? {};

    // Un altre procés pot haver-lo assignat mentre esperàvem el ETag.
    if (allocations[key]) return { counters, allocations };

    const sequence = (counters[seriesKey] ?? 0) + 1;
    counters[seriesKey] = sequence;
    allocations[key] = formatFiscalNumber(kind, year, sequence);
    return { counters, allocations };
  });

  const assigned = next.allocations[key];
  if (!assigned) {
    throw new Error(`No s'ha pogut assignar el número fiscal per a ${orderId}.`);
  }
  return assigned;
}

/**
 * Assegura que un pedido amb dades de factura té número abans d'emetre el PDF
 * i el desa al pedido. Si ja en tenia (per exemple, un reintent), no en crea un
 * altre.
 */
export async function ensureInvoiceNumber(order: Order): Promise<Order> {
  if (order.invoiceNumber || !order.invoice) return order;

  if (order.createdAt < LEGACY_CUTOFF) {
    // Factura anterior a la sèrie A: es conserva la nomenclatura original per
    // no renumerar un document ja emès al client.
    const legacyYear = new Date(order.createdAt).getFullYear();
    const legacyNumber = `FC-${legacyYear}-${order.id.slice(-6)}`;
    return updateOrder(order.id, (current) => {
      if (current.invoiceNumber) return current;
      return {
        ...current,
        invoiceNumber: legacyNumber,
        invoiceIssuedAt: new Date().toISOString(),
      };
    });
  }

  const number = await assignFiscalNumber({
    orderId: order.id,
    kind: 'invoice',
    reference: '1',
  });

  return updateOrder(order.id, (current) => {
    if (current.invoiceNumber) return current;
    return {
      ...current,
      invoiceNumber: number,
      invoiceIssuedAt: new Date().toISOString(),
    };
  });
}

/**
 * Assigna el número de la factura rectificativa (sèrie R) d'un reembossament i
 * el desa al pedido. És idempotent per referència: si el webhook es repeteix,
 * no es crea un document nou.
 */
export async function issueCreditNote(
  order: Order,
  reference: string,
  amountCents: number
): Promise<Order> {
  const existing = order.creditNotes ?? [];
  if (existing.some((note) => note.reference === reference)) return order;

  const number = await assignFiscalNumber({
    orderId: order.id,
    kind: 'creditNote',
    reference,
  });
  const issuedAt = new Date().toISOString();

  return updateOrder(order.id, (current) => {
    const notes = current.creditNotes ?? [];
    if (notes.some((note) => note.reference === reference)) return current;
    return {
      ...current,
      creditNoteNumber: number,
      creditNoteIssuedAt: issuedAt,
      creditNotes: [
        ...notes,
        {
          number,
          amount: Math.abs(amountCents),
          issuedAt,
          reference,
        },
      ],
    };
  });
}
