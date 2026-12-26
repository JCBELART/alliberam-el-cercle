#!/usr/bin/env node
/**
 * Estado de autenticación del correo (SPF, DKIM, DMARC) y plan para pasar
 * DMARC de `p=none` a `p=quarantine`.
 *
 * Uso:
 *   npm run dmarc                      Informe legible
 *   npm run dmarc -- --json            Salida para máquinas
 *   npm run dmarc -- --expect=quarantine
 *                                      Sale con 1 si DMARC aún no está en cuarentena
 *                                      (se usa justo después de cambiar el registro)
 *
 * Consulta DNS por DoH (Cloudflare 1.1.1.1): no necesita claves, ni paquetes,
 * ni acceso al buzón. Solo lee registros públicos.
 *
 * Contexto (13/12/2026): el informe DMARC agregado de Google del 12/12/2026
 * (día del Lote 3 de Brevo) dio 177 mensajes, 177 autenticados, 0 fallos.
 * Los `spf=fail` de ese informe son desalineación (Brevo usa su propio
 * Return-Path `kg.d.sender-sib.com`), no un SPF roto: DKIM alineado lo cubre.
 *
 * Plan: enviar el Lote 3b (Y–Z), esperar informes limpios y, a partir del
 * 27/12/2026, publicar el registro nuevo en Nominalia y verificar con
 * `npm run dmarc -- --expect=quarantine`.
 */

const DOMAIN = 'alliberamelcercle.digital';
const DMARC_NAME = `_dmarc.${DOMAIN}`;
const DKIM_SELECTORS = ['brevo1', 'brevo2'];

// Referencia: último informe DMARC limpio conocido (12/12/2026, 177 correos).
const LAST_CLEAN_REPORT = '2026-12-12';
// A partir de aquí se puede endurecer la política (tras el Lote 3b).
const PROMOTE_FROM = '2026-12-27';

// Registro nuevo (copiar tal cual en Nominalia) y vuelta atrás.
const TARGET_DMARC = `v=DMARC1; p=quarantine; sp=quarantine; pct=100; rua=mailto:joancarlesdisseny@hotmail.com; adkim=r; aspf=r`;
const ROLLBACK_DMARC = `v=DMARC1; p=none; rua=mailto:joancarlesdisseny@hotmail.com; adkim=r; aspf=r`;

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const expect = (args.find((arg) => arg.startsWith('--expect=')) || '').split('=')[1] || null;

async function doh(name, type) {
  const url = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`;
  const response = await fetch(url, {
    headers: { accept: 'application/dns-json' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`DoH ${name} ${type}: HTTP ${response.status}`);
  return response.json();
}

/** Devuelve los TXT ya concatenados (los registros largos vienen en trozos). */
async function txt(name, depth = 0) {
  const json = await doh(name, 'TXT');
  const answers = json.Answer || [];
  const cname = answers.find((entry) => entry.type === 5);
  if (cname && depth < 3) return txt(String(cname.data).replace(/\.$/, ''), depth + 1);

  return answers
    .filter((entry) => entry.type === 16)
    .map((entry) => {
      const raw = String(entry.data);
      const chunks = raw.match(/"([^"]*)"/g);
      if (!chunks) return raw;
      return chunks.map((chunk) => chunk.slice(1, -1)).join('');
    });
}

const results = [];
function check(level, name, detail) {
  results.push({ level, name, detail });
}

function parseTags(record) {
  const tags = {};
  for (const part of record.split(';')) {
    const index = part.indexOf('=');
    if (index <= 0) continue;
    tags[part.slice(0, index).trim().toLowerCase()] = part.slice(index + 1).trim();
  }
  return tags;
}

function daysBetween(fromIso, toMs) {
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  return Math.ceil((toMs - from) / 86_400_000);
}

function daysUntil(dateIso) {
  return Math.ceil((Date.parse(`${dateIso}T00:00:00Z`) - Date.now()) / 86_400_000);
}

const now = Date.now();

// ── DKIM de Brevo ───────────────────────────────────────────────────────────
for (const selector of DKIM_SELECTORS) {
  const name = `${selector}._domainkey.${DOMAIN}`;
  try {
    const records = await txt(name);
    if (records.length === 0) {
      check('fail', `DKIM ${selector}`, `no existe el registro TXT ${name}`);
      continue;
    }
    const record = records.join(' | ');
    const key = (record.match(/p=([A-Za-z0-9+/=]+)/) || [])[1] || '';
    if (!record.includes('v=DKIM1') && !record.includes('k=rsa')) {
      check('warn', `DKIM ${selector}`, 'el registro no parece una clave DKIM');
    } else if (key.length < 300) {
      check('fail', `DKIM ${selector}`, `clave demasiado corta (${key.length} caracteres)`);
    } else {
      check('ok', `DKIM ${selector}`, `clave RSA publicada (${key.length} caracteres)`);
    }
  } catch (error) {
    check('fail', `DKIM ${selector}`, `error de DNS: ${error.message}`);
  }
}

// ── SPF ─────────────────────────────────────────────────────────────────────
try {
  const records = (await txt(DOMAIN)).filter((record) => /^v=spf1\b/i.test(record));
  if (records.length === 0) {
    check('fail', 'SPF', 'no hay registro SPF en el dominio raíz');
  } else if (records.length > 1) {
    check('fail', 'SPF', `${records.length} registros SPF: solo puede haber uno`);
  } else {
    const record = records[0];
    const all = (record.match(/\s([~+-]?)all\b/i) || [])[1] ?? '?';
    const detail =
      all === '~'
        ? 'softfail (~all), correcto para convivir con otros servicios'
        : all === '-'
          ? 'hardfail (-all), estricto'
          : 'sin mecanismo "all" al final';
    check(all === '?' ? 'warn' : 'ok', 'SPF', `${detail} · ${record}`);
    if (!/sendinblue|brevo/i.test(record)) {
      check(
        'warn',
        'SPF y Brevo',
        'Brevo no está en el SPF del dominio raíz: es lo normal porque Brevo firma con su propio Return-Path; no rompe DMARC'
      );
    }
  }
} catch (error) {
  check('fail', 'SPF', `error de DNS: ${error.message}`);
}

// ── DMARC ───────────────────────────────────────────────────────────────────
let dmarcPolicy = null;
try {
  const records = (await txt(DMARC_NAME)).filter((record) => /^v=DMARC1\b/i.test(record));
  if (records.length === 0) {
    check('fail', 'DMARC', `no hay registro en ${DMARC_NAME}`);
  } else if (records.length > 1) {
    check('fail', 'DMARC', `${records.length} registros DMARC en ${DMARC_NAME}: los receptores los ignoran`);
  } else {
    const tags = parseTags(records[0]);
    dmarcPolicy = tags.p || null;

    if (!tags.p) check('fail', 'DMARC', 'falta la etiqueta p=');
    else if (tags.p === 'none') check('warn', 'DMARC', 'p=none (solo observa, no bloquea suplantaciones)');
    else check('ok', 'DMARC', `p=${tags.p} (política activa)`);

    check(tags.rua ? 'ok' : 'fail', 'DMARC rua', tags.rua || 'sin rua=: no recibirás informes');

    if (tags.adkim && tags.adkim !== 'r') check('warn', 'DMARC adkim', `adkim=${tags.adkim}`);
    if (tags.aspf && tags.aspf !== 'r') check('warn', 'DMARC aspf', `aspf=${tags.aspf}`);
    check('ok', 'DMARC publicado', records[0]);
  }
} catch (error) {
  check('fail', 'DMARC', `error de DNS: ${error.message}`);
}

// ── Calendario ──────────────────────────────────────────────────────────────
const daysToPromote = daysUntil(PROMOTE_FROM);
const daysSinceReport = daysBetween(LAST_CLEAN_REPORT, now);

if (dmarcPolicy === 'quarantine' || dmarcPolicy === 'reject') {
  check('ok', 'Plan', `ya está en p=${dmarcPolicy}: nada que hacer`);
} else if (daysToPromote <= 0) {
  check('warn', 'Plan', 'ya toca endurecer a p=quarantine: publica el registro nuevo en Nominalia');
} else {
  check(
    'ok',
    'Plan',
    `faltan ${daysToPromote} día(s) para el ${PROMOTE_FROM} (han pasado ${daysSinceReport} desde el informe limpio del ${LAST_CLEAN_REPORT})`
  );
}

// ── Salida ──────────────────────────────────────────────────────────────────
const icons = { ok: '✔', warn: '!', fail: '✖' };
const failures = results.filter((result) => result.level === 'fail');
const warnings = results.filter((result) => result.level === 'warn');

if (asJson) {
  console.log(
    JSON.stringify(
      {
        domain: DOMAIN,
        dmarcPolicy,
        promoteFrom: PROMOTE_FROM,
        daysToPromote,
        failures: failures.length,
        warnings: warnings.length,
        checks: results,
        target: TARGET_DMARC,
        rollback: ROLLBACK_DMARC,
      },
      null,
      2
    )
  );
} else {
  console.log(`Autenticación de correo · ${DOMAIN}\n`);
  for (const result of results) {
    console.log(`${icons[result.level]} ${result.name.padEnd(16)} ${result.detail}`);
  }
  console.log('');
  console.log(`${failures.length} fallo(s), ${warnings.length} aviso(s).`);
  console.log('');
  console.log('Registro nuevo (Nominalia → Zona DNS → TXT _dmarc):');
  console.log(`  ${TARGET_DMARC}`);
  console.log('Vuelta atrás:');
  console.log(`  ${ROLLBACK_DMARC}`);
}

if (expect && dmarcPolicy !== expect) {
  console.error(`\n✖ Se esperaba p=${expect} y el DNS publica p=${dmarcPolicy ?? 'ninguno'}.`);
  process.exit(1);
}

if (failures.length > 0) process.exit(1);
