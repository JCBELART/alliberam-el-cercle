import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifySvixSignature } from '../lib/resend-signature';

const secret = 'whsec_' + Buffer.from('clave-de-prueba-svix').toString('base64');
const body = JSON.stringify({ type: 'email.bounced', data: { email_id: '01abc' } });
const now = 1_793_000_000_000;
const id = 'msg_test';
const timestamp = String(Math.floor(now / 1000));
const signature = createHmac('sha256', Buffer.from('clave-de-prueba-svix'))
  .update(`${id}.${timestamp}.${body}`)
  .digest('base64');

function headers(signatureHeader: string | null = `v1,${signature}`) {
  return {
    get(name: string) {
      if (name === 'svix-id') return id;
      if (name === 'svix-timestamp') return timestamp;
      if (name === 'svix-signature') return signatureHeader;
      return null;
    },
  };
}

describe('webhook de entrega de Resend', () => {
  it('acepta una firma Svix válida', async () => {
    expect(await verifySvixSignature(body, headers(), secret, now)).toBe(true);
  });

  it('rechaza una firma manipulada', async () => {
    expect(await verifySvixSignature(body + ' ', headers(), secret, now)).toBe(false);
  });

  it('rechaza un evento antiguo', async () => {
    expect(await verifySvixSignature(body, headers(), secret, now + 10 * 60 * 1000)).toBe(false);
  });

  it('rechaza peticiones sin secreto configurado', async () => {
    expect(await verifySvixSignature(body, headers(), undefined, now)).toBe(false);
  });
});
