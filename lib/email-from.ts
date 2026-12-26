/**
 * Identidad de correo única para todo el sistema (pedidos, facturas, alertas).
 *
 * Tres decisiones deliberadas para que no vuelva a pasar lo de ALB-2026-QXJZDJ:
 *
 * 1. El buzón genérico anterior NO es real y se ha retirado de todo el proyecto.
 *    identidad de envío `no-reply@`, que no necesita buzón: Resend tiene el
 *    dominio verificado con `receiving: disabled` y todas las respuestas se
 *    redirigen al correo real del administrador.
 * 2. Resend solo puede enviar desde dominios verificados (`alliberamelcercle.digital`
 *    y `cryptar.es`). `joancarlesdisseny@hotmail.com` NO se puede poner en `From`:
 *    Rechazaría el envío y rompería SPF/DKIM. Por eso va siempre en `Reply-To`.
 * 3. El display name se fija sin comillas ni apóstrofos: `EL CERCLE`
 *    era interpretado como spam por Avast aunque DKIM fuera correcto.
 *
 * Las variables antiguas `RESEND_FROM` / `RESEND_REPLY_TO` se ignoran a propósito:
 * así una configuración obsoleta no puede reintroducir el remitente problemático.
 */

export const CANONICAL_EMAIL_FROM = 'EL CERCLE <no-reply@alliberamelcercle.digital>';
export const CONTACT_EMAIL = 'joancarlesdisseny@hotmail.com';

/** Remitente usado por TODOS los correos transaccionales y de alerta. */
export function emailFrom(): string {
  return CANONICAL_EMAIL_FROM;
}

/** Buzón real al que llegan las respuestas y los avisos de contacto. */
export function contactEmail(): string {
  return CONTACT_EMAIL;
}
