import { afterEach, describe, expect, it } from 'vitest';
import { CANONICAL_EMAIL_FROM, CONTACT_EMAIL, contactEmail, emailFrom } from '../lib/email-from';

const originalFrom = process.env.RESEND_FROM;
const originalReplyTo = process.env.RESEND_REPLY_TO;
afterEach(() => {
  if (originalFrom === undefined) delete process.env.RESEND_FROM;
  else process.env.RESEND_FROM = originalFrom;
  if (originalReplyTo === undefined) delete process.env.RESEND_REPLY_TO;
  else process.env.RESEND_REPLY_TO = originalReplyTo;
});

describe('identidad de los correos', () => {
  it('fuerza siempre el remitente limpio del dominio verificado', () => {
    process.env.RESEND_FROM = 'OLD SENDER <old-sender@example.invalid>';
    expect(emailFrom()).toBe(CANONICAL_EMAIL_FROM);
    expect(emailFrom()).toBe('EL CERCLE <no-reply@alliberamelcercle.digital>');
  });

  it('nunca usa un dominio no verificado aunque la variable lo diga', () => {
    process.env.RESEND_FROM = 'Joan Carles <joancarlesdisseny@hotmail.com>';
    expect(emailFrom()).toBe(CANONICAL_EMAIL_FROM);
  });

  it('las respuestas van siempre al buzón real, nunca al genérico antiguo', () => {
    process.env.RESEND_REPLY_TO = 'old-sender@example.invalid';
    expect(contactEmail()).toBe(CONTACT_EMAIL);
    expect(contactEmail()).toBe('joancarlesdisseny@hotmail.com');
  });
});
