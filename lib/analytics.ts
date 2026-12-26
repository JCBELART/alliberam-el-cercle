'use client';

/**
 * Dispara l'esdeveniment `purchase` a GA4 i al Pixel de Meta quan el client
 * ja ha pagat.
 *
 * Només fa res si el visitant ha acceptat cookies: GA4 i MetaPixel defineixen
 * `gtag` i `fbq` abans de carregar els seus scripts. Així qui tria
 * "necessàries" no envia cap dada.
 */

export interface PurchaseItem {
  item_id: string;
  item_name: string;
  item_category: string;
  quantity: number;
  price: number;
}

export interface PurchasePayload {
  transaction_id: string;
  value: number;
  currency: string;
  items: PurchaseItem[];
}

export function trackPurchase(payload: PurchasePayload): void {
  if (typeof window === 'undefined') return;

  const w = window as Window & {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
    fbq?: (...args: unknown[]) => void;
  };

  const send = () => {
    if (typeof w.gtag !== 'function') return;

    w.gtag('event', 'purchase', {
      transaction_id: payload.transaction_id,
      value: payload.value,
      currency: payload.currency,
      items: payload.items,
    });

    // Meta Pixel: el mateix esdeveniment de compra, amb dades de producte.
    if (typeof w.fbq === 'function') {
      w.fbq('track', 'Purchase', {
        value: payload.value,
        currency: payload.currency,
        content_ids: payload.items.map((item) => item.item_id),
        content_type: 'product',
        num_items: payload.items.reduce((total, item) => total + item.quantity, 0),
      });
    }
  };

  if (typeof w.gtag === 'function') {
    send();
    return;
  }

  // GA es pot carregar uns mil·lisegons després (script asíncron). Escoltem
  // l'esdeveniment de consentiment per no perdre la conversió, sense enviar
  // res si el visitant tria "necessàries".
  window.addEventListener('elcercle-cookies-choice', send, { once: true });
}
