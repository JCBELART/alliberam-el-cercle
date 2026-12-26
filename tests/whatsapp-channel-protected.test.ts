import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * El canal /whatsapp es la vía de compra de los clientes habituales (pago en
 * mano), en paralelo al checkout con tarjeta: reserva stock, avisa al vendedor
 * por correo y envía al cliente su comanda con el certificado. NUNCA abre
 * WhatsApp.
 *
 * NO SE DEBE BORRAR NUNCA. Este test hace que cualquier borrado accidental
 * (de la página, de su layout, de la API o de su entrada del sitemap) falle
 * de inmediato en `npm test`.
 */

const at = (relative: string) =>
  fileURLToPath(new URL(relative, import.meta.url));

const read = (relative: string) => readFileSync(at(relative), 'utf8');

describe('canal de venta por WhatsApp (protegido)', () => {
  it('mantiene la página /whatsapp y envía solo por correo', () => {
    expect(existsSync(at('../app/whatsapp/page.tsx'))).toBe(true);

    const page = read('../app/whatsapp/page.tsx');
    expect(page).toContain("'use client'");
    expect(page).toContain('handleSendOrder');
    expect(page).toContain('ENVIAR COMANDA PER CORREU');
    expect(page).toContain("fetch('/api/whatsapp-order'");
    expect(page).not.toContain('wa.me');
    expect(page).not.toContain('window.open');
    expect(page).not.toContain('SELLER_WHATSAPP');
  });

  it('mantiene los metadatos de /whatsapp', () => {
    expect(existsSync(at('../app/whatsapp/layout.tsx'))).toBe(true);
  });

  it('mantiene la API que registra el pedido y envía los dos correos', () => {
    expect(existsSync(at('../app/api/whatsapp-order/route.ts'))).toBe(true);

    const api = read('../app/api/whatsapp-order/route.ts');
    expect(api).toContain("status: 'pending_whatsapp'");
    expect(api).toContain("sendAdminOrderEmailSafely(order, 'pending')");
    expect(api).toContain('sendOrderEmailSafely(order)');
  });

  it('envía aviso al vendedor y al cliente SOLO pedido + certificado', () => {
    const api = read('../app/api/whatsapp-order/route.ts');
    const email = read('../lib/email.ts');

    // Un correo para el vendedor con banner gigante y otro para el cliente.
    expect(api).toContain('const result = await sendOrderEmailSafely(order);');
    expect(api).toContain("sendAdminOrderEmailSafely(order, 'pending')");
    expect(api).not.toContain('sendInvoiceEmailSafely');
    expect(email).toContain('COMANDA WHATSAPP');
    expect(email).toContain('COMANDA WEB');

    // El certificado es el ÚNICO documento que recibe el cliente /whatsapp.
    expect(email).toContain("filename: `Certificat_El_Cercle_${order.id}.pdf`");
    expect(email).toContain("order.paymentMethod !== 'whatsapp'");
    expect(email).toContain('if (invoice && !isWhatsapp) {');
    expect(email).toContain('filename: `Factura_El_Cercle_${order.id}.pdf`');
    expect(email).not.toContain('DESCARGA EL CERTIFICAT PDF');

    // HTML rico + texto plano + Reply-To real: evita que lo clasifiquen como
    // basura. El correu WhatsApp no diu "Total pagat" perquè es paga en mà.
    expect(email).toContain('replyTo: contactEmail()');
    expect(email).toContain('const plainText = ');
    expect(email).toContain('const paymentLabel = isWhatsapp ?');

    const page = read('../app/whatsapp/page.tsx');
    expect(page).toContain('A partir de la compra de 6 ampolles o més');
  });

  it('/compra y /comprar ya no son páginas: solo web general y WhatsApp', () => {
    expect(existsSync(at('../app/compra'))).toBe(false);
    expect(existsSync(at('../app/comprar'))).toBe(false);

    const config = read('../next.config.mjs');
    expect(config).toContain("source: '/compra', destination: '/'");
    expect(config).toContain("source: '/comprar', destination: '/whatsapp'");
  });

  it('mantiene /whatsapp fuera de Google (noindex), fuera del sitemap', () => {
    const layout = read('../app/whatsapp/layout.tsx');
    expect(layout).toContain('index: false');
    expect(read('../app/sitemap.ts')).not.toContain("path: '/whatsapp'");
  });

  it('si falla la interfaz, el error se queda en /whatsapp y nunca lleva a la web general', () => {
    const boundary = read('../app/whatsapp/error.tsx');
    expect(boundary).toContain("'use client'");
    expect(boundary).toContain('TORNAR A LA COMANDA');
    expect(boundary).toContain('href="/whatsapp"');
    expect(boundary).not.toContain('href="/"');
    expect(boundary).not.toContain('INICI');
  });

  it('lanza la misma explosión de confeti que la web general al llegar a 6 botellas', () => {
    const page = read('../app/whatsapp/page.tsx');
    const general = read('../app/page.tsx');

    expect(page).toContain('const isPersonalizedUnlocked = totalBottles >= 6;');
    expect(page).toContain('const wasUnlocked = useRef<boolean>(false);');
    // El confeti es sirve desde el propio dominio: en Android un CDN bloqueado
    // dejaba el botón sin respuesta al llegar a 6.
    expect(page).toContain("script.src = '/confetti.browser.min.js'");
    expect(page).not.toContain('cdn.jsdelivr.net');
    // En Android any error del confeti dentro del useEffect llegaba al error
    // boundary al llegar a 6. Todo se ejecuta fuera del effect y en try/catch.
    expect(page).toContain('window.setTimeout(() => {');
    expect(page).toContain('EL CONFETI MAI POT FER FALLAR LA COMANDA.');
    // Misma secuencia: 180 + 120 + 120 partículas.
    for (const n of [180, 120]) {
      expect(page).toContain(`particleCount: ${n}`);
      expect(general).toContain(`particleCount: ${n}`);
    }
    expect(page.match(/particleCount: 120/g)).toHaveLength(2);
    expect(general.match(/particleCount: 120/g)).toHaveLength(2);
  });

  it('muestra el campo de contraetiqueta a partir de 6 botellas y lo envía al pedido', () => {
    const page = read('../app/whatsapp/page.tsx');

    // El campo dedicat només existeix al canal WhatsApp.
    expect(page).toContain('data-testid="whatsapp-personalization-field"');
    expect(page).toContain('data-testid="whatsapp-custom-name"');
    expect(page).toContain('placeholder="EX. FAMÍLIA BELTRÁN - ANIVERSARI 2026"');
    expect(page).toContain('NOM PER A LA CONTRAETIQUETA:');
    expect(page).toContain(
      "Posa el nom i cognoms exactes que vols que s&apos;imprimeixin a la contraetiqueta del vi."
    );
    // El camp està dins de DADES DEL CLIENT, just després del nom i abans
    // del correu: en mòbil apareix sota del nom, un camp rere l'altre.
    const dades = page.indexOf('DADES DEL CLIENT');
    const contra = page.indexOf('data-testid="whatsapp-personalization-field"');
    const correu = page.indexOf('EL TEU CORREU ELECTRÒNIC');
    expect(dades).toBeGreaterThan(-1);
    expect(contra).toBeGreaterThan(dades);
    expect(contra).toBeLessThan(correu);
    expect(page).toContain('gridTemplateColumns: \'repeat(auto-fit, minmax(220px, 1fr))\'');
    // Caixa de dues línies perquè es vegi el nom sencer al mòbil.
    expect(page).toContain('<textarea');
    expect(page).toContain('rows={2}');
    expect(page).toContain('minHeight: \'64px\'');
    expect(page).toContain('const [customName, setCustomName] = useState<string>(\'\');');
    expect(page).toContain('setCustomName(\'\');');
    expect(page).toContain('CONTRAETIQUETA PERSONALITZADA GRATUÏTA (MÍNIM 6 AMPOLLES DESBLOQUEJAT)');
    expect(page).toContain('Si afegeixes {6 - totalBottles} ampolla(es) més');

    // El valor de la contraetiqueta viatja a l'API i al correu del venedor.
    expect(page).toContain('const personalizedNameForOrder = isPersonalizedUnlocked');
    expect(page).toContain('? customName.trim() || clientName.trim()');
    expect(page).toContain('personalizedName: personalizedNameForOrder,');
    expect(page).not.toContain('*NOM EXACTE PER IMPRIMIR A LA CONTRAETIQUETA:*');
  });

  it('el contador y el precio funcionan en Android aunque React no hidrate', () => {
    const page = read('../app/whatsapp/page.tsx');
    const layout = read('../app/whatsapp/layout.tsx');
    const fallback = read('../public/whatsapp-fallback.js');

    // El contador va DENTRO del HTML: no depende de que se descargue un chunk
    // ni de que React arranque. El fichero externo es solo la reserva.
    expect(layout).toContain('INLINE_WHATSAPP_COUNTER');
    expect(layout).toContain('dangerouslySetInnerHTML');
    expect(layout).toContain("window.__whatsappCounterReady = true;");
    expect(layout).toContain("getAttribute('data-qty-change')");
    expect(layout).toContain("querySelectorAll('[data-whatsapp-total]')");
    expect(layout).toContain('<script src="/whatsapp-fallback.js" defer />');

    // La reserva no cuenta dos veces si el script en línea ya está activo.
    expect(fallback).toContain('if (window.__whatsappCounterReady === true) return;');
    expect(fallback).toContain("var KEY = '__whatsappCounts'");
    expect(fallback).not.toContain('=>');
    expect(fallback).not.toContain('const ');
    expect(fallback).not.toContain('let ');
    expect(fallback).toContain("getAttribute('data-qty-change')");
    expect(fallback).toContain("querySelectorAll('[data-whatsapp-total]')");
    expect(fallback).toContain("new CustomEvent('whatsapp:quantities'");

    // sense React, el botó d'enviar fa POST i mostra només el gràcies.
    expect(layout).toContain("xhr.open('POST', '/api/whatsapp-order', true)");
    expect(fallback).toContain("xhr.open('POST', '/api/whatsapp-order', true)");
    expect(layout).toContain('postOrder();');
    expect(fallback).toContain('postOrder();');
    expect(layout).not.toContain('wa.me');
    expect(fallback).not.toContain('wa.me');

    // React no vuelve a contar: solo sincroniza el estado que ya calculó el DOM.
    expect(page).toContain('data-qty-change={`${item.id}:1`}');
    expect(page).toContain('data-qty-display={item.id}');
    expect(page).toContain(
      '<span data-whatsapp-bottles suppressHydrationWarning>AMPOLLES: {totalBottles}</span>'
    );
    expect(page).toContain("document.addEventListener('whatsapp:quantities', onCounts)");
    expect(page).toContain('window.__whatsappReactReady = true;');
  });

  it('NUNCA abre WhatsApp ni al vendedor ni al cliente', () => {
    const page = read('../app/whatsapp/page.tsx');
    const layout = read('../app/whatsapp/layout.tsx');
    const boundary = read('../app/whatsapp/error.tsx');
    const fallback = read('../public/whatsapp-fallback.js');

    for (const source of [page, layout, boundary, fallback]) {
      expect(source).not.toContain('wa.me');
      expect(source).not.toContain('window.open');
      expect(source).not.toContain('data-wa-seller-link');
      expect(source).not.toContain('data-wa-client-link');
      expect(source).not.toContain('OBRE ELS DOS WHATSAPP');
      expect(source).not.toContain('ENVIAR AL VENEDOR');
      expect(source).not.toContain('ENVIAR RESUM AL CLIENT');
      expect(source).not.toContain('buildMessages');
      expect(source).not.toContain('whatsapp_last_links');
    }
    // El único destino del botón es la API, que avisa por correo.
    expect(page).toContain("void fetch('/api/whatsapp-order'");
    expect(layout).toContain('showConfirmation();');
    expect(fallback).toContain('showConfirmation();');
  });

  it('dibuja fuera de React un gràcies con solo TORNAR A COMPRAR y SORTIR', () => {
    const page = read('../app/whatsapp/page.tsx');

    expect(page).toContain('function showWhatsappConfirmation(');
    expect(page).toContain('z-index:2147483647');
    expect(page).toContain('document.body.appendChild(overlay)');
    expect(page).toContain('data-wa-restart');
    expect(page).toContain('data-wa-exit');
    expect(page).toContain('showWhatsappConfirmation()');

    // Se pinta ANTES de cambiar el estado de React: aunque el render posterior
    // reviente, el overlay sigue en el <body> con el gràcies y sus dos botones.
    const call = page.indexOf('showWhatsappConfirmation();');
    const render = page.indexOf('setOrderCompleted(true);');
    expect(call).toBeGreaterThan(-1);
    expect(render).toBeGreaterThan(call);

    // Ni estado del correo, ni referencia, ni enlaces de WhatsApp en la pantalla final.
    expect(page).not.toContain('whatsapp-confirmation-status');
    expect(page).not.toContain('Certificat enviat a');
    expect(page).not.toContain('Referència:');
    expect(page).not.toContain('OBRE ELS DOS WHATSAPP');
  });

  it('mantiene el resumen de botellas y precio visible (barra fija y bajo los vinos)', () => {
    const page = read('../app/whatsapp/page.tsx');

    expect(page).toContain('data-testid="whatsapp-bottom-bar"');
    expect(page).toContain('data-testid="whatsapp-live-total"');
    // Dos resums amb la mateixa informació: barra fixa i resum en línia.
    expect(page.match(/>AMPOLLES: \{totalBottles\}</g)).toHaveLength(2);
    expect(page.match(/TOTAL A PAGAR EN MÀ: \{totalText\}/g)).toHaveLength(2);
    expect(page).toContain('const grandTotal = subtotal > 0 ? subtotal + shippingCost : 0;');
    expect(page).toContain("const totalText = grandTotal.toFixed(2).replace('.', ',') + ' €';");
    // La barra no queda tapada per la barra del navegador a iOS.
    expect(page).toContain('calc(16px + env(safe-area-inset-bottom, 0px))');
  });

  it('los botones responden al primer toque en iPhone (sin backdrop-filter)', () => {
    const page = read('../app/whatsapp/page.tsx');
    const css = read('../app/globals.css');

    // WebKit de iOS (Safari y Chrome para iPhone) promueve los elementos con
    // backdrop-filter a una capa de composición que se traga los toques y
    // tapa los badges fijos. En /whatsapp están prohibidos.
    expect(page).not.toContain('backdropFilter');
    expect(page).toContain('touchAction: \'manipulation\'');
    expect(page).toContain('WebkitTransform: \'translateZ(0)\'');
    expect(page).toContain('id="whatsapp-page"');
    // Ningún botón debe comportarse como submit en Android: todos son
    // explícitamente type="button" (no hay <form>, pero algunos WebView
    // antiguos siguen tratando los botones sin tipo como envío).
    expect(page.match(/<button\b/g)).toHaveLength(page.match(/type="button"/g)?.length ?? 0);

    // El canvas del confeti nunca debe capturar toques, y los inputs de menos
    // de 16 px provocan el auto-zoom de iOS que desalinea el hit-testing.
    expect(page).toContain('const safeConfetti = (options?: any) => {');
    expect(page).toContain('script.onerror = () => { /* sense confeti, la comanda segueix */ };');
    expect(css).toContain('#whatsapp-page canvas {');
    expect(css).toContain('pointer-events: none !important;');
    expect(css).toContain('#whatsapp-page input:not([data-testid="whatsapp-custom-name"])');
    expect(css).toContain('#whatsapp-page textarea');
  });

  it('muestra el mismo texto de certificado y personalización que Preguntes', () => {
    const page = read('../app/whatsapp/page.tsx');
    const copy = read('../lib/product-copy.ts');
    const faq = read('../app/preguntes/page.tsx');

    expect(page).toContain('CERTIFICAT_I_PERSONALITZACIO');
    expect(page).toContain("d'enviament):");
    expect(copy).toContain('A partir de la compra de 6 ampolles o més, el client rebrà per mail el CERTIFICAT OFICIAL DE PROPIETAT en PDF');
    expect(copy).toContain('experiència de REALITAT AUGMENTADA');
    // El texto es el mismo que ya aparece en la web general; no se ha tocado.
    expect(faq).toContain(
      "A partir de la compra de 6 ampolles o més, el client rebrà per mail el CERTIFICAT OFICIAL DE PROPIETAT en PDF (amb el codi QR de l’experiència de REALITAT AUGMENTADA) i a més, personalitzem la contraetiqueta amb el nom que indiquis."
    );
  });

  it('Packlink SOLO en la web general: WhatsApp es 5,50 € fijos y entrega propia', () => {
    const page = read('../app/whatsapp/page.tsx');
    expect(page).toContain('const shippingCost = 5.50;');
    expect(page.toLowerCase()).not.toContain('packlink');
    expect(page).not.toContain('/api/shipping/rates');

    const api = read('../app/api/whatsapp-order/route.ts');
    expect(api.toLowerCase()).not.toContain('packlink');
    expect(api).not.toContain('createShipmentSafelyForOrder');

    // Doble barrera en el código que crea borradores.
    expect(read('../lib/packlink-shipments.ts')).toContain(
      "current.paymentMethod === 'whatsapp'"
    );
    expect(read('../lib/admin-orders.ts')).toContain(
      "current.paymentMethod !== 'whatsapp'"
    );
  });
});
