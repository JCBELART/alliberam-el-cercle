'use client';

/*
 * ATENCIÓN: CANAL DE VENTA PROTEGIDO. NO BORRAR ESTA PÁGINA.
 *
 * /whatsapp es la segunda forma de comprar, en paralelo al checkout con
 * tarjeta: la usan los clientes de siempre que pagan en mano. Reserva stock,
 * registra el pedido (pending_whatsapp), avisa al vendedor por correo y envía
 * al cliente su comanda con el certificado adjunto. NUNCA abre WhatsApp.
 *
 * El test tests/whatsapp-channel-protected.test.ts falla si alguien borra
 * esta página, su layout, la API o su entrada del sitemap.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  hasNameAndSurname,
  hasStreetNumber,
  isValidSpanishPhone,
  isValidSpanishTaxId,
  suggestEmail,
} from '../../lib/validators';
import { CERTIFICAT_I_PERSONALITZACIO } from '../../lib/product-copy';

declare global {
  interface Window {
    confetti?: (options?: any) => void;
    // Comptador de reserva: el manté /whatsapp-fallback.js (ES5) encara que
    // React no arribi a hidratar en un Android antic.
    __whatsappCounts?: { [key: string]: number };
    __whatsappReactReady?: boolean;
  }
}

interface LabelOption {
  id: string;
  name: string;
  location: string;
  image: string;
}

const LABELS: LabelOption[] = [
  { id: 'barcelona', name: 'Montserrat', location: 'Barcelona', image: '/BARCELONA.jpg' },
  { id: 'girona', name: 'Costa Brava', location: 'Girona', image: '/GIRONA.jpg' },
  { id: 'girona_ciutat', name: 'Girona', location: 'Gironès', image: '/GIRONA_CIUTAT.jpg' },
  { id: 'lleida', name: 'Seu Vella', location: 'Lleida', image: '/LLEIDA.jpg' },
  { id: 'tarragona', name: 'Catedral de Tarragona', location: 'Tarragona', image: '/TARRAGONA.jpg' },
  { id: 'manresa', name: 'Manresa', location: 'Bages', image: '/MANRESA.jpg' },
  { id: 'vic', name: 'Vic', location: 'Osona', image: '/VIC.jpg' },
  { id: 'segadors', name: 'Els Segadors', location: 'Camp Català', image: '/SEGADORS.jpg' },
  { id: 'bruc', name: 'Timbaler del Bruc', location: 'El Bruc', image: '/TAMBOLIRE_BRUC.jpg' }
];

/**
 * Confirmació dibuixada amb DOM directe, FORA de React.
 *
 * En iPhone, qualsevol excepció dins del render de React portava a la pantalla
 * negra amb només el botó A+. En posar la confirmació directament al <body>,
 * el client veu sempre el gràcies amb els seus dos botons, tant si React
 * hidrata com si no. L'enviament és només per correu: cap WhatsApp.
 */
function showWhatsappConfirmation(): void {
  const previous = document.getElementById('whatsapp-confirmation-overlay');
  if (previous && previous.parentNode) previous.parentNode.removeChild(previous);

  const overlay = document.createElement('div');
  overlay.id = 'whatsapp-confirmation-overlay';
  overlay.setAttribute(
    'style',
    [
      'position:fixed',
      'top:0',
      'left:0',
      'right:0',
      'bottom:0',
      'z-index:2147483647',
      'overflow:auto',
      'background:#000000',
      'color:#ffffff',
      'padding:28px 16px',
      'box-sizing:border-box',
      'display:flex',
      'align-items:center',
      'justify-content:center',
      'font-family:system-ui,-apple-system,sans-serif',
      'text-align:center',
    ].join(';')
  );
  overlay.innerHTML = `
    <div style="width:100%;max-width:600px;background:rgba(20,20,20,0.98);border:2px solid #d4af37;border-radius:24px;padding:28px 18px;box-sizing:border-box;display:flex;flex-direction:column;gap:16px;align-items:center;">
      <span style="font-size:48px;line-height:1;">👏</span>
      <h2 style="font-size:22px;font-family:serif;letter-spacing:2px;color:#d4af37;margin:0;">
        MOLTES GRÀCIES PER LA TEVA COMPRA I MOLTES GRÀCIES PER CONFIAR AMB NOSALTRES.
      </h2>
      <p style="font-size:15px;color:#cccccc;line-height:1.6;margin:0;">
        Hem registrat la comanda. A partir de la compra de 6 ampolles o més, el client rebrà per mail el CERTIFICAT OFICIAL DE PROPIETAT en PDF (amb el codi QR de l’experiència de REALITAT AUGMENTADA) i a més, personalitzem la contraetiqueta amb el nom que indiquis. En breu et trucarem per portar-te-la a casa. <strong style="color:#ffffff;">SALUT!</strong>
      </p>
      <div style="display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin-top:12px;">
        <button type="button" data-wa-restart style="padding:14px 28px;border-radius:100px;border:none;background:#d4af37;color:#000000;font-weight:bold;text-transform:uppercase;letter-spacing:1px;cursor:pointer;">
          TORNAR A COMPRAR
        </button>
        <button type="button" data-wa-exit style="padding:14px 28px;border-radius:100px;border:2px solid rgba(255,255,255,0.6);background:transparent;color:#ffffff;font-weight:bold;text-transform:uppercase;letter-spacing:1px;cursor:pointer;">
          SORTIR
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  const restart = overlay.querySelector('[data-wa-restart]');
  if (restart) restart.addEventListener('click', () => { window.location.reload(); });
  const exit = overlay.querySelector('[data-wa-exit]');
  if (exit) exit.addEventListener('click', () => { window.location.href = 'https://www.google.com'; });
}

export default function WhatsAppOrder() {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [clientPhone, setClientPhone] = useState<string>('');
  const [clientEmail, setClientEmail] = useState<string>('');
  const [clientName, setClientName] = useState<string>('');
  // Nom exacte que s'ha d'imprimir a la contraetiqueta (només des de 6 ampolles).
  const [customName, setCustomName] = useState<string>('');
  const [clientAddress, setClientAddress] = useState<string>('');
  const [clientCity, setClientCity] = useState<string>('');
  const [clientPostalCode, setClientPostalCode] = useState<string>('');
  const [wantsInvoice, setWantsInvoice] = useState<boolean>(false);
  const [companyName, setCompanyName] = useState<string>('');
  const [companyTaxId, setCompanyTaxId] = useState<string>('');
  const [companyAddress, setCompanyAddress] = useState<string>('');
  const [companyCity, setCompanyCity] = useState<string>('');
  const [companyPostalCode, setCompanyPostalCode] = useState<string>('');
  const [orderCompleted, setOrderCompleted] = useState<boolean>(false);
  // Error de validació mostrat dins la pàgina (no amb alert del navegador):
  // es llegeix millor, no bloqueja i els lectors de pantalla l'anuncien.
  const [formError, setFormError] = useState<string>('');

  const [quantities, setQuantities] = useState<{ [key: string]: number }>({
    barcelona: 0,
    girona: 0,
    girona_ciutat: 0,
    lleida: 0,
    tarragona: 0,
    manresa: 0,
    vic: 0,
    segadors: 0,
    bruc: 0
  });

  const [wineTypes, setWineTypes] = useState<{ [key: string]: 'BLANC' | 'NEGRE' }>({
    barcelona: 'BLANC',
    girona: 'BLANC',
    girona_ciutat: 'BLANC',
    lleida: 'BLANC',
    tarragona: 'BLANC',
    manresa: 'BLANC',
    vic: 'BLANC',
    segadors: 'BLANC',
    bruc: 'BLANC'
  });

  // Font de veritat: l'estat de React sincronitzat amb el comptador ES5 del
  // DOM. Si React no hidrata, el comptador del DOM continua sent vàlid.
  const countsForTotals =
    typeof window !== 'undefined' && window.__whatsappCounts
      ? { ...quantities, ...window.__whatsappCounts }
      : quantities;
  const totalBottles = Object.values(countsForTotals).reduce((a, b) => a + b, 0);
  const bottlePrice = 7.50;
  const shippingCost = 5.50;
  const subtotal = totalBottles * bottlePrice;
  const grandTotal = subtotal > 0 ? subtotal + shippingCost : 0;
  const isPersonalizedUnlocked = totalBottles >= 6;
  // Si el client no escriu res a la contraetiqueta, fem servir el seu nom.
  const personalizedNameForOrder = isPersonalizedUnlocked
    ? customName.trim() || clientName.trim()
    : undefined;

  // Mateixa explosió de confeti que a la web general: es dispara una sola
  // vegada en arribar a 6 ampolles i es torna a armar si baixa de 6.
  const wasUnlocked = useRef<boolean>(false);

  useEffect(() => {
    if (isPersonalizedUnlocked && !wasUnlocked.current) {
      wasUnlocked.current = true;

      // EL CONFETI MAI POT FER FALLAR LA COMANDA.
      //
      // En Android arribar a 6 ampolles feia aparèixer la pantalla d'error:
      // React captura qualsevol excepció dins d'un useEffect i la transforma
      // en un error boundary. Per això TOT el codi del confeti es va executar
      // FORA del effect, dins d'un setTimeout amb try/catch. Si Android
      // bloqueja la injecció del script, no té canvas, o llença qualsevol
      // error, el client segueix veient el camp de contraetiqueta i pot
      // continuar comprant.
      window.setTimeout(() => {
        try {
          const safeConfetti = (options?: any) => {
            try {
              window.confetti?.(options);
            } catch {
              // Silenciós: és només decoratiu.
            }
          };

          const triggerMassiveConfetti = () => {
            safeConfetti({
              particleCount: 180,
              spread: 120,
              origin: { x: 0.5, y: 0.8 },
              colors: ['#d4af37', '#ffffff', '#ffd700', '#22c55e', '#e57373']
            });
            window.setTimeout(() => {
              safeConfetti({ particleCount: 120, spread: 160, origin: { x: 0.2, y: 0.9 } });
            }, 250);
            window.setTimeout(() => {
              safeConfetti({ particleCount: 120, spread: 160, origin: { x: 0.8, y: 0.9 } });
            }, 500);
          };

          if (window.confetti) {
            triggerMassiveConfetti();
            return;
          }

          const script = document.createElement('script');
          script.src = '/confetti.browser.min.js';
          script.async = true;
          script.onload = () => {
            try { triggerMassiveConfetti(); } catch { /* sense confeti */ }
          };
          script.onerror = () => { /* sense confeti, la comanda segueix */ };
          document.body.appendChild(script);
        } catch {
          // Sense confeti peró amb la comanda intacta.
        }
      }, 0);
    } else if (!isPersonalizedUnlocked) {
      wasUnlocked.current = false;
    }
  }, [isPersonalizedUnlocked]);

  /*
   * EL RECOMPTE NO DEPÈN DE LA HIDRATACIÓ DE REACT.
   *
   * En alguns Android el bundle modern no arriba a executar-se i els botons
   * +/− es quedaven sense respondre ("AMPOLLES: 0"). /whatsapp-fallback.js
   * compta directament al DOM amb JavaScript clàssic; aquí només sincronitzem
   * aquest estat amb React perquè el camp de contraetiqueta i els missatges
   * continuïn funcionant igual que fins ara.
   */
  useEffect(() => {
    const syncFromDom = () => {
      const live = window.__whatsappCounts;
      if (live && Object.keys(live).some((id) => (live[id] || 0) > 0)) {
        setQuantities((prev) => ({ ...prev, ...live }));
      }
    };

    syncFromDom();
    const onCounts = (event: Event) => {
      const detail = (event as CustomEvent<{ counts?: { [key: string]: number } }>).detail;
      if (detail?.counts) {
        setQuantities((prev) => ({ ...prev, ...detail.counts }));
      }
    };
    document.addEventListener('whatsapp:quantities', onCounts);
    // Senyal dins de window (no un atribut del DOM): així no provoca cap
    // diferència d'hidratació amb el HTML servit pel servidor.
    window.__whatsappReactReady = true;

    return () => {
      document.removeEventListener('whatsapp:quantities', onCounts);
      delete window.__whatsappReactReady;
    };
  }, []);

  const handleWineTypeChange = (id: string, type: 'BLANC' | 'NEGRE') => {
    setWineTypes(prev => ({
      ...prev,
      [id]: type
    }));
  };

  const totalText = grandTotal.toFixed(2).replace('.', ',') + ' €';

  const resetForm = () => {
    setOrderCompleted(false);
    setQuantities({ barcelona: 0, girona: 0, girona_ciutat: 0, lleida: 0, tarragona: 0, manresa: 0, vic: 0, segadors: 0, bruc: 0 });
    setClientPhone('');
    setClientEmail('');
    setClientName('');
    setCustomName('');
    setClientAddress('');
    setClientCity('');
    setClientPostalCode('');
    setWantsInvoice(false);
    setCompanyName('');
    setCompanyTaxId('');
    setCompanyAddress('');
    setCompanyCity('');
    setCompanyPostalCode('');
  };

  const handleSendOrder = () => {
    setFormError('');

    if (totalBottles === 0) {
      setFormError('Per favor, selecciona almenys 1 ampolla.');
      return;
    }

    if (!hasNameAndSurname(clientName.trim())) {
      setFormError('Introdueix el nom i els cognoms.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clientEmail.trim())) {
      setFormError('Per favor, introdueix un correu electrònic vàlid. Hi enviarem la factura.');
      return;
    }

    const emailSuggestion = suggestEmail(clientEmail);
    if (
      emailSuggestion &&
      window.confirm(`El correu sembla tenir una errata. Volies dir ${emailSuggestion}?`)
    ) {
      setClientEmail(emailSuggestion);
      return;
    }

    if (!isValidSpanishPhone(clientPhone)) {
      setFormError('Per favor, introdueix un número de telèfon vàlid de 9 xifres.');
      return;
    }

    if (!hasStreetNumber(clientAddress.trim())) {
      setFormError("Introdueix l'adreça amb el carrer i el número.");
      return;
    }

    if (!clientCity.trim()) {
      setFormError('Per favor, introdueix la població.');
      return;
    }

    if (!/^\d{4,5}$/.test(clientPostalCode.trim())) {
      setFormError('Per favor, introdueix un codi postal vàlid.');
      return;
    }

    if (wantsInvoice) {
      if (!companyName.trim()) {
        setFormError("Per favor, introdueix la raó social de l'empresa.");
        return;
      }
      if (!companyTaxId.trim()) {
        setFormError("Per favor, introdueix el NIF/CIF de l'empresa.");
        return;
      }
      if (!isValidSpanishTaxId(companyTaxId)) {
        setFormError('El NIF/CIF no és vàlid. Revisa que la lletra de control sigui correcta.');
        return;
      }
    }

    // La confirmació es dibuixa amb DOM directe ABANS de qualsevol render de
    // React. Així, si la hidratació trenca en iPhone, el client veu només el
    // gràcies amb TORNAR A COMPRAR / SORTIR, mai una pantalla negra.
    try {
      showWhatsappConfirmation();
    } catch {
      // Si falla, React mostra la mateixa confirmació minimal.
    }

    // Registrem la comanda i enviem el certificat adjunt al correu.
    setOrderCompleted(true);

    const payload = {
      quantities: countsForTotals,
      wineTypes,
      customer: {
        name: clientName.trim(),
        email: clientEmail.trim(),
        phone: clientPhone.trim(),
        address: clientAddress.trim(),
        city: clientCity.trim(),
        postalCode: clientPostalCode.trim(),
        country: 'ES'
      },
      needsInvoice: wantsInvoice,
      invoice: wantsInvoice
        ? {
            invoiceName: companyName.trim(),
            taxId: companyTaxId.trim(),
            invoiceAddress: companyAddress.trim(),
            invoiceCity: companyCity.trim(),
            invoicePostalCode: companyPostalCode.trim()
          }
        : undefined,
      personalizedName: personalizedNameForOrder,
      acceptsTerms: true,
      marketingConsent: false
    };

    void fetch('/api/whatsapp-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data?.success) {
          // El client ja té la confirmació; un error de registre no ha de
          // canviar ni un pixel de la pantalla de gràcies.
          return;
        }
      })
      .catch(() => {
        // El servidor reintentarà el correu; la pantalla del client es queda
        // intacta per no mostrar mai una pantalla negra després d'enviar.
      });
  };

  const glassButtonStyle: React.CSSProperties = {
    background: 'linear-gradient(180deg, rgba(255, 255, 255, 0.5) 0%, rgba(255, 255, 255, 0.12) 50%, rgba(255, 255, 255, 0.02) 100%)',
    borderTop: '2px solid rgba(255, 255, 255, 0.95)',
    borderLeft: '2px solid rgba(255, 255, 255, 0.7)',
    borderRight: '2px solid rgba(255, 255, 255, 0.7)',
    borderBottom: '2px solid rgba(255, 255, 255, 0.25)',
    borderRadius: '100px',
    boxShadow: '0 12px 24px rgba(0, 0, 0, 0.85), inset 0 2px 3px rgba(255, 255, 255, 0.95)',
    // NO backdrop-filter aquí: en WebKit de iOS (Chrome para iPhone) crea una
    // capa de composición que se traga los toques de los botones +/− y tapa
    // los elementos fijos (DUBTES, A+). La web general no se toca.
    color: '#ffffff',
    fontWeight: '800',
    letterSpacing: '1px',
    cursor: 'pointer',
    textTransform: 'uppercase',
    boxSizing: 'border-box'
  };

  const glassCircleStyle: React.CSSProperties = {
    ...glassButtonStyle,
    width: '44px',
    height: '44px',
    minWidth: '44px',
    minHeight: '44px',
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 0
  };

  const glassCardStyle: React.CSSProperties = {
    background: 'rgba(20, 20, 20, 0.88)',
    borderTop: '2px solid rgba(255, 255, 255, 0.5)',
    borderLeft: '1.5px solid rgba(255, 255, 255, 0.3)',
    borderRight: '1.5px solid rgba(255, 255, 255, 0.3)',
    borderBottom: '1.5px solid rgba(255, 255, 255, 0.1)',
    borderRadius: '36px',
    boxShadow: '0 30px 60px rgba(0, 0, 0, 0.95)'
  };

  const primaryButtonStyle: React.CSSProperties = {
    padding: '12px 28px',
    borderRadius: '100px',
    backgroundColor: '#d4af37',
    color: '#000',
    fontWeight: 'bold',
    border: 'none',
    cursor: 'pointer',
    textTransform: 'uppercase',
    letterSpacing: '1px'
  };

  const secondaryButtonStyle: React.CSSProperties = {
    ...primaryButtonStyle,
    backgroundColor: 'transparent',
    color: '#ffffff',
    border: '2px solid rgba(255, 255, 255, 0.6)'
  };

  if (orderCompleted) {
    return (
      <div style={{
        width: '100%',
        minHeight: '100vh',
        backgroundColor: '#000000',
        color: '#ffffff',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        boxSizing: 'border-box',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        textAlign: 'center'
      }}>
        <div style={{ ...glassCardStyle, padding: '40px 30px', maxWidth: '600px', width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '20px' }}>
          <span style={{ fontSize: '64px' }}>👏</span>
          <h2 style={{ fontSize: '24px', fontFamily: 'serif', letterSpacing: '2px', color: '#d4af37', margin: 0 }}>
            MOLTES GRÀCIES PER LA TEVA COMPRA I MOLTES GRÀCIES PER CONFIAR AMB NOSALTRES.
          </h2>
          <p style={{ fontSize: '16px', color: '#ccc', lineHeight: '1.6', margin: 0 }}>
            Hem registrat la comanda. A partir de la compra de 6 ampolles o més, el client rebrà per mail el CERTIFICAT OFICIAL DE PROPIETAT en PDF (amb el codi QR de l’experiència de REALITAT AUGMENTADA) i a més, personalitzem la contraetiqueta amb el nom que indiquis. En breu et trucarem per portar-te-la a casa. <strong style={{ color: '#fff' }}>SALUT!</strong>
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', justifyContent: 'center', marginTop: '20px' }}>
            <button type="button" onClick={resetForm} style={primaryButtonStyle}>
              TORNAR A COMPRAR
            </button>
            <button type="button" onClick={() => { window.location.href = 'https://www.google.com'; }} style={secondaryButtonStyle}>
              SORTIR
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div id="whatsapp-page" style={{
      width: '100%',
      minHeight: '100vh',
      // Evita que iOS reserve el primer toque para detectar doble-tap/zoom:
      // los botones responden al primer golpe, igual que en Android/escritorio.
      touchAction: 'manipulation',
      backgroundColor: '#000000',
      color: '#ffffff',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'flex-start',
      padding: '20px 20px 260px 20px',
      boxSizing: 'border-box',
      fontFamily: 'system-ui, -apple-system, sans-serif'
    }}>
      <div style={{ width: '100%', maxWidth: '800px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '24px' }}>
        
        {/* HEADER */}
        <header style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <img src="/LOGO_NEGRE.png" alt="El Cercle" style={{ width: '304px', height: 'auto', marginBottom: '12px' }} />
          <p style={{ fontSize: '14px', color: '#d4af37', letterSpacing: '2px', fontWeight: 'bold', margin: '6px 0 0 0' }}>
            COMANDA RÀPIDA (PAGAMENT EN MÀ)
          </p>
        </header>

        {/* SELECTOR DE ETIQUETES */}
        <section style={{ ...glassCardStyle, padding: '30px 20px', width: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <p style={{ textAlign: 'center', fontSize: '15px', color: '#ccc', margin: 0, lineHeight: '1.5' }}>
            Tria el tipus de vi i la quantitat per a cada ampolla (<strong>7,50 €</strong> / AMPOLLA + <strong>5,50 €</strong> d'enviament):
          </p>
          <p style={{ textAlign: 'center', fontSize: '13px', color: '#d4af37', margin: '-12px 0 0 0', lineHeight: '1.5' }}>
            {CERTIFICAT_I_PERSONALITZACIO}
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '24px', width: '100%' }}>
            {LABELS.map(item => (
              <div key={item.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '12px' }}>
                <div onClick={() => setSelectedImage(item.image)} style={{ width: '100%', height: '220px', overflow: 'hidden', borderRadius: '16px', cursor: 'pointer' }}>
                  <img src={item.image} alt={item.name} loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                </div>
                <h4 style={{ fontSize: '18px', fontFamily: 'serif', margin: 0, color: '#ffffff' }}>{item.name}</h4>

                {/* SELECTOR VI BLANC / NEGRE */}
                <div data-wine-id={item.id} data-wine-value={wineTypes[item.id]} style={{ display: 'flex', gap: '6px', width: '100%', justifyContent: 'center' }}>
                  <button
                    type="button"
                    onClick={() => handleWineTypeChange(item.id, 'BLANC')}
                    style={{
                      flex: 1,
                      padding: '6px',
                      borderRadius: '8px',
                      border: wineTypes[item.id] === 'BLANC' ? '2px solid #d4af37' : '1px solid #444',
                      backgroundColor: wineTypes[item.id] === 'BLANC' ? 'rgba(212,175,55,0.2)' : '#111',
                      color: '#fff',
                      fontWeight: 'bold',
                      fontSize: '11px',
                      cursor: 'pointer'
                    }}
                  >
                    VI BLANC
                  </button>
                  <button
                    type="button"
                    onClick={() => handleWineTypeChange(item.id, 'NEGRE')}
                    style={{
                      flex: 1,
                      padding: '6px',
                      borderRadius: '8px',
                      border: wineTypes[item.id] === 'NEGRE' ? '2px solid #e57373' : '1px solid #444',
                      backgroundColor: wineTypes[item.id] === 'NEGRE' ? 'rgba(229,115,115,0.2)' : '#111',
                      color: '#fff',
                      fontWeight: 'bold',
                      fontSize: '11px',
                      cursor: 'pointer'
                    }}
                  >
                    VI NEGRE
                  </button>
                </div>

                {/* BOTONS QUANTITAT */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', backgroundColor: 'rgba(0, 0, 0, 0.6)', padding: '6px 14px', borderRadius: '100px', border: '1px solid rgba(255,255,255,0.2)' }}>
                  <button type="button" aria-label="Treure una ampolla" data-qty-change={`${item.id}:-1`} style={glassCircleStyle}>
                    &minus;
                  </button>
                  <span data-qty-display={item.id} suppressHydrationWarning style={{ fontFamily: 'monospace', fontSize: '20px', width: '28px', color: '#ffffff', fontWeight: 'bold' }}>
                    {quantities[item.id] || 0}
                  </span>
                  <button type="button" aria-label="Afegir una ampolla" data-qty-change={`${item.id}:1`} style={glassCircleStyle}>
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Resum en línia: siempre visible justo debajo de los vinos, además
              de la barra fija inferior, para que el client vea sempre quants
              ampolles porta i quant ha de pagar. */}
          <div
            data-testid="whatsapp-live-total"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              gap: '8px 16px',
              width: '100%',
              boxSizing: 'border-box',
              padding: '16px 20px',
              borderRadius: '18px',
              background: '#0a0a0a',
              border: '2px solid #22c55e',
              fontSize: 'clamp(14px, 4vw, 17px)',
              fontWeight: 'bold'
            }}
          >
            <span data-whatsapp-bottles suppressHydrationWarning>AMPOLLES: {totalBottles}</span>
            <span data-whatsapp-total suppressHydrationWarning style={{ color: '#d4af37' }}>TOTAL A PAGAR EN MÀ: {totalText}</span>
          </div>
        </section>

        {/* DADES DEL CLIENT */}
        <section style={{ ...glassCardStyle, padding: '24px', width: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* En mòbil una sola columna: el nom i el mòbil ocupen tot l'ample
              i la contraetiqueta queda just a sota, un camp rere l'altre. */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label style={{ fontSize: '12px', color: '#d4af37', fontWeight: 'bold', textTransform: 'uppercase' }}>
                EL TEU NOM I COGNOMS:
              </label>
              <input
                id="whatsapp-client-name"
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="NOM DEL CLIENT"
                style={{
                  width: '100%',
                  backgroundColor: '#141414',
                  border: '1px solid #444',
                  borderRadius: '12px',
                  padding: '14px',
                  color: '#ffffff',
                  fontSize: '15px',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label style={{ fontSize: '12px', color: '#d4af37', fontWeight: 'bold', textTransform: 'uppercase' }}>
                EL TEU MÒBIL *:
              </label>
              <input
                id="whatsapp-client-phone"
                type="tel"
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                placeholder="600 000 000"
                style={{
                  width: '100%',
                  backgroundColor: '#141414',
                  border: '1px solid #444',
                  borderRadius: '12px',
                  padding: '14px',
                  color: '#ffffff',
                  fontSize: '15px',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>
          </div>

          {/* CONTRAETIQUETA: dins de DADES DEL CLIENT, just sota del nom.
              Així apareix al mateix lloc on el client omple la resta de dades
              i en mòbil es veu sencera (caixa alta de dues línies). */}
          <div
              id="whatsapp-personalization-field"
              data-testid="whatsapp-personalization-field"
              suppressHydrationWarning
              hidden={!isPersonalizedUnlocked}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'stretch',
                textAlign: 'left',
                gap: '10px',
                backgroundColor: '#000000',
                padding: '18px 16px',
                borderRadius: '18px',
                border: '2px solid #d4af37',
                boxShadow: '0 0 20px rgba(212,175,55,0.2)',
                width: '100%',
                boxSizing: 'border-box'
              }}
            >
              <div style={{ color: '#d4af37', fontWeight: 'bold', fontSize: '13px', textTransform: 'uppercase', letterSpacing: '1px' }}>
                CONTRAETIQUETA PERSONALITZADA GRATUÏTA (MÍNIM 6 AMPOLLES DESBLOQUEJAT)
              </div>
              <label htmlFor="whatsapp-custom-name" style={{ fontSize: '12px', color: '#cccccc', textTransform: 'uppercase', letterSpacing: '1px' }}>
                NOM PER A LA CONTRAETIQUETA:
              </label>
              <textarea
                id="whatsapp-custom-name"
                data-testid="whatsapp-custom-name"
                rows={2}
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="EX. FAMÍLIA BELTRÁN - ANIVERSARI 2026"
                style={{
                  width: '100%',
                  minHeight: '64px',
                  backgroundColor: '#141414',
                  border: '1px solid #d4af37',
                  borderRadius: '12px',
                  padding: '14px',
                  color: '#ffffff',
                  fontSize: '18px',
                  lineHeight: 1.3,
                  outline: 'none',
                  textTransform: 'uppercase',
                  fontWeight: 'bold',
                  boxSizing: 'border-box',
                  resize: 'vertical'
                }}
              />
              <p style={{ margin: 0, fontSize: '12px', color: '#aaaaaa', lineHeight: 1.4 }}>
                Posa el nom i cognoms exactes que vols que s&apos;imprimeixin a la contraetiqueta del vi.
              </p>
            </div>

          <div
              id="whatsapp-personalization-hint"
              data-testid="whatsapp-personalization-hint"
              suppressHydrationWarning
              hidden={isPersonalizedUnlocked}
              style={{
                backgroundColor: '#111111',
                padding: '16px',
                borderRadius: '18px',
                border: '1px dashed #444444',
                textAlign: 'center',
                color: '#aaaaaa',
                fontSize: '14px',
                textTransform: 'uppercase'
              }}
            >
              Si afegeixes {6 - totalBottles} ampolla(es) més al teu carret, podràs personalitzar la contraetiqueta amb el teu nom de franc.
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontSize: '12px', color: '#d4af37', fontWeight: 'bold', textTransform: 'uppercase' }}>
              EL TEU CORREU ELECTRÒNIC *:
            </label>
            <input
              id="whatsapp-client-email"
              type="email"
              value={clientEmail}
              onChange={(e) => setClientEmail(e.target.value)}
              placeholder="elteu@correu.cat"
              style={{
                width: '100%',
                backgroundColor: '#141414',
                border: '1px solid #444',
                borderRadius: '12px',
                padding: '14px',
                color: '#ffffff',
                fontSize: '15px',
                outline: 'none',
                boxSizing: 'border-box'
              }}
            />
            <p style={{ margin: 0, fontSize: '12px', color: '#8a8a8a', lineHeight: 1.4 }}>
              A partir de la compra de 6 ampolles o més, el client rebrà per mail el CERTIFICAT OFICIAL DE PROPIETAT en PDF (amb el codi QR de l’experiència de REALITAT AUGMENTADA) i a més, personalitzem la contraetiqueta amb el nom que indiquis. I si sol·licites factura, també l&apos;enviarem al vostre correu.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontSize: '12px', color: '#d4af37', fontWeight: 'bold', textTransform: 'uppercase' }}>
              ADREÇA D'ENTREGA *:
            </label>
            <input
              id="whatsapp-client-address"
              type="text"
              value={clientAddress}
              onChange={(e) => setClientAddress(e.target.value)}
              placeholder="CARRER, NÚMERO, PIS"
              style={{
                width: '100%',
                backgroundColor: '#141414',
                border: '1px solid #444',
                borderRadius: '12px',
                padding: '14px',
                color: '#ffffff',
                fontSize: '15px',
                outline: 'none',
                boxSizing: 'border-box'
              }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '16px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label style={{ fontSize: '12px', color: '#d4af37', fontWeight: 'bold', textTransform: 'uppercase' }}>
                POBLACIÓ *:
              </label>
              <input
                id="whatsapp-client-city"
                type="text"
                value={clientCity}
                onChange={(e) => setClientCity(e.target.value)}
                placeholder="POBLACIÓ"
                style={{
                  width: '100%',
                  backgroundColor: '#141414',
                  border: '1px solid #444',
                  borderRadius: '12px',
                  padding: '14px',
                  color: '#ffffff',
                  fontSize: '15px',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label style={{ fontSize: '12px', color: '#d4af37', fontWeight: 'bold', textTransform: 'uppercase' }}>
                CODI POSTAL *:
              </label>
              <input
                id="whatsapp-client-postal"
                type="text"
                inputMode="numeric"
                value={clientPostalCode}
                onChange={(e) => setClientPostalCode(e.target.value)}
                placeholder="08001"
                style={{
                  width: '100%',
                  backgroundColor: '#141414',
                  border: '1px solid #444',
                  borderRadius: '12px',
                  padding: '14px',
                  color: '#ffffff',
                  fontSize: '15px',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>
          </div>

          {/* FACTURA AMB DADES DE L'EMPRESA */}
          <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.15)', paddingTop: '18px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer', fontSize: '13px', color: '#d4af37', fontWeight: 'bold', textTransform: 'uppercase' }}>
              <input
                id="whatsapp-invoice-checkbox"
                type="checkbox"
                checked={wantsInvoice}
                onChange={(e) => setWantsInvoice(e.target.checked)}
                style={{ width: '18px', height: '18px', accentColor: '#d4af37', cursor: 'pointer', flexShrink: 0 }}
              />
              Vull factura amb dades de l'empresa
            </label>

            {wantsInvoice && (
              <>
                <p style={{ margin: 0, fontSize: '13px', color: '#aaaaaa', lineHeight: '1.5' }}>
                  Indica les dades fiscals de l'empresa. Si deixes buits l'adreça fiscal, la població o el codi postal, farem servir les dades d'entrega.
                </p>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <label style={{ fontSize: '12px', color: '#d4af37', fontWeight: 'bold', textTransform: 'uppercase' }}>
                      RAÓ SOCIAL *:
                    </label>
                    <input
                      id="whatsapp-company-name"
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="NOM DE L'EMPRESA"
                      style={{
                        width: '100%',
                        backgroundColor: '#141414',
                        border: '1px solid #444',
                        borderRadius: '12px',
                        padding: '14px',
                        color: '#ffffff',
                        fontSize: '15px',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <label style={{ fontSize: '12px', color: '#d4af37', fontWeight: 'bold', textTransform: 'uppercase' }}>
                      NIF / CIF *:
                    </label>
                    <input
                      id="whatsapp-company-tax-id"
                      type="text"
                      value={companyTaxId}
                      onChange={(e) => setCompanyTaxId(e.target.value)}
                      placeholder="B12345678"
                      style={{
                        width: '100%',
                        backgroundColor: '#141414',
                        border: '1px solid #444',
                        borderRadius: '12px',
                        padding: '14px',
                        color: '#ffffff',
                        fontSize: '15px',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <label style={{ fontSize: '12px', color: '#d4af37', fontWeight: 'bold', textTransform: 'uppercase' }}>
                    ADREÇA FISCAL:
                  </label>
                  <input
                    type="text"
                    value={companyAddress}
                    onChange={(e) => setCompanyAddress(e.target.value)}
                    placeholder="CARRER, NÚMERO, PIS"
                    style={{
                      width: '100%',
                      backgroundColor: '#141414',
                      border: '1px solid #444',
                      borderRadius: '12px',
                      padding: '14px',
                      color: '#ffffff',
                      fontSize: '15px',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '16px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <label style={{ fontSize: '12px', color: '#d4af37', fontWeight: 'bold', textTransform: 'uppercase' }}>
                      POBLACIÓ:
                    </label>
                    <input
                      type="text"
                      value={companyCity}
                      onChange={(e) => setCompanyCity(e.target.value)}
                      placeholder="POBLACIÓ"
                      style={{
                        width: '100%',
                        backgroundColor: '#141414',
                        border: '1px solid #444',
                        borderRadius: '12px',
                        padding: '14px',
                        color: '#ffffff',
                        fontSize: '15px',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <label style={{ fontSize: '12px', color: '#d4af37', fontWeight: 'bold', textTransform: 'uppercase' }}>
                      CODI POSTAL:
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={companyPostalCode}
                      onChange={(e) => setCompanyPostalCode(e.target.value)}
                      placeholder="08001"
                      style={{
                        width: '100%',
                        backgroundColor: '#141414',
                        border: '1px solid #444',
                        borderRadius: '12px',
                        padding: '14px',
                        color: '#ffffff',
                        fontSize: '15px',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        </section>

        {/* BARRA FIXA INFERIOR */}
        <div data-testid="whatsapp-bottom-bar" style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          backgroundColor: '#0a0a0a',
          borderTop: '2px solid #22c55e',
          padding: '16px 20px calc(16px + env(safe-area-inset-bottom, 0px))',
          zIndex: 9000,
          // Capa propia de composición: en WKWebView una barra fixed sin capa
          // puede despegarse durante el scroll y quedar tapando los botones.
          WebkitTransform: 'translateZ(0)',
          transform: 'translateZ(0)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '10px',
          boxShadow: '0 -10px 30px rgba(0,0,0,0.9)'
        }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              gap: '4px 14px',
              width: '100%',
              maxWidth: '600px',
              fontSize: 'clamp(13px, 4vw, 16px)',
              fontWeight: 'bold'
            }}
          >
            <span data-whatsapp-bottles suppressHydrationWarning>AMPOLLES: {totalBottles}</span>
            <span data-whatsapp-total suppressHydrationWarning style={{ color: '#d4af37' }}>TOTAL A PAGAR EN MÀ: {totalText}</span>
          </div>

          {formError ? (
            <p
              role="alert"
              aria-live="assertive"
              style={{
                margin: 0,
                width: '100%',
                maxWidth: '600px',
                padding: '10px 14px',
                borderRadius: '10px',
                border: '1px solid #7f1d1d',
                background: 'rgba(127, 29, 29, 0.35)',
                color: '#fecaca',
                fontSize: '14px',
                lineHeight: 1.5,
                textAlign: 'center'
              }}
            >
              {formError}
            </p>
          ) : null}

          <button
            id="whatsapp-submit"
            suppressHydrationWarning
            type="button"
            onClick={handleSendOrder}
            disabled={totalBottles === 0}
            style={{
              width: '100%',
              maxWidth: '600px',
              padding: '16px',
              borderRadius: '100px',
              backgroundColor: totalBottles > 0 ? '#22c55e' : '#333333',
              color: '#ffffff',
              fontSize: '17px',
              fontWeight: 'bold',
              border: 'none',
              cursor: totalBottles > 0 ? 'pointer' : 'not-allowed',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px',
              boxShadow: totalBottles > 0 ? '0 0 20px rgba(34,197,94,0.4)' : 'none',
              textTransform: 'uppercase'
            }}
          >
            <span>ENVIAR COMANDA PER CORREU</span>
          </button>

        </div>

      </div>

      {/* MODAL ZOOM */}
      {selectedImage && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.9)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '20px' }}>
          <div style={{ position: 'relative', maxWidth: '90vw', maxHeight: '90vh' }}>
            <button type="button" aria-label="Tancar imatge" onClick={() => setSelectedImage(null)} style={{ position: 'absolute', top: '-40px', right: 0, color: '#fff', background: 'none', border: 'none', fontSize: '28px', cursor: 'pointer' }}>&times;</button>
            <img src={selectedImage} alt="Etiqueta Ampliada" style={{ maxWidth: '100%', maxHeight: '85vh', objectFit: 'contain', borderRadius: '12px' }} />
          </div>
        </div>
      )}
    </div>
  );
}
