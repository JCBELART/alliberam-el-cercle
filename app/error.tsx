'use client';

import { useEffect } from 'react';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // El cliente no puede usar lib/monitoring (server-only). Vercel recoge el
    // console.error de las funciones de servidor; para el navegador, esto deja
    // rastro en la consola y en las herramientas de sesión.
    console.error('[el-cercle] Error de interfaz:', error.message, error.digest);
  }, [error]);

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 24px',
        backgroundColor: '#000000',
        textAlign: 'center',
      }}
    >
      <div style={{ maxWidth: '560px' }}>
        <p style={{ margin: 0, color: '#d4af37', fontSize: '13px', letterSpacing: '4px' }}>
          ALGO HA FALLADO
        </p>
        <h1
          style={{
            margin: '14px 0 10px 0',
            fontSize: 'clamp(26px, 5vw, 38px)',
            fontWeight: 300,
            letterSpacing: '2px',
            color: '#ffffff',
          }}
        >
          No hem pogut carregar aquesta pàgina
        </h1>
        <p style={{ margin: '0 0 12px 0', fontSize: '17px', lineHeight: 1.7, color: '#c9c9c9' }}>
          Pots tornar-ho a provar. Si el problema continua, escriu-nos a{' '}
          <a href="mailto:joancarlesdisseny@hotmail.com" style={{ color: '#d4af37' }}>
            joancarlesdisseny@hotmail.com
          </a>{' '}
          o truca&apos;ns al 640 543 626.
        </p>
        {error.digest ? (
          <p style={{ margin: '0 0 24px 0', fontSize: '12px', color: '#8f8f8f' }}>
            Referència tècnica: {error.digest}
          </p>
        ) : (
          <div style={{ height: '24px' }} />
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', justifyContent: 'center' }}>
          <button
            type="button"
            onClick={reset}
            style={{
              minHeight: '48px',
              padding: '16px 28px',
              borderRadius: '100px',
              border: '1px solid #d4af37',
              backgroundColor: '#d4af37',
              color: '#000000',
              fontWeight: 700,
              fontSize: '15px',
              letterSpacing: '1px',
              cursor: 'pointer',
            }}
          >
            TORNAR-HO A PROVAR
          </button>
          <a
            href="/"
            style={{
              minHeight: '48px',
              padding: '16px 28px',
              borderRadius: '100px',
              border: '1px solid #444444',
              color: '#ffffff',
              fontSize: '15px',
              letterSpacing: '1px',
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            INICI
          </a>
        </div>
      </div>
    </main>
  );
}
