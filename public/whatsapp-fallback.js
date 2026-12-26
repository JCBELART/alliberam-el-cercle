/*
 * COMPTADOR DE RESERVA — CANAL WHATSAPP
 *
 * Aquest fitxer és JavaScript clàssic (ES5) i NO depèn de React. En alguns
 * Android antics el bundle modern no arriba a hidratar i els botons +/−
 * deixen de comptar: la pàgina es queda a "AMPOLLES: 0". Aquest script
 * manté el recompte i el preu directament al DOM i, si React no hidrata,
 * registra la comanda per correu amb POST a /api/whatsapp-order. Cap WhatsApp.
 */
(function () {
  'use strict';

  // El comptador en línia del layout ja fa tota la feina. Si s'ha executat,
  // aquest fitxer no ha de tornar a comptar ni a pintar: duplicaria els tocs.
  if (window.__whatsappCounterReady === true) return;

  var KEY = '__whatsappCounts';
  var IDS = ['barcelona', 'girona', 'girona_ciutat', 'lleida', 'tarragona', 'manresa', 'vic', 'segadors', 'bruc'];
  var PRICE = 7.5;
  var SHIPPING = 5.5;

  var counts = {};
  var i;
  for (i = 0; i < IDS.length; i++) counts[IDS[i]] = 0;
  window[KEY] = counts;

  function money(n) {
    return (Math.round(n * 100) / 100).toFixed(2).replace('.', ',');
  }

  function val(id) {
    var el = document.getElementById(id);
    return el ? String(el.value || '').replace(/^\s+|\s+$/g, '') : '';
  }

  function isChecked(id) {
    var el = document.getElementById(id);
    return !!(el && el.checked);
  }

  function bottleTotal() {
    var total = 0;
    for (var k in counts) {
      if (counts.hasOwnProperty(k)) total += counts[k] || 0;
    }
    return total;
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
    for (var b = 0; b < nodes.length; b++) {
      nodes[b].textContent = 'AMPOLLES: ' + total;
    }

    nodes = document.querySelectorAll('[data-whatsapp-total]');
    for (var c = 0; c < nodes.length; c++) {
      nodes[c].textContent = 'TOTAL A PAGAR EN MÀ: ' + money(price) + ' \u20ac';
    }

    var unlocked = total >= 6;
    var field = document.getElementById('whatsapp-personalization-field');
    var hint = document.getElementById('whatsapp-personalization-hint');
    if (field) field.hidden = !unlocked;
    if (hint) hint.hidden = unlocked;

    // Dades en window, no atributs nous del DOM: React no ha de veure cap
    // diferència entre el HTML del servidor i el primer render del client.
    window.__whatsappTotals = { total: total, price: money(price) };
    var submit = document.getElementById('whatsapp-submit');
    // Amb 0 ampolles el servidor ja envia el botó deshabilitat: no el toquem
    // per no crear una diferència d'hidratació. Quan hi ha ampolles, el botó
    // s'ha d'habilitar encara que React no arribi a executar-se.
    if (submit && total > 0) submit.disabled = false;
  }

  function refresh() {
    window.__whatsappTotals = {
      total: bottleTotal(),
      price: money(bottleTotal() > 0 ? bottleTotal() * PRICE + SHIPPING : 0)
    };
    dispatch();
    // El clic és posterior a la hidratació, així que pintar aquí no provoca
    // cap diferència entre el HTML del servidor i el primer render de React.
    paint();
  }

  function onDocumentClick(event) {
    var target = event.target;
    while (target && target !== document) {
      if (target.getAttribute) {
        var spec = target.getAttribute('data-qty-change');
        if (spec) {
          var parts = spec.split(':');
          var id = parts[0];
          var delta = parseInt(parts[1], 10) || 0;
          counts[id] = Math.max(0, (counts[id] || 0) + delta);
          refresh();
          if (event.preventDefault) event.preventDefault();
          return;
        }
      }
      target = target.parentNode;
    }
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
    var j;
    for (j = 0; j < IDS.length; j++) {
      quantities[IDS[j]] = counts[IDS[j]] || 0;
      wineTypes[IDS[j]] = wineFor(IDS[j]);
    }
    var wantsInvoice = isChecked('whatsapp-invoice-checkbox');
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
    } catch (e) { /* el servidor reintentar\u00e0 el correu */ }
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

  function onDocumentSubmitClick(event) {
    var target = event.target;
    while (target && target !== document) {
      if (target.getAttribute && target.getAttribute('id') === 'whatsapp-submit') break;
      target = target.parentNode;
    }
    if (!target || target === document) return;
    // Si React ha hidratat, és ell qui gestiona l'enviament i el registre.
    if (window.__whatsappReactReady === true) return;
    if (event.preventDefault) event.preventDefault();
    if (!bottleTotal()) return;
    postOrder();
    showConfirmation();
  }

  if (document.addEventListener) {
    document.addEventListener('click', onDocumentClick, false);
    document.addEventListener('click', onDocumentSubmitClick, false);
  }

  function boot() {
    // Només avisa React del comptador; no modifica cap node fins que
    // sapiguem que React no hidratarà.
    window.__whatsappTotals = { total: 0, price: '0,00' };
    dispatch();
    window.setTimeout(function () {
      if (window.__whatsappReactReady !== true) paint();
    }, 3000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, false);
  } else {
    boot();
  }
})();
