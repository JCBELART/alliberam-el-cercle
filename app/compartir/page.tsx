'use client';

import React, { useState } from 'react';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.alliberamelcercle.digital';
const BUY_URL = `${SITE_URL}/whatsapp`;

const DEFAULT_MESSAGE = `Hola! 👋

Et convido a descobrir EL CERCLE: una edició limitada de 500 ampolles numerades. Cada ampolla porta el teu nom, el teu número de col·lecció i el teu certificat personal.

🍷 7,50 € per ampolla
📦 5,50 € d'enviament
🤝 Pagament en mà quan et portem la comanda
✨ Contraetiqueta personalitzada gratuïta a partir de 6 ampolles

👉 COMPRAR: ${BUY_URL}

Salut i gràcies!`;

export default function CompartirPage() {
  const [message, setMessage] = useState<string>(DEFAULT_MESSAGE);
  const [phone, setPhone] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);
  const [copyError, setCopyError] = useState<string>('');

  const openWhatsApp = () => {
    const target = phone.replace(/\D/g, '');
    const url = target
      ? `https://wa.me/${target}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
  };

  const copyMessage = async () => {
    setCopyError('');
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopyError("No s'ha pogut copiar automàticament. Selecciona el text i copia'l a mà.");
    }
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

  const inputStyle: React.CSSProperties = {
    width: '100%',
    backgroundColor: '#141414',
    border: '1px solid #444',
    borderRadius: '12px',
    padding: '14px',
    color: '#ffffff',
    fontSize: '15px',
    outline: 'none',
    boxSizing: 'border-box'
  };

  return (
    <div style={{
      width: '100%',
      minHeight: '100vh',
      backgroundColor: '#000000',
      color: '#ffffff',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'flex-start',
      padding: '30px 20px 60px 20px',
      boxSizing: 'border-box',
      fontFamily: 'system-ui, -apple-system, sans-serif'
    }}>
      <div style={{ width: '100%', maxWidth: '760px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '24px' }}>

        <header style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <img src="/LOGO_NEGRE.png" alt="El Cercle" style={{ width: '200px', height: 'auto', marginBottom: '12px' }} />
          <h1 style={{ fontSize: '26px', fontFamily: 'serif', letterSpacing: '3px', margin: 0 }}>
            COMPARTIR PER WHATSAPP
          </h1>
          <p style={{ fontSize: '14px', color: '#d4af37', letterSpacing: '1px', fontWeight: 'bold', margin: '8px 0 0 0' }}>
            MISSATGE AMB L'ENLLAÇ DE COMPRA
          </p>
        </header>

        <section style={{ ...glassCardStyle, padding: '26px', width: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '18px' }}>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontSize: '12px', color: '#d4af37', fontWeight: 'bold', textTransform: 'uppercase' }}>
              ENLLAÇ DE COMPRA:
            </label>
            <input
              type="text"
              value={BUY_URL}
              readOnly
              onFocus={(e) => e.currentTarget.select()}
              style={{ ...inputStyle, color: '#d4af37', fontFamily: 'monospace', fontSize: '13px' }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontSize: '12px', color: '#d4af37', fontWeight: 'bold', textTransform: 'uppercase' }}>
              MISSATGE:
            </label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={14}
              style={{ ...inputStyle, resize: 'vertical', lineHeight: '1.55', fontSize: '14px' }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontSize: '12px', color: '#d4af37', fontWeight: 'bold', textTransform: 'uppercase' }}>
              ENVIAR DIRECTAMENT A UN NÚMERO (OPCIONAL):
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Deixa-ho buit per triar el contacte a WhatsApp"
              style={inputStyle}
            />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', marginTop: '6px' }}>
            <button
              onClick={openWhatsApp}
              style={{
                flex: '1 1 260px',
                padding: '16px',
                borderRadius: '100px',
                backgroundColor: '#22c55e',
                color: '#ffffff',
                fontSize: '16px',
                fontWeight: 'bold',
                border: 'none',
                cursor: 'pointer',
                textTransform: 'uppercase',
                letterSpacing: '1px',
                boxShadow: '0 0 20px rgba(34,197,94,0.35)'
              }}
            >
              Enviar per WhatsApp
            </button>
            <button
              onClick={copyMessage}
              style={{
                flex: '1 1 200px',
                padding: '16px',
                borderRadius: '100px',
                backgroundColor: '#d4af37',
                color: '#000000',
                fontSize: '16px',
                fontWeight: 'bold',
                border: 'none',
                cursor: 'pointer',
                textTransform: 'uppercase',
                letterSpacing: '1px'
              }}
            >
              {copied ? 'Copiat!' : 'Copiar missatge'}
            </button>
          </div>

          {copyError ? (
            <p
              role="alert"
              aria-live="assertive"
              style={{
                margin: 0,
                padding: '10px 14px',
                borderRadius: '10px',
                border: '1px solid #7f1d1d',
                background: 'rgba(127, 29, 29, 0.35)',
                color: '#fecaca',
                fontSize: '14px',
                lineHeight: 1.5
              }}
            >
              {copyError}
            </p>
          ) : null}

          <button
            onClick={() => { setMessage(DEFAULT_MESSAGE); setPhone(''); }}
            style={{
              alignSelf: 'flex-start',
              padding: '8px 18px',
              borderRadius: '100px',
              backgroundColor: 'transparent',
              color: '#aaaaaa',
              fontSize: '12px',
              fontWeight: 'bold',
              border: '1px solid rgba(255,255,255,0.25)',
              cursor: 'pointer',
              textTransform: 'uppercase',
              letterSpacing: '1px',
              whiteSpace: 'nowrap'
            }}
          >
            Restaurar missatge
          </button>
        </section>

        <section style={{ ...glassCardStyle, padding: '22px', width: '100%', boxSizing: 'border-box' }}>
          <p style={{ margin: 0, fontSize: '13px', color: '#bbbbbb', lineHeight: '1.6' }}>
            <strong style={{ color: '#d4af37' }}>Com funciona:</strong> el client rep el missatge amb l'enllaç
            <strong style={{ color: '#ffffff' }}> /whatsapp</strong>. WhatsApp mostra una targeta amb la foto i el títol,
            i en tocar-la s'obre la pàgina de les etiquetes, on tria les ampolles i envia la comanda.
          </p>
          <p style={{ margin: '12px 0 0 0', fontSize: '13px', color: '#888888', lineHeight: '1.6' }}>
            Nota: WhatsApp no permet botons interactius des d'un compte normal (això només és possible amb l'API de
            WhatsApp Business i plantilles aprovades per Meta). La targeta amb l'enllaç és el que veurà el client i
            funciona com un botó.
          </p>
        </section>

      </div>
    </div>
  );
}
