#!/usr/bin/env node
/**
 * Comprobación de "listo para cobrar de verdad" (P0).
 *
 * Uso:
 *   npm run check:prod
 *
 * Lee `.env.local` (sin imprimir valores secretos) y el entorno del proceso.
 * Sale con código 1 si falta algo imprescindible para producción.
 *
 * IMPORTANTE: las claves live de Stripe y el webhook live SOLO se pueden crear
 * desde el dashboard de Stripe. Este script no las crea: comprueba que ya están.
 */

import fs from 'node:fs';
import path from 'node:path';

function loadEnvLocal() {
  const file = path.join(process.cwd(), '.env.local');
  const values = {};
  if (!fs.existsSync(file)) return values;
  for (const rawLine of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const index = line.indexOf('=');
    if (index <= 0) continue;
    const key = line.slice(0, index).trim();
    let value = line.slice(index + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

const env = { ...loadEnvLocal(), ...process.env };

const results = [];
function check(level, name, detail) {
  results.push({ level, name, detail });
}

const stripeKey = env.STRIPE_SECRET_KEY || '';
if (!stripeKey) {
  check('fail', 'STRIPE_SECRET_KEY', 'no configurada');
} else if (stripeKey.startsWith('sk_live_') || stripeKey.startsWith('rk_live_')) {
  check('ok', 'STRIPE_SECRET_KEY', 'modo LIVE');
} else if (stripeKey.startsWith('sk_test_') || stripeKey.startsWith('rk_test_')) {
  check(
    'fail',
    'STRIPE_SECRET_KEY',
    `sigue en modo TEST (${stripeKey.slice(0, 8)}...)`
  );
} else {
  check('fail', 'STRIPE_SECRET_KEY', 'formato desconocido (se espera sk_live_ o rk_live_)');
}

check(
  env.STRIPE_WEBHOOK_SECRET ? 'ok' : 'fail',
  'STRIPE_WEBHOOK_SECRET',
  env.STRIPE_WEBHOOK_SECRET
    ? 'presente (verifica en el dashboard que el endpoint sea el LIVE)'
    : 'no configurada'
);

const publishable = env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || '';
if (!publishable) {
  check('warn', 'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY', 'no configurada (opcional si usas Checkout Session)');
} else if (publishable.startsWith('pk_live_')) {
  check('ok', 'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY', 'modo LIVE');
} else {
  check('warn', 'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY', 'sigue en modo TEST');
}

const siteUrl = (env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '');
check(
  siteUrl === 'https://www.alliberamelcercle.digital' ? 'ok' : 'warn',
  'NEXT_PUBLIC_SITE_URL',
  siteUrl || 'no configurada (se usará el dominio de producción por defecto)'
);

const hasBlob = Boolean(env.BLOB_READ_WRITE_TOKEN || env.BLOB_STORE_ID);
check(
  hasBlob ? 'ok' : 'warn',
  'BLOB_READ_WRITE_TOKEN / BLOB_STORE_ID',
  hasBlob
    ? 'Blob store conectada'
    : 'no está en .env.local (normal en local). Confirma en Vercel → Storage que la Blob store está conectada al proyecto de producción.'
);

check(
  env.RESEND_API_KEY ? 'ok' : 'fail',
  'RESEND_API_KEY',
  env.RESEND_API_KEY ? 'presente' : 'sin Resend no se envían facturas ni certificados'
);

check(
  'ok',
  'RESEND_FROM / RESEND_REPLY_TO',
  'la app ignora los valores antiguos: From=EL CERCLE <no-reply@alliberamelcercle.digital> (dominio verificado), Reply-To=joancarlesdisseny@hotmail.com (buzón real)'
);

check(
  env.RESEND_WEBHOOK_SECRET ? 'ok' : 'warn',
  'RESEND_WEBHOOK_SECRET',
  env.RESEND_WEBHOOK_SECRET
    ? 'webhook de rebotes/quejas verificado'
    : 'sin webhook de Resend: no verás rebotes ni correos en SCAM hasta que el cliente te lo diga'
);

const adminPassword = env.ADMIN_PASSWORD || '';
if (!adminPassword) {
  check('fail', 'ADMIN_PASSWORD', 'sin contraseña: el panel no está protegido o queda abierto');
} else if (adminPassword.length < 12) {
  check('warn', 'ADMIN_PASSWORD', 'contraseña corta (mínimo recomendado: 12 caracteres)');
} else {
  check('ok', 'ADMIN_PASSWORD', 'configurada');
}

check(
  env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN ? 'ok' : 'warn',
  'UPSTASH_REDIS_REST_URL/TOKEN',
  env.UPSTASH_REDIS_REST_URL ? 'rate limiting compartido activo' : 'sin Upstash: fallback en memoria por instancia'
);

check(
  env.ALERT_WEBHOOK_URL ? 'ok' : 'warn',
  'ALERT_WEBHOOK_URL',
  env.ALERT_WEBHOOK_URL ? 'alertas activas' : 'sin webhook de alertas (Slack/Discord/Teams)'
);

check(
  env.SENTRY_DSN ? 'ok' : 'warn',
  'SENTRY_DSN',
  env.SENTRY_DSN ? 'Sentry activo' : 'sin Sentry: solo logs estructurados'
);

const icons = { ok: '✔', warn: '!', fail: '✖' };
for (const result of results) {
  console.log(`${icons[result.level]} ${result.name.padEnd(40)} ${result.detail}`);
}

const failures = results.filter((result) => result.level === 'fail');
const warnings = results.filter((result) => result.level === 'warn');

console.log('');
console.log(`${failures.length} fallo(s), ${warnings.length} aviso(s).`);

if (failures.length > 0) {
  console.log('\nNo está listo para cobrar en producción. Corrige los fallos marcados con ✖.');
  process.exit(1);
}

console.log('\nVariables de entorno OK. Recuerda probar en TEST un pago con 3-D Secure y un reembolso antes de pasar a live.');
