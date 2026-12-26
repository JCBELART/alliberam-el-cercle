import 'server-only';

import { emailFrom } from './email-from';

/**
 * Punt únic de monitorització i alertes.
 *
 * - Sempre escriu una línia JSON estructurada al log (Vercel les recull).
 * - Si hi ha `SENTRY_DSN`, envia l'error a Sentry per HTTP (sense afegir cap
 *   dependència: el projecte no té el SDK instal·lat).
 * - Si hi ha `ALERT_WEBHOOK_URL`, envia una alerta a Slack/Discord/Teams.
 *
 * Cap d'aquestes crides pot fer fallar el flux que l'ha invocada: tots els
 * errors es capturen i es registren com a màxim al log.
 */

export type LogLevel = 'info' | 'warn' | 'error';

type LogData = Record<string, unknown>;

export function logEvent(event: string, data: LogData = {}, level: LogLevel = 'info'): void {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    app: 'el-cercle',
    level,
    event,
    ...data,
  });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

interface SentryDsnParts {
  protocol: string;
  host: string;
  projectId: string;
  publicKey: string;
}

function parseDsn(dsn: string): SentryDsnParts | null {
  try {
    const url = new URL(dsn);
    const projectId = url.pathname.replace(/^\//, '').split('/').filter(Boolean).pop();
    if (!url.username || !projectId) return null;
    return {
      protocol: url.protocol,
      host: url.host,
      projectId,
      publicKey: url.username,
    };
  } catch {
    return null;
  }
}

async function sendToSentry(
  error: unknown,
  context: LogData,
  level: LogLevel
): Promise<void> {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;
  const parts = parseDsn(dsn);
  if (!parts) {
    logEvent('sentry_dsn_invalid', {}, 'warn');
    return;
  }

  const err = error instanceof Error ? error : new Error(String(error));
  const body = {
    timestamp: new Date().toISOString(),
    platform: 'javascript',
    level: level === 'error' ? 'error' : 'warning',
    logger: 'el-cercle',
    message: err.message,
    environment: process.env.VERCEL_ENV || process.env.NODE_ENV || 'production',
    release: process.env.VERCEL_GIT_COMMIT_SHA || undefined,
    server_name: process.env.VERCEL_URL || 'vercel',
    extra: context,
    exception: {
      values: [
        {
          type: err.name || 'Error',
          value: err.message,
          stacktrace: err.stack ? { frames: [{ filename: 'stack', function: err.stack }] } : undefined,
        },
      ],
    },
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    await fetch(`${parts.protocol}//${parts.host}/api/${parts.projectId}/store/`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-sentry-auth': `Sentry sentry_version=7, sentry_client=el-cercle/1.0, sentry_key=${parts.publicKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (sendError) {
    logEvent(
      'sentry_send_failed',
      { message: (sendError as Error)?.message },
      'warn'
    );
  } finally {
    clearTimeout(timeout);
  }
}

/** Ventana mínima entre dos correos de alerta con el mismo título. */
const ALERT_EMAIL_WINDOW_MS = 10 * 60 * 1000;
const lastAlertEmailAt = new Map<string, number>();

function escapeAlertHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Aviso por correo al administrador (Resend). Sin dependencias y sin poder
 * tumbar el flujo que lo invoca. Se limita a un correo cada 10 minutos por
 * título para no inundar el buzón si el fallo se repite.
 */
async function sendAlertEmail(
  severity: 'info' | 'warning' | 'critical',
  title: string,
  data: LogData
): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.ADMIN_NOTIFY_EMAIL || 'joancarlesdisseny@hotmail.com';
  if (!apiKey) return;
  // Nunca desde desarrollo ni desde los tests: solo despliegues reales.
  if (process.env.NODE_ENV !== 'production') return;

  const now = Date.now();
  const previous = lastAlertEmailAt.get(title) ?? 0;
  if (now - previous < ALERT_EMAIL_WINDOW_MS) {
    logEvent('alert_email_throttled', { title }, 'info');
    return;
  }
  lastAlertEmailAt.set(title, now);

  const from = emailFrom();
  const rows = Object.entries(data)
    .map(
      ([key, value]) =>
        `<tr><td style="padding:4px 10px 4px 0;color:#888;font-size:12px;vertical-align:top">${escapeAlertHtml(
          key
        )}</td><td style="padding:4px 0;color:#eee;font-size:12px">${escapeAlertHtml(
          typeof value === 'string' ? value : JSON.stringify(value)
        )}</td></tr>`
    )
    .join('');

  const accent = severity === 'critical' ? '#ff5555' : '#d4af37';
  const html = `
    <div style="background:#0d0d0d;padding:28px 18px;font-family:Arial,Helvetica,sans-serif">
      <div style="max-width:600px;margin:0 auto;background:#1c1c1c;border:1px solid #333;border-radius:10px;padding:26px 24px">
        <p style="margin:0 0 6px 0;color:${accent};font-size:11px;letter-spacing:2px;text-transform:uppercase">${escapeAlertHtml(
          severity
        )}</p>
        <h1 style="margin:0 0 16px 0;color:#fff;font-size:19px;font-weight:700">${escapeAlertHtml(
          title
        )}</h1>
        <table style="width:100%;border-collapse:collapse">${rows}</table>
        <p style="margin:18px 0 0 0;color:#777;font-size:11px;line-height:1.5">
          Avís automàtic de la web EL CERCLE. Encara que aquest correu arribi, la web continua
          funcionant: revisa el pedido a /admin i els logs del desplegament.
        </p>
      </div>
    </div>`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: `[EL CERCLE] ${severity.toUpperCase()} · ${title}`,
        html,
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      logEvent(
        'alert_email_rejected',
        { status: response.status, body: (await response.text()).slice(0, 300), title },
        'warn'
      );
    }
  } catch (sendError) {
    logEvent('alert_email_failed', { message: (sendError as Error)?.message }, 'warn');
  } finally {
    clearTimeout(timeout);
  }
}

export async function alert(
  severity: 'info' | 'warning' | 'critical',
  title: string,
  data: LogData = {}
): Promise<void> {
  logEvent('alert', { severity, title, ...data }, severity === 'info' ? 'info' : 'warn');

  // Correo al administrador: solo para avisos que exigen actuación.
  if (severity !== 'info') {
    await sendAlertEmail(severity, title, data);
  }

  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) return;

  const text = `[EL CERCLE][${severity.toUpperCase()}] ${title}\n${JSON.stringify(data, null, 2)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, content: text }),
      signal: controller.signal,
    });
  } catch (sendError) {
    logEvent('alert_webhook_failed', { message: (sendError as Error)?.message }, 'warn');
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Registra un error i, si hi ha Sentry/alertes configurades, l'envia.
 * Retorna sempre; no llança mai.
 */
export async function captureError(
  error: unknown,
  context: LogData = {},
  level: LogLevel = 'error'
): Promise<void> {
  const message = error instanceof Error ? error.message : String(error);
  logEvent('error', { message, ...context }, level);
  const tasks: Array<Promise<void>> = [sendToSentry(error, context, level)];
  if (level === 'error') {
    tasks.push(
      sendAlertEmail('warning', `Error a la web: ${message.slice(0, 120)}`, {
        ...context,
        message,
      })
    );
  }
  await Promise.allSettled(tasks);
}
