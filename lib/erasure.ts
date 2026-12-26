import 'server-only';

import { randomBytes } from 'crypto';
import { logEvent } from './monitoring';
import { getOrder, updateOrder } from './orders';
import { deleteJson, listJson, updateJson, writeJson } from './storage';
import type { Lead, Order, TokenRecord } from './types';

/**
 * Dret de supressió (RGPD, art. 17).
 *
 * Dues peces:
 *  1. `createErasureRequest`: el client demana el borrar de les seves dades des
 *     del web. Es desa una sol·licitud pendent i s'avisa l'administrador.
 *  2. `executeErasure`: l'administrador l'executa sobre un pedido. S'anonimitzen
 *     les dades de contacte i la personalització, s'esborren els leads i es
 *     desa un registre d'auditoria.
 *
 * IMPORTANT (obligació legal): les factures emeses NO s'esborren. La normativa
 * fiscal obliga a conservar-les. Es conserva el document fiscal (número,
 * imports i dades de facturació) i s'anonimitza la resta. Així es compleix el
 * RGPD sense destruir un registre comptable que la llei obliga a mantenir.
 */

const REQUEST_PREFIX = 'erasure-requests/';
const AUDIT_PATH = 'audit/erasure-log.json';
const TOKEN_PREFIX = 'tokens/';
const LEAD_PREFIX = 'leads/';

const ANON_NAME = 'CLIENT ANONIMITZAT';
const ANON_EMAIL_DOMAIN = 'anonimitzat.invalid';

export interface ErasureRequest {
  id: string;
  createdAt: string;
  email: string;
  orderId: string | null;
  name?: string;
  reason?: string;
  status: 'pending' | 'completed';
  completedAt?: string;
  actor?: string;
}

export interface ErasureAuditEntry {
  at: string;
  action: 'request' | 'execute';
  orderId: string | null;
  actor: string;
  emailHash: string;
  deletedLeads?: number;
  tokensAnonymized?: number;
  notes?: string;
}

function normalizeEmail(value: unknown): string {
  return String(value ?? '').trim().toLowerCase().slice(0, 180);
}

function emailHash(email: string): string {
  // Només per poder correlacionar sol·licituds sense guardar l'email a
  // l'auditoria. No s'usa mai per identificar la persona.
  let hash = 0;
  for (let index = 0; index < email.length; index += 1) {
    hash = (hash * 31 + email.charCodeAt(index)) | 0;
  }
  return `h${(hash >>> 0).toString(16)}`;
}

function newRequestId(): string {
  return `RGPD-${Date.now().toString(36).toUpperCase()}-${randomBytes(3)
    .toString('hex')
    .toUpperCase()}`;
}

async function appendAudit(entry: ErasureAuditEntry): Promise<void> {
  await updateJson<ErasureAuditEntry[]>(AUDIT_PATH, [], (current) => {
    const next = Array.isArray(current) ? current : [];
    next.push(entry);
    // Es conserva l'historial complet, però es limita per evitar creixement
    // indefinit del document.
    return next.slice(-500);
  });
}

/**
 * Crea una sol·licitud de supressió. És idempotent: si ja hi ha una sol·licitud
 * pendent per al mateix email, es retorna la que existeix.
 */
export async function createErasureRequest(input: {
  email: string;
  orderId?: string | null;
  name?: string;
  reason?: string;
}): Promise<ErasureRequest> {
  const email = normalizeEmail(input.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new Error('El correu electrònic no és vàlid.');
  }

  const existing = await listErasureRequests();
  const pending = existing.find(
    (request) => request.email === email && request.status === 'pending'
  );
  if (pending) return pending;

  const request: ErasureRequest = {
    id: newRequestId(),
    createdAt: new Date().toISOString(),
    email,
    orderId: input.orderId ? String(input.orderId).slice(0, 40) : null,
    name: input.name ? String(input.name).slice(0, 120) : undefined,
    reason: input.reason ? String(input.reason).slice(0, 500) : undefined,
    status: 'pending',
  };

  await writeJson(`${REQUEST_PREFIX}${request.id}.json`, request, { createOnly: true });
  await appendAudit({
    at: request.createdAt,
    action: 'request',
    orderId: request.orderId,
    actor: 'customer',
    emailHash: emailHash(email),
  });
  logEvent('gdpr_erasure_requested', { requestId: request.id, orderId: request.orderId });

  return request;
}

export async function listErasureRequests(): Promise<ErasureRequest[]> {
  const documents = await listJson<ErasureRequest>(REQUEST_PREFIX);
  return documents
    .map((document) => document.data)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

async function anonymizeTokens(order: Order): Promise<number> {
  if (order.items.length === 0) return 0;
  const owned = new Set(order.items.map((item) => item.token));
  let updated = 0;

  const documents = await listJson<TokenRecord>(TOKEN_PREFIX);
  for (const document of documents) {
    if (!owned.has(document.data.token)) continue;
    await updateJson<TokenRecord>(document.pathname, document.data, (record) => ({
      ...record,
      ownerName: ANON_NAME,
    }));
    updated += 1;
  }
  return updated;
}

async function deleteLeadsFor(email: string, phone?: string): Promise<number> {
  const documents = await listJson<Lead>(LEAD_PREFIX);
  let deleted = 0;
  for (const document of documents) {
    const lead = document.data;
    const matchesEmail = normalizeEmail(lead.email) === email;
    const matchesPhone = Boolean(phone) && lead.phone === phone;
    if (!matchesEmail && !matchesPhone) continue;
    await deleteJson(document.pathname);
    deleted += 1;
  }
  return deleted;
}

/**
 * Executa la supressió sobre un pedido concret.
 *
 * Anonimitza: nom, email, telèfon, adreça, ciutat, codi postal, país,
 * personalització i noms dels tokens. Elimina els leads que coincideixin.
 * Conserva: imports, estat, números de factura i dades fiscals (obligació
 * legal de conservació de factures).
 */
export async function executeErasure(
  orderId: string,
  actor = 'admin'
): Promise<{
  order: Order;
  deletedLeads: number;
  tokensAnonymized: number;
}> {
  const order = await getOrder(orderId);
  if (!order) throw new Error('Comanda no trobada.');
  if (order.dataErasure) {
    return {
      order,
      deletedLeads: 0,
      tokensAnonymized: 0,
    };
  }

  const originalEmail = normalizeEmail(order.customer.email);
  const originalPhone = order.customer.phone;

  const deletedLeads = originalEmail
    ? await deleteLeadsFor(originalEmail, originalPhone)
    : 0;

  // Email anonimitzat determinista: conserva la unicidad sin guardar el real.
  const anonymousEmail = `anon-${order.id.toLowerCase()}@${ANON_EMAIL_DOMAIN}`;
  const executedAt = new Date().toISOString();

  const anonymized = await updateOrder(order.id, (current) => ({
    ...current,
    customer: {
      name: ANON_NAME,
      email: anonymousEmail,
      phone: '',
      address: 'ANONIMITZAT',
      city: 'ANONIMITZAT',
      postalCode: '00000',
      country: 'ES',
    },
    personalizedName: null,
    marketingConsent: false,
    cancelledAt: current.cancelledAt,
    dataErasure: {
      requestedAt: current.dataErasure?.requestedAt,
      executedAt,
      actor,
    },
  }));

  const tokensAnonymized = await anonymizeTokens(anonymized);

  // Marca como completadas las solicitudes pendientes de este email/pedido.
  const requests = await listErasureRequests();
  for (const request of requests) {
    if (request.status !== 'pending') continue;
    if (request.email !== originalEmail && request.orderId !== order.id) continue;
    await updateJson<ErasureRequest>(
      `${REQUEST_PREFIX}${request.id}.json`,
      request,
      (current) => ({
        ...current,
        status: 'completed',
        completedAt: executedAt,
        actor,
      })
    );
  }

  await appendAudit({
    at: executedAt,
    action: 'execute',
    orderId: order.id,
    actor,
    emailHash: emailHash(originalEmail),
    deletedLeads,
    tokensAnonymized,
  });

  logEvent('gdpr_erasure_executed', {
    orderId: order.id,
    actor,
    deletedLeads,
    tokensAnonymized,
  });

  return { order: anonymized, deletedLeads, tokensAnonymized };
}
