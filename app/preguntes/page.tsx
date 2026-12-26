import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE_URL } from '../../lib/site-url';

export const metadata: Metadata = {
  title: 'Preguntes freqüents · EL CERCLE',
  description:
    "Resolem els dubtes sobre EL CERCLE: edició limitada de 500 ampolles, certificat d'autenticitat, numeració, realitat augmentada, pagament i enviament.",
  alternates: { canonical: `${SITE_URL}/preguntes` },
  openGraph: {
    title: 'Preguntes freqüents · EL CERCLE',
    description: 'Tot el que cal saber abans de fer teva una ampolla d’EL CERCLE.',
    url: `${SITE_URL}/preguntes`,
    locale: 'ca_ES',
    type: 'website',
    images: [`${SITE_URL}/og-el-cercle.jpg`],
  },
  robots: { index: true, follow: true },
};

interface Faq {
  question: string;
  answer: string;
}

const faqs: Faq[] = [
  {
    question: 'Què és EL CERCLE?',
    answer:
      'És una edició limitada i numerada de 500 ampolles de vi de la Terra Alta, creada per fer país. Cada ampolla és una peça única, amb el seu número de col·lecció. Quan s’esgota, s’inicia automàticament una nova tirada de 500 ampolles amb una numeració nova des de 001. A partir de 6 ampolles rebràs el certificat en PDF amb QR i personalització de la contraetiqueta.',
  },
  {
    question: 'Què rebo amb la compra?',
    answer:
      "A partir de la compra de 6 ampolles o més, el client rebrà per mail el CERTIFICAT OFICIAL DE PROPIETAT en PDF (amb el codi QR de l’experiència de REALITAT AUGMENTADA) i a més, personalitzem la contraetiqueta amb el nom que indiquis.",
  },
  {
    question: 'Com funciona la realitat augmentada?',
    answer:
      "No cal instal·lar res. Imprimeix el certificat que t'hem enviat per correu, escaneja amb la càmera del mòbil el codi QR que hi surt imprès i l'experiència s'obre directament al navegador. Funciona en iOS i Android.",
  },
  {
    question: 'Puc triar el número d’ampolla?',
    answer:
      "Els números s'assignen per ordre de compra i són correlatius dins de la tirada vigent de 500 ampolles. Quan s’esgota, s’inicia automàticament una nova tirada de 500 ampolles amb una numeració nova des de 001. Un cop emès, aquest número no es torna a utilitzar dins de la mateixa tirada.",
  },
  {
    question: 'Puc posar el meu nom a l’ampolla?',
    answer:
      "A partir de la compra de 6 ampolles o més, la contraetiqueta personalitzada porta el nom que indiquis en fer la comanda i rebràs per mail el CERTIFICAT OFICIAL DE PROPIETAT en PDF (amb el codi QR de l’experiència de REALITAT AUGMENTADA).",
  },
  {
    question: 'Quant costa i com es paga?',
    answer:
      "Cada ampolla costa 7,50 €. Les despeses d'enviament depenen del destí i de l'opció de transport que triïs: veuràs el preu exacte abans de confirmar la compra. El pagament amb targeta es fa de forma segura a través de Stripe. També pots consultar altres formes de pagament escrivint-nos al 640 543 626.",
  },
  {
    question: 'Feu enviaments a tota Espanya?',
    answer:
      "Sí, fem enviaments només a la Península. Per a qualsevol dubte, escriu-nos o truca'ns a l'atenció al client: 640 543 626.",
  },
  {
    question: 'Puc regalar-lo?',
    answer:
      "És un regal pensat per a això: una edició limitada, numerada i amb certificat. Pots posar el nom de qui ho rep a la contraetiqueta si demanes 6 ampolles o més, i fer que l'experiència sigui tota seva.",
  },
  {
    question: 'Què passa si exhaurim les 500 ampolles?',
    answer:
      'Quan s’esgota, s’inicia automàticament una nova tirada de 500 ampolles amb una numeració nova des de 001.',
  },
  {
    question: 'Com puc resoldre un dubte o una incidència?',
    answer:
      "Escriu-nos a joancarlesdisseny@hotmail.com. Atenció al client / WhatsApp: 640 543 626. Bizum (només pagaments): 640 543 624. Atendrem la teva consulta personalment.",
  },
];

const faqStructuredData = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faqs.map((faq) => ({
    '@type': 'Question',
    name: faq.question,
    acceptedAnswer: { '@type': 'Answer', text: faq.answer },
  })),
};

export default function PreguntesPage() {
  return (
    <main
      className="elcercle-readable"
      style={{
        minHeight: '100vh',
        background: '#050505',
        color: '#e6e6e6',
        padding: '40px 20px 130px 20px',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqStructuredData) }}
      />
      <div style={{ maxWidth: '820px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '28px' }}>
        <header style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <Link href="/" style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', textDecoration: 'none', color: '#d4af37', fontSize: '13px', fontWeight: 700 }}>
            ← Tornar a El Cercle
          </Link>
          <h1 style={{ fontFamily: 'serif', fontSize: '36px', margin: 0, lineHeight: 1.2 }}>
            Preguntes freqüents
          </h1>
          <p style={{ margin: 0, color: '#9a9a9a', fontSize: '15px', lineHeight: 1.6 }}>
            Tot el que cal saber abans de fer teva una ampolla d’EL CERCLE.
          </p>
        </header>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {faqs.map((faq) => (
            <section key={faq.question} style={{ borderBottom: '1px solid #262626', paddingBottom: '18px' }}>
              <h2 style={{ fontSize: '17px', margin: '0 0 8px 0', color: '#d4af37', lineHeight: 1.4 }}>
                {faq.question}
              </h2>
              <p style={{ margin: 0, color: '#c2c2c2', fontSize: '14.5px', lineHeight: 1.75 }}>
                {faq.answer}
              </p>
            </section>
          ))}
        </div>

        <p style={{ margin: '10px 0 0 0', color: '#9a9a9a', fontSize: '14px', lineHeight: 1.7 }}>
          Encara tens dubtes? Truca’ns o escriu-nos al{' '}
          <a href="tel:640543626" style={{ color: '#d4af37', textDecoration: 'none', fontWeight: 700 }}>
            640 543 626
          </a>
          .{' '}
          <Link href="/" style={{ color: '#d4af37', textDecoration: 'none', fontWeight: 700 }}>
            Tria les teves etiquetes aquí →
          </Link>
        </p>
      </div>
    </main>
  );
}
