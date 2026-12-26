'use client';

import { useEffect } from 'react';

/**
 * Error exclusiu del canal de WhatsApp.
 *
 * L'error global (`app/error.tsx`) portava el client a la web general amb un
 * botó d'inici. Aquí el client ha de continuar SEMPRE dins de /whatsapp: és la
 * seva via de compra (pagament en mà) i no ha de veure mai la web general.
 */
export default function WhatsAppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[el-cercle] Error al canal WhatsApp:', error.message, error.digest);
  }, [error]);

  return (
    <main
      style={{
        minHeight: '100vh',
        backgroundColor: '#000000',
        color: '#ffffff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '32px 20px',
        textAlign: 'center',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      <div style={{ maxWidth: '560px' }}>
        <p style={{ color: '#d4af37', fontSize: '13px', letterSpacing: '4px', margin: 0 }}>
          EL CERCLE · COMANDA RÀPIDA
        </p>
        <h1 style={{ fontSize: '26px', fontWeight: 300, margin: '14px 0 10px 0' }}>
          No hem pogut carregar la comanda
        </h1>
        <p style={{ fontSize: '16px', lineHeight: 1.6, color: '#cccccc', margin: '0 0 28px 0' }}>
          Torna-ho a provar. Si continua, escriu-nos a joancarlesdisseny@hotmail.com i la fem a mà.
        </p>

        <button
          type="button"
          onClick={reset}
          style={{
            width: '100%',
            minHeight: '56px',
            borderRadius: '100px',
            border: '2px solid #d4af37',
            backgroundColor: '#d4af37',
            color: '#000000',
            fontWeight: 800,
            fontSize: '16px',
            letterSpacing: '1px',
            cursor: 'pointer',
          }}
        >
          TORNAR A LA COMANDA
        </button>
        <a
          href="/whatsapp"
          style={{
            display: 'block',
            marginTop: '14px',
            color: '#d4af37',
            fontSize: '14px',
            fontWeight: 700,
          }}
        >
          RECARREGAR LA COMANDA
        </a>
      </div>
    </main>
  );
}
