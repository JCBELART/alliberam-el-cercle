import 'server-only';

import { randomBytes } from 'crypto';
import {
  deleteJson,
  readJson,
  updateJson,
  writeJson,
  listJson,
  AlreadyExistsError,
} from './storage';
import type {
  Lead,
  Order,
  OrderItem,
  OrderSummary,
  TokenRecord,
} from './types';

const ORDER_PREFIX = 'orders/';
const INDEX_PATH = 'state/orders-index.json';
const SESSION_PREFIX = 'sessions/';
const PAYMENT_PREFIX = 'payments/';
const TOKEN_PREFIX = 'tokens/';
const LEAD_PREFIX = 'leads/';
const WEBHOOK_PREFIX = 'webhook-events/';

/** Una sessió de Stripe oberta més de 30 min s'considera abandonada. */
const STALE_PENDING_MS = 30 * 60 * 1000;

const ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function newOrderId(): string {
  const bytes = randomBytes(6);
  let suffix = '';
  for (let index = 0; index < bytes.length; index += 1) {
    suffix += ID_ALPHABET[bytes[index] % ID_ALPHABET.length];
  }
  return `ALB-2026-${suffix}`;
}

function orderPath(id: string): string {
  return `${ORDER_PREFIX}${id}.json`;
}

export function summarizeOrder(order: Order): OrderSummary {
  const serials = order.items.map((item) => item.serial);
  return {
    id: order.id,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    status: order.status,
    paymentMethod: order.paymentMethod,
    customerName: order.customer.name,
    customerEmail: order.customer.email,
    total: order.total,
    bottleCount: order.items.length,
    batch: order.items[0]?.batch ?? null,
    serialFrom: serials.length ? Math.min(...serials) : null,
    serialTo: serials.length ? Math.max(...serials) : null,
    emailSentAt: order.emailSentAt,
  };
}

async function updateIndex(order: Order): Promise<void> {
  const summary = summarizeOrder(order);
  await updateJson<OrderSummary[]>(INDEX_PATH, [], (current) => {
    const next = current.filter((entry) => entry.id !== summary.id);
    next.push(summary);
    next.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    return next;
  });
}

export async function createOrder(
  input: Omit<Order, 'id' | 'createdAt' | 'updatedAt'>
): Promise<Order> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const now = new Date().toISOString();
    const order: Order = {
      ...input,
      id: newOrderId(),
      createdAt: now,
      updatedAt: now,
    };
    try {
      await writeJson(orderPath(order.id), order, { createOnly: true });
    } catch (error) {
      if (error instanceof AlreadyExistsError) continue;
      throw error;
    }
    try {
      await updateIndex(order);
    } catch (error) {
      console.error(`No se pudo indexar el pedido ${order.id}:`, error);
    }
    return order;
  }
  throw new Error('No se ha podido generar un identificador de pedido único.');
}

export async function getOrder(id: string): Promise<Order | null> {
  if (!/^ALB-2026-[A-Z0-9]{4,10}$/.test(id)) return null;
  const stored = await readJson<Order>(orderPath(id));
  return stored?.data ?? null;
}

export async function updateOrder(
  id: string,
  mutator: (order: Order) => Order,
  attempts = 6
): Promise<Order> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const stored = await readJson<Order>(orderPath(id));
    if (!stored) throw new Error(`Pedido ${id} no encontrado.`);
    const next = mutator(structuredClone(stored.data));
    next.updatedAt = new Date().toISOString();
    try {
      await writeJson(orderPath(id), next, { etag: stored.etag });
    } catch (error) {
      if ((error as { name?: string })?.name === 'PreconditionFailedError') {
        // Espera creciente con jitter: el ETag de una escritura recién hecha
        // puede tardar algo en ser visible al volver a leer el documento.
        await delay(150 * 2 ** Math.min(attempt, 4) + Math.floor(Math.random() * 150));
        continue;
      }
      throw error;
    }

    // El pedido ya está guardado: si el índice falla no se debe deshacer ni
    // repetir la escritura (el índice se puede reconstruir).
    await safeUpdateIndex(next, id);
    return next;
  }

  // Último recurso: guardar sobre la última versión leída sin comprobar ETag.
  // Es preferible conservar el estado (por ejemplo emailSentAt o emailError) a
  // perderlo; dos acciones de administración simultáneas sobre el mismo pedido
  // son muy improbables en esta campaña.
  const latest = await readJson<Order>(orderPath(id));
  if (!latest) throw new Error(`Pedido ${id} no encontrado.`);
  const next = mutator(structuredClone(latest.data));
  next.updatedAt = new Date().toISOString();
  console.warn(
    `[orders] Escritura forzada del pedido ${id}: agotados los reintentos condicionales.`
  );
  await writeJson(orderPath(id), next);
  await safeUpdateIndex(next, id);
  return next;
}

async function safeUpdateIndex(order: Order, id: string): Promise<void> {
  try {
    await updateIndex(order);
  } catch (error) {
    console.error(`No se pudo actualizar el índice de pedidos (${id}):`, error);
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function listOrders(): Promise<OrderSummary[]> {
  // Los carritos abandonados de Stripe dejaban pedidos `pending_payment` para
  // siempre (pasó con ALB-2026-LFHVGC). Se cancelan solos antes de mostrar el
  // panel; el pedido real pagado NO se toca.
  try {
    await cancelStalePendingOrders();
  } catch (error) {
    console.error('No se pudieron cancelar los pagos abandonados:', error);
  }

  // El índice es solo una caché: si una escritura concurrente falló, el pedido
  // existe en Blob pero no aparece en el panel (pasó con ALB-2026-QXJZDJ).
  // Reconstruirlo siempre a partir de los documentos garantiza que ninguna
  // venta quede oculta; solo se escribe si ha cambiado.
  return rebuildOrderIndex();
}

/**
 * Cancela las sesiones de pago abandonadas. Devuelve los IDs cancelados.
 * Un webhook tardío de Stripe todavía podrá marcar ese pedido como pagado:
 * cancelar aquí solo limpia la vista, no descarta el cobro real.
 */
export async function cancelStalePendingOrders(nowMs = Date.now()): Promise<string[]> {
  const documents = await listJson<Order>(ORDER_PREFIX);
  const cancelled: string[] = [];

  for (const { data } of documents) {
    if (data.status !== 'pending_payment') continue;
    const created = Date.parse(data.createdAt);
    if (!Number.isFinite(created) || nowMs - created < STALE_PENDING_MS) continue;

    await updateOrder(data.id, (order) => {
      if (order.status !== 'pending_payment') return order;
      const note = `Cancel·lada automàticament: sessió de pagament abandonada (${new Date(nowMs).toISOString()}).`;
      return {
        ...order,
        status: 'cancelled',
        cancelledAt: new Date(nowMs).toISOString(),
        adminNotes: [order.adminNotes, note].filter(Boolean).join(' · ').slice(0, 2000),
      };
    });
    cancelled.push(data.id);
  }

  return cancelled;
}

/**
 * Reutiliza un checkout de Stripe aún abierto para el mismo cliente e importe.
 * Así un doble clic en «Pagar» no crea dos pedidos (uno pagado y otro pendiente).
 */
export async function findReusablePendingStripeOrder(
  email: string,
  totalCents: number,
  nowMs = Date.now()
): Promise<Order | null> {
  const documents = await listJson<Order>(ORDER_PREFIX);
  const normalizedEmail = email.trim().toLowerCase();
  let best: Order | null = null;

  for (const { data } of documents) {
    if (data.status !== 'pending_payment' || data.paymentMethod !== 'stripe') continue;
    if (!data.stripeSessionId) continue;
    if (data.customer.email.trim().toLowerCase() !== normalizedEmail) continue;
    if (data.total !== totalCents) continue;

    const created = Date.parse(data.createdAt);
    if (!Number.isFinite(created) || nowMs - created > STALE_PENDING_MS) continue;
    if (!best || created > Date.parse(best.createdAt)) best = data;
  }

  return best;
}

export async function rebuildOrderIndex(): Promise<OrderSummary[]> {
  const documents = await listJson<Order>(ORDER_PREFIX);
  const summaries = documents.map((document) => summarizeOrder(document.data));
  summaries.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  const stored = await readJson<OrderSummary[]>(INDEX_PATH);
  if (stored && JSON.stringify(stored.data) === JSON.stringify(summaries)) {
    return summaries;
  }

  // Sin ETag: el índice se puede recalcular siempre, así que un conflicto de
  // concurrencia no debe tumbar la vista de pedidos ni el botón de reconstruir.
  try {
    await writeJson(INDEX_PATH, summaries);
  } catch (error) {
    console.error('No se pudo guardar la caché del índice de pedidos:', error);
  }
  return summaries;
}

export async function getOrderByStripeSession(sessionId: string): Promise<Order | null> {
  if (!sessionId) return null;
  const stored = await readJson<{ orderId: string }>(`${SESSION_PREFIX}${sessionId}.json`);
  if (!stored) return null;
  return getOrder(stored.data.orderId);
}

export async function linkStripeSession(sessionId: string, orderId: string): Promise<void> {
  await writeJson(
    `${SESSION_PREFIX}${sessionId}.json`,
    { orderId, createdAt: new Date().toISOString() },
    { createOnly: true }
  );
}

/**
 * Índex payment_intent -> pedido. Permet trobar el pedido quan Stripe envia
 * esdeveniments de càrrec (reembossaments) que no porten la sessió de checkout.
 */
export async function linkPaymentIntent(
  paymentIntentId: string | undefined,
  orderId: string
): Promise<void> {
  if (!paymentIntentId || !/^pi_[A-Za-z0-9_]+$/.test(paymentIntentId)) return;
  await writeJson(
    `${PAYMENT_PREFIX}${paymentIntentId}.json`,
    { orderId, createdAt: new Date().toISOString() },
    { createOnly: true }
  ).catch((error) => {
    if ((error as { name?: string })?.name !== 'AlreadyExistsError') throw error;
  });
}

export async function getOrderByPaymentIntent(
  paymentIntentId: string
): Promise<Order | null> {
  if (!paymentIntentId || !/^pi_[A-Za-z0-9_]+$/.test(paymentIntentId)) return null;

  const stored = await readJson<{ orderId: string }>(
    `${PAYMENT_PREFIX}${paymentIntentId}.json`
  );
  if (stored) return getOrder(stored.data.orderId);

  // Pedidos creados antes de existir este índice: búsqueda puntual. Es un caso
  // poco frecuente (un reembolso), así que el coste es aceptable.
  const documents = await listJson<Order>(ORDER_PREFIX);
  const match = documents
    .map((document) => document.data)
    .find((order) => order.stripePaymentIntentId === paymentIntentId);
  if (!match) return null;

  // Guardamos el índice para la próxima vez.
  await linkPaymentIntent(paymentIntentId, match.id).catch(() => {});
  return match;
}

export async function createTokenRecords(order: Order): Promise<void> {
  await Promise.all(
    order.items.map(async (item) => {
      const record: TokenRecord = {
        token: item.token,
        orderId: order.id,
        labelId: item.labelId,
        labelName: item.labelName,
        wineType: item.wineType,
        serial: item.serial,
        batch: item.batch,
        ownerName: order.personalizedName || order.customer.name,
        createdAt: new Date().toISOString(),
      };
      await writeJson(`${TOKEN_PREFIX}${item.token}.json`, record, { createOnly: true }).catch(
        (error) => {
          if ((error as { name?: string })?.name !== 'AlreadyExistsError') throw error;
        }
      );
    })
  );
}

export async function getTokenRecord(token: string): Promise<TokenRecord | null> {
  if (!token || !/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  const stored = await readJson<TokenRecord>(`${TOKEN_PREFIX}${token}.json`);
  return stored?.data ?? null;
}

export function itemForDisplay(item: OrderItem) {
  return {
    labelId: item.labelId,
    labelName: item.labelName,
    wineType: item.wineType,
    serial: item.serial,
    batch: item.batch,
    token: item.token,
  };
}

export function publicOrder(order: Order) {
  return {
    id: order.id,
    status: order.status,
    createdAt: order.createdAt,
    customerName: order.customer.name,
    personalizedName: order.personalizedName,
    total: order.total,
    emailSentAt: order.emailSentAt,
    items: order.items.map(itemForDisplay),
  };
}

export async function hasWebhookEvent(eventId: string): Promise<boolean> {
  const stored = await readJson<{ receivedAt: string }>(`${WEBHOOK_PREFIX}${eventId}.json`);
  return Boolean(stored);
}

/**
 * Reserva un evento de Stripe de forma atómica.
 *
 * Devuelve `true` solo a la primera invocación. Un `AlreadyExistsError` significa
 * que el evento YA está registrado, es decir: éxito, no error. Stripe reenvía
 * eventos con frecuencia; antes este caso se trataba como fallo y generaba
 * correos de alerta critical/warning aunque el pedido estuviera perfecto.
 *
 * La reserva se hace ANTES de procesar el evento para que dos invocaciones
 * concurrentes no puedan enviar dos veces el correo del pedido.
 */
export async function markWebhookEvent(eventId: string, type: string): Promise<boolean> {
  try {
    await writeJson(
      `${WEBHOOK_PREFIX}${eventId}.json`,
      { receivedAt: new Date().toISOString(), type },
      { createOnly: true }
    );
    return true;
  } catch (error) {
    if (error instanceof AlreadyExistsError) return false;
    // Blob también puede comunicar el conflicto por mensaje en algunas versiones.
    if ((error as { name?: string })?.name === 'AlreadyExistsError') return false;
    throw error;
  }
}

/** Libera la reserva si el procesamiento falló, para que Stripe pueda reintentar. */
export async function releaseWebhookEvent(eventId: string): Promise<void> {
  await deleteJson(`${WEBHOOK_PREFIX}${eventId}.json`);
}

export async function createLead(input: Omit<Lead, 'id' | 'createdAt'>): Promise<Lead> {
  const lead: Lead = {
    ...input,
    id: `LEAD-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`,
    createdAt: new Date().toISOString(),
  };
  await writeJson(`${LEAD_PREFIX}${lead.id}.json`, lead, { createOnly: true });
  return lead;
}

export async function listLeads(): Promise<Lead[]> {
  const documents = await listJson<Lead>(LEAD_PREFIX);
  return documents
    .map((document) => document.data)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}
