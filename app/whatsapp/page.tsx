'use client';

import React, { useState } from 'react';

interface LabelOption {
  id: string;
  name: string;
  location: string;
  image: string;
}

const LABELS: LabelOption[] = [
  { id: 'barcelona', name: 'Montserrat', location: 'Barcelona', image: '/BARCELONA.jpg' },
  { id: 'girona', name: 'Costa Brava', location: 'Girona', image: '/GIRONA.jpg' },
  { id: 'lleida', name: 'Seu Vella', location: 'Lleida', image: '/LLEIDA.jpg' },
  { id: 'segadors', name: 'Els Segadors', location: 'Camp Català', image: '/SEGADORS.jpg' },
  { id: 'tarragona', name: 'Catedral de Tarragona', location: 'Tarragona', image: '/TARRAGONA.jpg' },
  { id: 'bruc', name: 'El Timbaler del Bruc', location: 'El Bruc', image: '/TAMBOLIRE_BRUC.jpg' }
];

const SELLER_WHATSAPP = '34640543626';

/**
 * Convierte el teléfono escrito por el cliente al formato que espera wa.me:
 * solo dígitos, con prefijo internacional y sin el signo +.
 */
function toWhatsAppNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0034')) return `34${digits.slice(4)}`;
  if (digits.startsWith('34') && digits.length >= 11) return digits;
  if (digits.length === 9) return `34${digits}`;
  return `34${digits}`;
}

export default function WhatsAppOrder() {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [clientPhone, setClientPhone] = useState<string>('');
  const [clientEmail, setClientEmail] = useState<string>('');
  const [clientName, setClientName] = useState<string>('');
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
  const [invoiceState, setInvoiceState] = useState<'idle' | 'sending' | 'sent' | 'warning' | 'error'>('idle');
  const [invoiceWarning, setInvoiceWarning] = useState<string>('');
  const [orderRef, setOrderRef] = useState<string>('');

  const [quantities, setQuantities] = useState<{ [key: string]: number }>({
    barcelona: 0,
    girona: 0,
    lleida: 0,
    segadors: 0,
    tarragona: 0,
    bruc: 0
  });

  const [wineTypes, setWineTypes] = useState<{ [key: string]: 'BLANC' | 'NEGRE' }>({
    barcelona: 'BLANC',
    girona: 'BLANC',
    lleida: 'BLANC',
    segadors: 'BLANC',
    tarragona: 'BLANC',
    bruc: 'BLANC'
  });

  const totalBottles = Object.values(quantities).reduce((a, b) => a + b, 0);
  const bottlePrice = 7.50;
  const shippingCost = 5.50;
  const subtotal = totalBottles * bottlePrice;
  const grandTotal = subtotal > 0 ? subtotal + shippingCost : 0;
  const isPersonalizedUnlocked = totalBottles >= 6;

  const handleQuantityChange = (id: string, delta: number) => {
    setQuantities(prev => ({
      ...prev,
      [id]: Math.max(0, (prev[id] || 0) + delta)
    }));
  };

  const handleWineTypeChange = (id: string, type: 'BLANC' | 'NEGRE') => {
    setWineTypes(prev => ({
      ...prev,
      [id]: type
    }));
  };

  const orderLines = Object.entries(quantities)
    .filter(([_, qty]) => qty > 0)
    .map(([id, qty]) => {
      const labelName = LABELS.find(l => l.id === id)?.name || id;
      return `- ${qty}x ${labelName} (${wineTypes[id]})`;
    });

  const promoLine = isPersonalizedUnlocked
    ? '*CONTRAETIQUETA PERSONALITZADA GRATUÏTA INCLOSA*'
    : '';

  const totalText = grandTotal.toFixed(2).replace('.', ',') + ' €';

  const clientMessage = [
    `Hola ${clientName || ''}! Resum de la teva comanda d'ALLIBERA'M (Pagament en mà):`,
    '',
    ...orderLines,
    ...(promoLine ? ['', promoLine] : []),
    '',
    `AMPOLLES: ${totalBottles}`,
    `TOTAL A PAGAR EN MÀ: ${totalText}`,
    `FACTURA: ${wantsInvoice ? `sí (${companyName || 'empresa'})` : 'no sol·licitada'}`,
    `CORREU DE LA FACTURA: ${clientEmail || 'No especificat'}`,
    '',
    "Gràcies per la teva confiança! Et portarem la comanda properament."
  ].join('\n');

  const personalLines = [
    `Client: ${clientName || 'No especificat'}`,
    `Telèfon: ${clientPhone}`,
    `Correu electrònic: ${clientEmail || 'No especificat'}`,
    `Adreça d'entrega: ${clientAddress || 'No especificada'}`,
    `Població: ${clientCity || 'No especificada'}`,
    `Codi postal: ${clientPostalCode || 'No especificat'}`
  ];

  const companyLines = wantsInvoice
    ? [
        `Raó social: ${companyName || 'No especificada'}`,
        `NIF/CIF: ${companyTaxId || 'No especificat'}`,
        `Adreça fiscal: ${companyAddress || clientAddress || 'No especificada'}`,
        `Població: ${companyCity || clientCity || 'No especificada'}`,
        `Codi postal: ${companyPostalCode || clientPostalCode || 'No especificat'}`,
        'FACTURA SOL·LICITADA'
      ]
    : ['FACTURA: No sol·licitada'];

  const sellerMessage = [
    'NOVA COMANDA WHATSAPP (PAGAMENT EN MÀ):',
    '',
    'DADES PERSONALS:',
    ...personalLines,
    '',
    "DADES DE L'EMPRESA (FACTURA):",
    ...companyLines,
    '',
    ...orderLines,
    ...(promoLine ? ['', promoLine] : []),
    '',
    `AMPOLLES: ${totalBottles}`,
    `TOTAL A COBRAR EN MÀ: ${totalText}`
  ].join('\n');

  const resetForm = () => {
    setOrderCompleted(false);
    setQuantities({ barcelona: 0, girona: 0, lleida: 0, segadors: 0, tarragona: 0, bruc: 0 });
    setClientPhone('');
    setClientEmail('');
    setClientName('');
    setClientAddress('');
    setClientCity('');
    setClientPostalCode('');
    setWantsInvoice(false);
    setCompanyName('');
    setCompanyTaxId('');
    setCompanyAddress('');
    setCompanyCity('');
    setCompanyPostalCode('');
    setInvoiceState('idle');
    setInvoiceWarning('');
    setOrderRef('');
  };

  const openWhatsApp = (phone: string, message: string) =>
    `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

  const handleSendWhatsApp = () => {
    if (totalBottles === 0) {
      alert('Per favor, selecciona almenys 1 ampolla.');
      return;
    }

    if (!clientName.trim()) {
      alert('Per favor, introdueix el teu nom i cognoms.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clientEmail.trim())) {
      alert('Per favor, introdueix un correu electrònic vàlid. Hi enviarem la factura.');
      return;
    }

    const clientWhatsappNumber = toWhatsAppNumber(clientPhone);
    if (clientPhone.trim().length < 9 || clientWhatsappNumber.length < 10) {
      alert('Per favor, introdueix un número de telèfon vàlid.');
      return;
    }

    if (!clientAddress.trim()) {
      alert('Per favor, introdueix l\'adreça on t\'hem de portar la comanda.');
      return;
    }

    if (!clientCity.trim()) {
      alert('Per favor, introdueix la població.');
      return;
    }

    if (!/^\d{4,5}$/.test(clientPostalCode.trim())) {
      alert('Per favor, introdueix un codi postal vàlid.');
      return;
    }

    if (wantsInvoice) {
      if (!companyName.trim()) {
        alert("Per favor, introdueix la raó social de l'empresa.");
        return;
      }
      if (!companyTaxId.trim()) {
        alert("Per favor, introdueix el NIF/CIF de l'empresa.");
        return;
      }
    }

    // 1. WhatsApp del venedor (34 640 543 626): la comanda amb totes les dades.
    window.open(openWhatsApp(SELLER_WHATSAPP, sellerMessage), '_blank');

    // 2. WhatsApp del client amb el resum i el total a pagar en mà.
    window.open(openWhatsApp(clientWhatsappNumber, clientMessage), '_blank');

    // 3. Registrem la comanda i enviem la factura al correu del client.
    // Els dos window.open han d'anar abans de qualsevol await perquè el
    // navegador no bloquegi les finestres emergents.
    setOrderCompleted(true);
    setInvoiceState('sending');
    setInvoiceWarning('');
    setOrderRef('');

    const payload = {
      quantities,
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
      personalizedName: totalBottles >= 6 ? clientName.trim() : undefined,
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
          throw new Error(data?.error || 'No hem pogut registrar la comanda.');
        }
        if (data.orderId) setOrderRef(String(data.orderId));
        if (data.emailSent) {
          setInvoiceState('sent');
        } else {
          setInvoiceState('warning');
          setInvoiceWarning(
            String(data.warning || 'No hem pogut enviar la factura automàticament.')
          );
        }
      })
      .catch((error) => {
        setInvoiceState('error');
        setInvoiceWarning(
          error instanceof Error ? error.message : 'No hem pogut enviar la factura.'
        );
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
    backdropFilter: 'blur(16px)',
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
    boxShadow: '0 30px 60px rgba(0, 0, 0, 0.95)',
    backdropFilter: 'blur(20px)'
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
            En breu et trucarem per portar-te la comanda a casa teva. <strong style={{ color: '#fff' }}>SALUT!</strong>
          </p>

          {invoiceState === 'sending' && (
            <p style={{ fontSize: '14px', color: '#d4af37', margin: 0, lineHeight: 1.5 }}>
              Estem enviant la factura a <strong>{clientEmail}</strong>...
            </p>
          )}

          {invoiceState === 'sent' && (
            <p style={{ fontSize: '14px', color: '#4ade80', margin: 0, lineHeight: 1.5 }}>
              ✅ Factura enviada a <strong>{clientEmail}</strong>. Revisa també la carpeta de correu brossa.
              {orderRef ? (
                <>
                  {' '}Referència: <strong>{orderRef}</strong>.
                </>
              ) : null}
            </p>
          )}

          {(invoiceState === 'warning' || invoiceState === 'error') && (
            <p
              title={invoiceWarning || undefined}
              style={{ fontSize: '14px', color: '#fbbf24', margin: 0, lineHeight: 1.5 }}
            >
              La comanda s&apos;ha enviat per WhatsApp, però no hem pogut enviar la factura automàticament.
              Escriu-nos a <strong>hola@alliberamelcercle.digital</strong> o truca&apos;ns al{' '}
              <strong>640 543 626</strong>.
            </p>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', justifyContent: 'center', marginTop: '20px' }}>
            <button onClick={resetForm} style={primaryButtonStyle}>
              Tornar a comprar
            </button>
            <button onClick={() => { window.location.href = 'https://www.google.com'; }} style={secondaryButtonStyle}>
              Sortir
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      width: '100%',
      minHeight: '100vh',
      backgroundColor: '#000000',
      color: '#ffffff',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'flex-start',
      padding: '20px 20px 220px 20px',
      boxSizing: 'border-box',
      fontFamily: 'system-ui, -apple-system, sans-serif'
    }}>
      <div style={{ width: '100%', maxWidth: '800px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '24px' }}>
        
        {/* HEADER */}
        <header style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <img src="/LOGO_NEGRE.png" alt="El Cercle" style={{ width: '240px', height: 'auto', marginBottom: '12px' }} />
          <h1 style={{ fontSize: '32px', fontFamily: 'serif', letterSpacing: '4px', margin: 0 }}>ALLIBERA'M</h1>
          <p style={{ fontSize: '14px', color: '#d4af37', letterSpacing: '2px', fontWeight: 'bold', margin: '6px 0 0 0' }}>
            COMANDA RÀPIDA PER WHATSAPP (PAGAMENT EN MÀ)
          </p>
        </header>

        {/* SELECTOR DE ETIQUETES */}
        <section style={{ ...glassCardStyle, padding: '30px 20px', width: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <p style={{ textAlign: 'center', fontSize: '15px', color: '#ccc', margin: 0, lineHeight: '1.5' }}>
            Tria el tipus de vi i la quantitat per a cada ampolla (<strong>7,50 €</strong> / AMPOLLA + <strong>5,50 €</strong> d'enviament):
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '24px', width: '100%' }}>
            {LABELS.map(item => (
              <div key={item.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '12px' }}>
                <div onClick={() => setSelectedImage(item.image)} style={{ width: '100%', height: '220px', overflow: 'hidden', borderRadius: '16px', cursor: 'pointer' }}>
                  <img src={item.image} alt={item.name} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                </div>
                <h4 style={{ fontSize: '18px', fontFamily: 'serif', margin: 0, color: '#ffffff' }}>{item.name}</h4>

                {/* SELECTOR VI BLANC / NEGRE */}
                <div style={{ display: 'flex', gap: '6px', width: '100%', justifyContent: 'center' }}>
                  <button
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
                  <button onClick={() => handleQuantityChange(item.id, -1)} style={glassCircleStyle}>
                    &minus;
                  </button>
                  <span style={{ fontFamily: 'monospace', fontSize: '20px', width: '28px', color: '#ffffff', fontWeight: 'bold' }}>
                    {quantities[item.id] || 0}
                  </span>
                  <button onClick={() => handleQuantityChange(item.id, 1)} style={glassCircleStyle}>
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* DADES DEL CLIENT */}
        <section style={{ ...glassCardStyle, padding: '24px', width: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label style={{ fontSize: '12px', color: '#d4af37', fontWeight: 'bold', textTransform: 'uppercase' }}>
                EL TEU NOM I COGNOMS:
              </label>
              <input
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

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontSize: '12px', color: '#d4af37', fontWeight: 'bold', textTransform: 'uppercase' }}>
              EL TEU CORREU ELECTRÒNIC *:
            </label>
            <input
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
              Hi enviarem la factura en PDF immediatament després d&apos;enviar la comanda.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontSize: '12px', color: '#d4af37', fontWeight: 'bold', textTransform: 'uppercase' }}>
              ADREÇA D'ENTREGA *:
            </label>
            <input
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
        <div style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          backgroundColor: '#0a0a0a',
          borderTop: '2px solid #22c55e',
          padding: '16px 20px',
          zIndex: 9000,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '10px',
          boxShadow: '0 -10px 30px rgba(0,0,0,0.9)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', maxWidth: '600px', fontSize: '16px', fontWeight: 'bold' }}>
            <span>AMPOLLES: {totalBottles}</span>
            <span style={{ color: '#d4af37' }}>TOTAL A PAGAR EN MÀ: {totalText}</span>
          </div>

          <button
            onClick={handleSendWhatsApp}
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
            <span>ENVIAR COMANDA PER WHATSAPP</span>
          </button>
        </div>

      </div>

      {/* MODAL ZOOM */}
      {selectedImage && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.9)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '20px' }}>
          <div style={{ position: 'relative', maxWidth: '90vw', maxHeight: '90vh' }}>
            <button onClick={() => setSelectedImage(null)} style={{ position: 'absolute', top: '-40px', right: 0, color: '#fff', background: 'none', border: 'none', fontSize: '28px', cursor: 'pointer' }}>&times;</button>
            <img src={selectedImage} alt="Etiqueta Ampliada" style={{ maxWidth: '100%', maxHeight: '85vh', objectFit: 'contain', borderRadius: '12px' }} />
          </div>
        </div>
      )}
    </div>
  );
}
