'use client';

import React from 'react';
import Link from 'next/link';

const legalLinks = [
  { href: '/colleccio', label: 'Col·lecció' },
  { href: '/empreses', label: 'Empreses i esdeveniments' },
  { href: '/preguntes', label: 'Preguntes freqüents' },
  { href: '/aviso-legal', label: 'Avís legal' },
  { href: '/privacidad', label: 'Privacitat' },
  { href: '/cookies', label: 'Cookies' },
  { href: '/condiciones', label: 'Condicions' },
  { href: '/desistimiento', label: 'Desistiment' },
];

export default function SiteFooter() {
  const openCookieSettings = () => {
    try {
      window.localStorage.removeItem('elcercle_cookies');
      document.documentElement.classList.remove('cookies-ok');
    } catch {
      // ignore
    }
    // Reobre el banner sense recarregar la portada ni perdre el carret.
    if (window.location.pathname === '/') {
      window.dispatchEvent(new CustomEvent('elcercle-open-cookies'));
    } else {
      window.location.href = '/?configurar-cookies=1';
    }
  };

  return (
    <footer
      style={{
        width: '100%',
        marginTop: '36px',
        padding: '26px 18px 24px 18px',
        borderTop: '1px solid rgba(255, 255, 255, 0.16)',
        borderRadius: '20px',
        background: 'rgba(6, 6, 6, 0.88)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '14px',
        color: '#c8c8c8',
        fontSize: '12.5px',
        lineHeight: 1.7,
        textAlign: 'center',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ display: 'flex', gap: '10px 18px', flexWrap: 'wrap', justifyContent: 'center' }}>
        {legalLinks.map((link) => (
          <Link key={link.href} href={link.href} style={{ color: '#d4d4d4', textDecoration: 'none', fontWeight: 600 }}>
            {link.label}
          </Link>
        ))}
        <button
          type="button"
          onClick={openCookieSettings}
          style={{ color: '#d4d4d4', textDecoration: 'none', background: 'none', border: 'none', padding: 0, font: 'inherit', fontWeight: 600, cursor: 'pointer' }}
        >
          Configurar cookies
        </button>
      </div>
      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center' }}>
        <a
          href="tel:640543626"
          style={{ color: '#d4af37', textDecoration: 'none', fontWeight: 700 }}
        >
          Telèfon: 640 543 626
        </a>
        <span aria-hidden="true" style={{ color: '#555' }}>·</span>
        <a
          href="https://wa.me/34640543626"
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: '#4ade80', textDecoration: 'none', fontWeight: 700 }}
        >
          WhatsApp directe
        </a>
        <span aria-hidden="true" style={{ color: '#555' }}>·</span>
        <a
          href="mailto:joancarlesdisseny@hotmail.com"
          style={{ color: '#d4d4d4', textDecoration: 'none' }}
        >
          joancarlesdisseny@hotmail.com
        </a>
      </div>
      <div>
        <p style={{ margin: 0, color: '#b5b5b5' }}>
          DELIFUSION FOOD &amp; DRINK S.L. · NIF B16449233 · Calle Moriles 8 Casa 25, 29740 Vélez-Málaga (Málaga)
        </p>
        <p style={{ margin: '6px 0 0 0', color: '#9e9e9e' }}>
          Consum responsable. Venda exclusiva a persones majors de 18 anys. © 2026 El Cercle · DO Terra Alta.
        </p>
      </div>
    </footer>
  );
}
