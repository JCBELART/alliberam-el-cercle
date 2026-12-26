import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Pàgina no trobada · El Cercle',
  description: "La pàgina que busques no existeix o s'ha mogut.",
  robots: { index: false, follow: false },
};

export default function NotFound() {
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
      <div style={{ maxWidth: '520px' }}>
        <p
          style={{
            margin: 0,
            color: '#d4af37',
            fontSize: '13px',
            letterSpacing: '4px',
          }}
        >
          ERROR 404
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
          Aquesta pàgina no existeix
        </h1>
        <p
          style={{
            margin: '0 0 28px 0',
            fontSize: '17px',
            lineHeight: 1.7,
            color: '#c9c9c9',
          }}
        >
          Potser l&apos;enllaç està mal escrit o la pàgina s&apos;ha mogut. Torna a
          l&apos;inici per continuar amb la teva comanda.
        </p>
        <Link
          href="/"
          style={{
            display: 'inline-block',
            padding: '16px 28px',
            minHeight: '48px',
            borderRadius: '100px',
            backgroundColor: '#d4af37',
            color: '#000000',
            fontWeight: 700,
            fontSize: '15px',
            letterSpacing: '1px',
            textDecoration: 'none',
          }}
        >
          TORNAR A L&apos;INICI
        </Link>
      </div>
    </main>
  );
}
