import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE_URL, canonicalUrl } from '../../lib/site-url';
import SiteFooter from '../../components/SiteFooter';

export const metadata: Metadata = {
  title: 'Regals d’empresa, bodes i esdeveniments · EL CERCLE',
  description:
    'Ampolles de vi DO Terra Alta personalitzades per a empreses, bodes, aniversaris, associacions i restaurants. Contraetiqueta amb el vostre nom a partir de 6 ampolles i factura fiscal.',
  alternates: { canonical: canonicalUrl('/empreses') },
  openGraph: {
    title: 'Empreses, bodes i celebracions · EL CERCLE',
    description:
      'Un detall memorable amb vi DO Terra Alta premiat, 9 etiquetes de Catalunya i contraetiqueta personalitzada.',
    url: canonicalUrl('/empreses'),
    locale: 'ca_ES',
    type: 'website',
    images: [`${SITE_URL}/og-el-cercle.jpg`],
  },
  robots: { index: true, follow: true },
};

export default function EmpresesPage() {
  return (
    <main
      className="elcercle-readable"
      style={{
        minHeight: '100vh',
        background: '#050505',
        color: '#e6e6e6',
        padding: '36px 18px 120px 18px',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      <div style={{ maxWidth: '880px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '26px' }}>
        <header style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <Link href="/" style={{ color: '#d4af37', textDecoration: 'none', fontSize: '13.5px', fontWeight: 700 }}>
            ← Tornar a la botiga
          </Link>
          <span style={{ fontSize: '12px', color: '#d4af37', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1.5px' }}>
            Empreses · Bodes · Celebracions · Associacions
          </span>
          <h1 style={{ fontFamily: 'serif', fontSize: 'clamp(28px, 5vw, 40px)', margin: 0, lineHeight: 1.2, color: '#ffffff' }}>
            Vi personalitzat per a grups i esdeveniments
          </h1>
          <p style={{ margin: 0, color: '#c4c4c4', fontSize: '16px', lineHeight: 1.65 }}>
            A partir de només <strong>6 ampolles</strong> (45,00 € + enviament), personalitzem la contraetiqueta amb el nom de la vostra empresa, parella, família o entitat i emetem <strong>factura amb NIF/CIF</strong> directament a la comanda.
          </p>
        </header>

        <section className="elcercle-compare-grid">
          <div style={{ background: '#0f0f0f', border: '1px solid #2b2b2b', borderRadius: '18px', padding: '20px' }}>
            <h2 style={{ fontFamily: 'serif', fontSize: '20px', color: '#d4af37', margin: '0 0 8px 0' }}>
              Empreses i lots de Nadal
            </h2>
            <p style={{ margin: 0, fontSize: '14.5px', color: '#cfcfcf', lineHeight: 1.6 }}>
              Sorprèn clients i equips amb una ampolla DO Terra Alta premiada, la dedicatòria de la marca a la contraetiqueta i el certificat PDF amb QR de Realitat Augmentada.
            </p>
          </div>
          <div style={{ background: '#0f0f0f', border: '1px solid #2b2b2b', borderRadius: '18px', padding: '20px' }}>
            <h2 style={{ fontFamily: 'serif', fontSize: '20px', color: '#d4af37', margin: '0 0 8px 0' }}>
              Bodes i aniversaris
            </h2>
            <p style={{ margin: 0, fontSize: '14.5px', color: '#cfcfcf', lineHeight: 1.6 }}>
              Un record amb gust i arrels per a celebracions familiars, bodes o sopars especials. Combina etiquetes del territori i vins blanc i negre en una sola comanda.
            </p>
          </div>
          <div style={{ background: '#0f0f0f', border: '1px solid #2b2b2b', borderRadius: '18px', padding: '20px' }}>
            <h2 style={{ fontFamily: 'serif', fontSize: '20px', color: '#d4af37', margin: '0 0 8px 0' }}>
              Restaurants i entitats
            </h2>
            <p style={{ margin: 0, fontSize: '14.5px', color: '#cfcfcf', lineHeight: 1.6 }}>
              Edicions numerades per a penyes, associacions culturals, esdeveniments locals o presentacions. Condicions directes per a comandes de gran volum.
            </p>
          </div>
          <div style={{ background: '#0f0f0f', border: '1px solid #2b2b2b', borderRadius: '18px', padding: '20px' }}>
            <h2 style={{ fontFamily: 'serif', fontSize: '20px', color: '#d4af37', margin: '0 0 8px 0' }}>
              Facturació senzilla
            </h2>
            <p style={{ margin: 0, fontSize: '14.5px', color: '#cfcfcf', lineHeight: 1.6 }}>
              Només cal marcar «Necessito factura amb dades fiscals» al pas 4 de la compra i indicar raó social i NIF/CIF. Rebràs la factura adjunta al correu.
            </p>
          </div>
        </section>

        <section
          style={{
            background: 'rgba(212, 175, 55, 0.10)',
            border: '1.5px solid #d4af37',
            borderRadius: '20px',
            padding: '26px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '14px',
          }}
        >
          <h2 style={{ fontFamily: 'serif', fontSize: '24px', margin: 0, color: '#ffffff' }}>
            Vols pressupost per a més de 24 ampolles?
          </h2>
          <p style={{ margin: 0, color: '#e5e5e5', fontSize: '15px', maxWidth: '600px', lineHeight: 1.6 }}>
            T&apos;atenem personalment al <strong>640 543 626</strong> (telèfon o WhatsApp) per coordinar quantitats, terminis de lliurament i personalització.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', justifyContent: 'center' }}>
            <a
              href="https://wa.me/34640543626?text=Hola%2C%20voldria%20informaci%C3%B3%20per%20a%20una%20comanda%20personalitzada%20d%27EL%20CERCLE"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: '48px',
                padding: '12px 26px',
                borderRadius: '999px',
                background: 'linear-gradient(145deg, #ffd966 0%, #d4af37 60%, #b8860b 100%)',
                color: '#111111',
                fontWeight: 900,
                fontSize: '14px',
                textDecoration: 'none',
                textTransform: 'uppercase',
              }}
            >
              Demanar pressupost per WhatsApp →
            </a>
            <Link
              href="/?pas=3"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: '48px',
                padding: '12px 24px',
                borderRadius: '999px',
                border: '1px solid #d4af37',
                color: '#d4af37',
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: '14px',
              }}
            >
              Fer comanda online (6+ ampolles)
            </Link>
          </div>
        </section>

        <SiteFooter />
      </div>
    </main>
  );
}
