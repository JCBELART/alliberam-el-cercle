import 'server-only';

import { NextResponse } from 'next/server';
import { logEvent } from './monitoring';

/**
 * Rate limiting de les rutes públiques.
 *
 * - Si hi ha Upstash Redis configurat (`UPSTASH_REDIS_REST_URL` +
 *   `UPSTASH_REDIS_REST_TOKEN`), usa un comptador atòmic compartit entre
 *   instàncies (finestra fixa amb INCR + PEXPIRE).
 * - Si no, cau a un comptador en memòria. En serverless això és només una
 *   protecció best-effort per instància, però evita abusos bàsics i no bloqueja
 *   mai les vendes si Redis cau.
 *
 * No s'importa cap SDK: Upstash es crida per la seva API REST.
 */

export interface RateLimitOptions {
  /** Nombre màxim de peticions per finestra. */
  limit: number;
  /** Durada de la finestra en mil·lisegons. */
  windowMs: number;
}

export interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  backend: 'upstash' | 'memory';
}

interface MemoryEntry {
  count: number;
  resetAt: number;
}

const memoryStore = new Map<string, MemoryEntry>();
let lastCleanup = 0;
let warnedAboutFallback = false;

function cleanupMemory(now: number): void {
  if (now - lastCleanup < 60_000) return;
  lastCleanup = now;
  for (const [key, entry] of Array.from(memoryStore)) {
    if (entry.resetAt <= now) memoryStore.delete(key);
  }
}

function memoryLimit(key: string, options: RateLimitOptions): RateLimitResult {
  const now = Date.now();
  cleanupMemory(now);
  const existing = memoryStore.get(key);
  const entry =
    existing && existing.resetAt > now
      ? existing
      : { count: 0, resetAt: now + options.windowMs };

  entry.count += 1;
  memoryStore.set(key, entry);

  return {
    success: entry.count <= options.limit,
    limit: options.limit,
    remaining: Math.max(0, options.limit - entry.count),
    resetAt: entry.resetAt,
    backend: 'memory',
  };
}

function upstashConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return { url: url.replace(/\/$/, ''), token };
}

async function upstashLimit(
  key: string,
  options: RateLimitOptions
): Promise<RateLimitResult | null> {
  const config = upstashConfig();
  if (!config) return null;

  const redisKey = `elcercle:rl:${key}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1500);

  try {
    const response = await fetch(`${config.url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', redisKey],
        ['PEXPIRE', redisKey, options.windowMs, 'NX'],
      ]),
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!response.ok) throw new Error(`Upstash HTTP ${response.status}`);

    const payload = (await response.json()) as Array<{ result?: unknown; error?: string }>;
    const rawCount = payload?.[0]?.result;
    const count = typeof rawCount === 'number' ? rawCount : Number(rawCount);
    if (!Number.isFinite(count)) throw new Error('Upstash: respuesta no válida');

    return {
      success: count <= options.limit,
      limit: options.limit,
      remaining: Math.max(0, options.limit - count),
      resetAt: Date.now() + options.windowMs,
      backend: 'upstash',
    };
  } catch (error) {
    if (!warnedAboutFallback) {
      warnedAboutFallback = true;
      logEvent(
        'rate_limit_upstash_failed',
        { message: error instanceof Error ? error.message : String(error) },
        'warn'
      );
    }
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function checkRateLimit(
  key: string,
  options: RateLimitOptions
): Promise<RateLimitResult> {
  const remote = await upstashLimit(key, options);
  return remote ?? memoryLimit(key, options);
}

/** IP del client darrere del proxy de Vercel. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

/**
 * Comprova el límit i retorna una resposta 429 si s'ha superat.
 * Retorna `null` quan la petició pot continuar.
 */
export async function enforceRateLimit(
  request: Request,
  scope: string,
  options: RateLimitOptions
): Promise<NextResponse | null> {
  const ip = clientIp(request);
  const result = await checkRateLimit(`${scope}:${ip}`, options);
  if (result.success) return null;

  const retryAfter = Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000));
  logEvent(
    'rate_limit_blocked',
    { scope, ip, backend: result.backend, retryAfter },
    'warn'
  );

  return NextResponse.json(
    {
      success: false,
      error: 'Has fet massa peticions seguides. Espera uns segons i torna-ho a provar.',
    },
    {
      status: 429,
      headers: {
        'Retry-After': String(retryAfter),
        'Cache-Control': 'no-store',
      },
    }
  );
}
