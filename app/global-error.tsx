'use client';

import { useEffect } from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[el-cercle] Error global:', error.message, error.digest);
  }, [error]);

  return (
    <html lang="ca">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#000000',
          color: '#ffffff',
          fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif',
          textAlign: 'center',
          padding: '32px 24px',
        }}
      >
        <div style={{ maxWidth: '520px' }}>
          <p style={{ margin: 0, color: '#d4af37', fontSize: '13px', letterSpacing: '4px' }}>
            EL CERCLE
          </p>
          <h1 style={{ margin: '14px 0 10px 0', fontSize: '30px', fontWeight: 300 }}>
            Error inesperat
          </h1>
          <p style={{ margin: '0 0 26px 0', fontSize: '17px', lineHeight: 1.7, color: '#c9c9c9' }}>
            Torna-ho a provar. Si continua, escriu-nos a joancarlesdisseny@hotmail.com.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              minHeight: '48px',
              padding: '16px 28px',
              borderRadius: '100px',
              border: 'none',
              backgroundColor: '#d4af37',
              color: '#000000',
              fontWeight: 700,
              fontSize: '15px',
              cursor: 'pointer',
            }}
          >
            TORNAR-HO A PROVAR
          </button>
        </div>
      </body>
    </html>
  );
}
