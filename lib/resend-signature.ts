import { timingSafeEqual, webcrypto } from 'node:crypto';

const MAX_SIGNATURE_AGE_SECONDS = 5 * 60;

export interface HeaderReader {
  get(name: string): string | null;
}

/**
 * Verificación Svix (la que usa Resend) sin dependencias nuevas.
 * Cuerpo firmado: `${svix-id}.${svix-timestamp}.${body}` con HMAC-SHA256.
 */
export async function verifySvixSignature(
  body: string,
  headers: HeaderReader,
  secret = process.env.RESEND_WEBHOOK_SECRET,
  nowMs = Date.now()
): Promise<boolean> {
  if (!secret) return false;

  const id = headers.get('svix-id');
  const timestampHeader = headers.get('svix-timestamp');
  const signatureHeader = headers.get('svix-signature');
  if (!id || !timestampHeader || !signatureHeader) return false;

  const timestamp = Number(timestampHeader);
  if (!Number.isFinite(timestamp)) return false;
  if (Math.abs(nowMs / 1000 - timestamp) > MAX_SIGNATURE_AGE_SECONDS) return false;

  const encodedKey = secret.startsWith('whsec_') ? secret.slice(6) : secret;
  let key: webcrypto.CryptoKey;
  try {
    key = await webcrypto.subtle.importKey(
      'raw',
      Buffer.from(encodedKey, 'base64'),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
  } catch {
    return false;
  }

  const signed = new TextEncoder().encode(`${id}.${timestampHeader}.${body}`);
  const signature = await webcrypto.subtle.sign('HMAC', key, signed);
  const expected = Buffer.from(signature).toString('base64');

  return signatureHeader
    .split(' ')
    .map((part) => part.replace(/^v1,/, ''))
    .some((candidate) => {
      const received = Buffer.from(candidate);
      const wanted = Buffer.from(expected);
      return received.length === wanted.length && timingSafeEqual(received, wanted);
    });
}
