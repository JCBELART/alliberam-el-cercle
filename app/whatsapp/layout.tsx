/*
 * ATENCIÓN: CANAL DE VENTA PROTEGIDO. NO BORRAR ESTE LAYOUT.
 * /whatsapp es la vía de compra de los clientes habituales (pago en mano).
 * Lo vigila tests/whatsapp-channel-protected.test.ts. El envío es SOLO por
 * correo: aquí no se abre ningún WhatsApp ni al vendedor ni al cliente.
 *
 * Las etiquetas Open Graph son las que construyen la tarjeta que se ve al
 * compartir el enlace en WhatsApp. Requisitos de Meta:
 *  - og:title, og:description y og:url no vacíos y dentro del <head>.
 *  - og:image absoluta, en https, de 300 px de ancho o más y con una
 *    proporción no superior a 4:1 (aquí 1200x630, JPEG de 55 KB).
 *  - og:url y <link rel="canonical"> deben coincidir con esta página; si el
 *    canonical apunta a otra, el rastreador descarta la tarjeta.
 */
import type { Metadata } from 'next';

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://www.alliberamelcercle.digital'
).replace(/\/$/, '');

const TITLE = "EL CERCLE — Edició limitada de 500 ampolles";
const DESCRIPTION =
  "500 ampolles numerades amb el teu nom i certificat d'autenticitat. 7,50 € per ampolla + 5,50 € d'enviament. Pagament en mà.";
const IMAGE = `${SITE_URL}/og-el-cercle.jpg`;

export const metadata: Metadata = {
  title: "Comprar — EL CERCLE",
  description:
    "Tria les teves etiquetes, indica quantes ampolles vols i envia la comanda per WhatsApp. Pagament en mà.",
  // El canonical ha de ser aquesta pàgina, no la portada.
  alternates: { canonical: `${SITE_URL}/whatsapp` },
  robots: { index: false, follow: false },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: `${SITE_URL}/whatsapp`,
    siteName: "EL CERCLE",
    locale: 'ca_ES',
    type: 'website',
    images: [
      {
        url: IMAGE,
        secureUrl: IMAGE,
        type: 'image/jpeg',
        width: 1200,
        height: 630,
        alt: "EL CERCLE",
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: [IMAGE],
  },
};

/**
 * Comptador EN LÍNIA del canal WhatsApp.
 *
 * No depèn de React ni de cap fitxer extern: va dins del HTML que rep el
 * navegador. Així, en Android on el bundle modern no arriba a executar-se,
 * els botons +/− continuen comptant i el preu esActualitza igualment. El
 * fitxer extern /whatsapp-fallback.js queda només com a reserva i detecta
 * aquest script per no comptar dues vegades.
 */
const INLINE_WHATSAPP_COUNTER = `
(function () {
  'use strict';
  if (window.__whatsappCounterReady === true) return;
  window.__whatsappCounterReady = true;

  var IDS = ['barcelona', 'girona', 'girona_ciutat', 'lleida', 'tarragona', 'manresa', 'vic', 'segadors', 'bruc'];
  var PRICE = 7.5;
  var SHIPPING = 5.5;
  var counts = {};
  for (var i0 = 0; i0 < IDS.length; i0++) counts[IDS[i0]] = 0;
  window.__whatsappCounts = counts;

  function money(n) {
    return (Math.round(n * 100) / 100).toFixed(2).replace('.', ',');
  }
  function bottleTotal() {
    var n = 0;
    for (var k in counts) if (counts.hasOwnProperty(k)) n += counts[k] || 0;
    return n;
  }
  function val(id) {
    var el = document.getElementById(id);
    return el ? String(el.value || '').replace(/^\\s+|\\s+$/g, '') : '';
  }
  function checked(id) {
    var el = document.getElementById(id);
    return !!(el && el.checked);
  }
  function dispatch() {
    var ev;
    var detail = { counts: counts, total: bottleTotal() };
    try {
      ev = new CustomEvent('whatsapp:quantities', { detail: detail });
    } catch (e) {
      ev = document.createEvent('CustomEvent');
      ev.initCustomEvent('whatsapp:quantities', false, false, detail);
    }
    document.dispatchEvent(ev);
  }
  function paint() {
    var total = bottleTotal();
    var price = total > 0 ? total * PRICE + SHIPPING : 0;
    var nodes = document.querySelectorAll('[data-qty-display]');
    for (var a = 0; a < nodes.length; a++) {
      nodes[a].textContent = String(counts[nodes[a].getAttribute('data-qty-display')] || 0);
    }
    nodes = document.querySelectorAll('[data-whatsapp-bottles]');
    for (var b = 0; b < nodes.length; b++) nodes[b].textContent = 'AMPOLLES: ' + total;
    nodes = document.querySelectorAll('[data-whatsapp-total]');
    for (var c = 0; c < nodes.length; c++) {
      nodes[c].textContent = 'TOTAL A PAGAR EN M\\u00c0: ' + money(price) + ' \\u20ac';
    }
    var unlocked = total >= 6;
    var field = document.getElementById('whatsapp-personalization-field');
    var hint = document.getElementById('whatsapp-personalization-hint');
    if (field) field.hidden = !unlocked;
    if (hint) hint.hidden = unlocked;
    window.__whatsappTotals = { total: total, price: money(price) };
    var submit = document.getElementById('whatsapp-submit');
    if (submit) submit.disabled = total === 0;
  }
  function wineFor(id) {
    var nodes = document.querySelectorAll('[data-wine-id]');
    for (var w = 0; w < nodes.length; w++) {
      if (nodes[w].getAttribute('data-wine-id') === id) {
        return nodes[w].getAttribute('data-wine-value') || 'BLANC';
      }
    }
    return 'BLANC';
  }
  function buildPayload() {
    var quantities = {};
    var wineTypes = {};
    for (var j = 0; j < IDS.length; j++) {
      quantities[IDS[j]] = counts[IDS[j]] || 0;
      wineTypes[IDS[j]] = wineFor(IDS[j]);
    }
    var wantsInvoice = checked('whatsapp-invoice-checkbox');
    return {
      quantities: quantities,
      wineTypes: wineTypes,
      customer: {
        name: val('whatsapp-client-name'),
        email: val('whatsapp-client-email'),
        phone: val('whatsapp-client-phone'),
        address: val('whatsapp-client-address'),
        city: val('whatsapp-client-city'),
        postalCode: val('whatsapp-client-postal'),
        country: 'ES'
      },
      needsInvoice: wantsInvoice,
      invoice: wantsInvoice ? {
        invoiceName: val('whatsapp-company-name'),
        taxId: val('whatsapp-company-tax-id'),
        invoiceAddress: val('whatsapp-company-address'),
        invoiceCity: val('whatsapp-company-city'),
        invoicePostalCode: val('whatsapp-company-postal')
      } : undefined,
      personalizedName: bottleTotal() >= 6
        ? (val('whatsapp-custom-name') || val('whatsapp-client-name'))
        : '',
      acceptsTerms: true,
      marketingConsent: false
    };
  }
  function postOrder() {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/whatsapp-order', true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.send(JSON.stringify(buildPayload()));
    } catch (e) { /* el servidor reintentar\\u00e0 el correu */ }
  }
  function showConfirmation() {
    var old = document.getElementById('whatsapp-inline-confirmation');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var box = document.createElement('div');
    box.id = 'whatsapp-inline-confirmation';
    box.setAttribute('style', 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483647;background:rgba(0,0,0,0.98);padding:24px;overflow:auto;display:flex;flex-direction:column;gap:16px;align-items:center;justify-content:center;text-align:center;font-family:system-ui,-apple-system,sans-serif;');
    box.innerHTML =
      '<div style="max-width:520px;width:100%;color:#fff;font:15px Arial,sans-serif;">' +
        '<span style="font-size:48px;line-height:1;">👏</span>' +
        '<h2 style="color:#d4af37;font-size:22px;font-family:serif;letter-spacing:2px;margin:12px 0;">MOLTES GRÀCIES PER LA TEVA COMPRA I MOLTES GRÀCIES PER CONFIAR AMB NOSALTRES.</h2>' +
        '<p style="color:#ccc;line-height:1.6;margin:0 0 18px 0;">Hem registrat la comanda i t&apos;hem enviat el certificat per correu. En breu et trucarem per portar-te-la a casa. <strong style="color:#fff;">SALUT!</strong></p>' +
        '<div style="display:flex;flex-wrap:wrap;gap:12px;justify-content:center;">' +
          '<button type="button" data-wa-again style="padding:14px 28px;border:none;border-radius:100px;background:#d4af37;color:#000;font-weight:bold;text-transform:uppercase;cursor:pointer;">TORNAR A COMPRAR</button>' +
          '<button type="button" data-wa-exit style="padding:14px 28px;border:2px solid rgba(255,255,255,0.6);border-radius:100px;background:transparent;color:#fff;font-weight:bold;text-transform:uppercase;cursor:pointer;">SORTIR</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(box);
    var again = box.querySelector('[data-wa-again]');
    if (again) again.addEventListener('click', function () { window.location.reload(); });
    var exit = box.querySelector('[data-wa-exit]');
    if (exit) exit.addEventListener('click', function () { window.location.href = 'https://www.google.com'; });
  }
  function onClick(event) {
    var target = event.target;
    while (target && target !== document) {
      if (target.getAttribute) {
        var spec = target.getAttribute('data-qty-change');
        if (spec) {
          var parts = spec.split(':');
          var id = parts[0];
          var delta = parseInt(parts[1], 10) || 0;
          counts[id] = Math.max(0, (counts[id] || 0) + delta);
          paint();
          dispatch();
          if (event.preventDefault) event.preventDefault();
          return;
        }
      }
      target = target.parentNode;
    }
  }
  function onSubmit(event) {
    var target = event.target;
    while (target && target !== document) {
      if (target.getAttribute && target.getAttribute('id') === 'whatsapp-submit') break;
      target = target.parentNode;
    }
    if (!target || target === document) return;
    if (window.__whatsappReactReady === true) return;
    if (event.preventDefault) event.preventDefault();
    if (!bottleTotal()) return;
    postOrder();
    showConfirmation();
  }
  document.addEventListener('click', onClick, false);
  document.addEventListener('click', onSubmit, false);
})();
`;

export default function WhatsAppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/*
       * Comptador en línia + fitxer extern de reserva. Només es carrega a
       * /whatsapp; la web general no rep cap d'aquests scripts.
       */}
      <script dangerouslySetInnerHTML={{ __html: INLINE_WHATSAPP_COUNTER }} />
      <script src="/whatsapp-fallback.js" defer />
      {children}
    </>
  );
}
