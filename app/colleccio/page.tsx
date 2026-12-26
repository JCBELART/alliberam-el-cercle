import type { Metadata } from 'next';
import Link from 'next/link';
import { LABELS } from '../../lib/labels';
import { SITE_URL, canonicalUrl } from '../../lib/site-url';
import SiteFooter from '../../components/SiteFooter';

export const metadata: Metadata = {
  title: 'Col·lecció de 9 etiquetes de Catalunya · EL CERCLE',
  description:
    'Descobreix les 9 etiquetes artístiques d’El Cercle (Montserrat, Costa Brava, Girona, Seu Vella, Catedral de Tarragona, Manresa, Vic, Els Segadors i Timbaler del Bruc) amb vi DO Terra Alta premiat.',
  alternates: { canonical: canonicalUrl('/colleccio') },
  openGraph: {
    title: 'Col·lecció de 9 etiquetes · EL CERCLE',
    description:
      'Nou dissenys de col·lecció dedicats al territori català en Garnatxa Blanca i Garnatxa Negra de la DO Terra Alta.',
    url: canonicalUrl('/colleccio'),
    locale: 'ca_ES',
    type: 'website',
    images: [`${SITE_URL}/og-el-cercle.jpg`],
  },
  robots: { index: true, follow: true },
};

const LABEL_DESCRIPTIONS: Record<string, string> = {
  barcelona: 'Homenatge artístic a la muntanya icònica de Montserrat, símbol de Catalunya i punt de trobada.',
  girona: 'Llum mediterrània, cales i caràcter de la Costa Brava en una etiqueta pensada per regalar.',
  girona_ciutat: 'El perfil històric i les cases de l’Onyar de Girona retratats amb estil pictòric.',
  lleida: 'La silueta monumental de la Seu Vella dominant el cel de Ponent.',
  tarragona: 'Patrimoni i pedra daurada de la Catedral de Tarragona, ànima mediterrània.',
  manresa: 'El cor del Bages amb la seva llum pròpia i la tradició històrica de Manresa.',
  vic: 'Tradició, mercat i horitzó d’Osona en una edició especial de col·lecció.',
  segadors: 'Una peça amb força simbòlica inspirada en els paisatges i la memòria del Camp Català.',
  bruc: 'La llegenda del Timbaler del Bruc portada a una ampolla numerada irrepetible.',
};

const itemListStructuredData = {
  '@context': 'https://schema.org',
  '@type': 'ItemList',
  name: 'Col·lecció EL CERCLE · 9 etiquetes de Catalunya',
  itemListElement: LABELS.map((label, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name: `El Cercle · ${label.name} (${label.location})`,
    image: `${SITE_URL}${label.image}`,
    url: `${SITE_URL}/?etiqueta=${label.id}`,
  })),
};

export default function ColleccioPage() {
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
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListStructuredData) }}
      />
      <div style={{ maxWidth: '980px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '28px' }}>
        <header style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <Link href="/" style={{ color: '#d4af37', textDecoration: 'none', fontSize: '13.5px', fontWeight: 700 }}>
            ← Tornar a la botiga
          </Link>
          <h1 style={{ fontFamily: 'serif', fontSize: 'clamp(28px, 5vw, 40px)', margin: 0, lineHeight: 1.2, color: '#ffffff' }}>
            La col·lecció d&apos;El Cercle
          </h1>
          <p style={{ margin: 0, color: '#c4c4c4', fontSize: '16px', lineHeight: 1.6, maxWidth: '720px' }}>
            Nou etiquetes artístiques de llocs emblemàtics de Catalunya. Cada etiqueta està disponible en <strong>Vi Blanc (100% Garnatxa Blanca)</strong> o <strong>Vi Negre (100% Garnatxa Negra)</strong> de la DO Terra Alta per <strong>7,50 € / ampolla</strong> (IVA inclòs).
          </p>
        </header>

        <div className="elcercle-label-grid">
          {LABELS.map((label) => (
            <article
              key={label.id}
              style={{
                background: '#0f0f0f',
                border: '1px solid #2b2b2b',
                borderRadius: '20px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              <img
                src={label.image}
                alt={`Ampolla El Cercle · ${label.name} (${label.location})`}
                loading="lazy"
                style={{ width: '100%', height: '280px', objectFit: 'contain', borderRadius: '12px', background: '#050505' }}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1 }}>
                <span style={{ fontSize: '11.5px', color: '#d4af37', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px' }}>
                  {label.location}
                </span>
                <h2 style={{ fontFamily: 'serif', fontSize: '21px', margin: 0, color: '#ffffff' }}>
                  {label.name}
                </h2>
                <p style={{ margin: '4px 0 0 0', fontSize: '13.5px', color: '#c2c2c2', lineHeight: 1.55 }}>
                  {LABEL_DESCRIPTIONS[label.id] ?? 'Etiqueta artística de la col·lecció El Cercle.'}
                </p>
              </div>
              <Link
                href={`/?etiqueta=${label.id}`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minHeight: '44px',
                  borderRadius: '999px',
                  background: 'linear-gradient(145deg, #ffd966 0%, #d4af37 60%, #b8860b 100%)',
                  color: '#111111',
                  fontWeight: 800,
                  fontSize: '13px',
                  textDecoration: 'none',
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                }}
              >
                Triar aquesta etiqueta →
              </Link>
            </article>
          ))}
        </div>

        <section
          style={{
            background: 'rgba(212, 175, 55, 0.10)',
            border: '1px solid rgba(212, 175, 55, 0.5)',
            borderRadius: '20px',
            padding: '22px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <h2 style={{ fontFamily: 'serif', fontSize: '22px', margin: 0, color: '#d4af37' }}>
            Combina 6 ampolles o més i personalitza la contraetiqueta gratis
          </h2>
          <p style={{ margin: 0, color: '#e5e5e5', fontSize: '14.5px', maxWidth: '640px', lineHeight: 1.6 }}>
            Pots barrejar diferents etiquetes i combinar Garnatxa Blanca i Negra en una mateixa comanda. A partir de 6 ampolles rebràs el certificat PDF amb QR de Realitat Augmentada i la contraetiqueta amb el nom que vulguis.
          </p>
          <Link
            href="/?pas=3"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: '46px',
              padding: '10px 26px',
              borderRadius: '999px',
              border: '1px solid #d4af37',
              color: '#d4af37',
              textDecoration: 'none',
              fontWeight: 700,
              fontSize: '13.5px',
            }}
          >
            Anar al configurador de comandes →
          </Link>
        </section>

        <SiteFooter />
      </div>
    </main>
  );
}
