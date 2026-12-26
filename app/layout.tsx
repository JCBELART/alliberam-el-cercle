import type { Metadata } from 'next';
import EasyModeToggle from '../components/EasyModeToggle';
import GoogleAnalytics from '../components/GoogleAnalytics';
import HelpChat from '../components/HelpChat';
import MetaPixel from '../components/MetaPixel';
import StickyPinGuard from '../components/StickyPinGuard';
import { SITE_URL } from '../lib/site-url';
import './globals.css';

const DESCRIPTION =
  "El Cercle 2026: vi premiat de la DO Terra Alta en tirades numerades de 500 ampolles amb 9 etiquetes artístiques de Catalunya. Personalització gratuïta i certificat PDF amb QR a partir de 6 ampolles. Pagament segur amb targeta o Bizum.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "EL CERCLE · Vi Edició Limitada Numerada DO Terra Alta",
  description: DESCRIPTION,
  applicationName: "EL CERCLE",
  keywords: [
    'vi DO Terra Alta',
    'El Cercle',
    'vi edició limitada',
    'ampolla numerada',
    'vi personalitzat Catalunya',
    'regal vi personalitzat',
    'Garnatxa Blanca',
    'Garnatxa Negra',
    'vi Montserrat',
    'vi Costa Brava',
    'vi Girona',
    'vi Tarragona',
    'vi Lleida',
  ],
  alternates: { canonical: SITE_URL },
  openGraph: {
    type: 'website',
    locale: 'ca_ES',
    url: SITE_URL,
    siteName: "EL CERCLE",
    title: "EL CERCLE · Vi Edició Limitada Numerada DO Terra Alta",
    description: DESCRIPTION,
    images: [
      {
        url: `${SITE_URL}/og-el-cercle.jpg`,
        width: 1200,
        height: 630,
        alt: "El Cercle 2026 · Vi DO Terra Alta edició limitada numerada",
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: "EL CERCLE · Vi Edició Limitada Numerada DO Terra Alta",
    description: DESCRIPTION,
    images: [`${SITE_URL}/og-el-cercle.jpg`],
  },
  icons: {
    icon: [
      { url: '/favicon-32.png', type: 'image/png', sizes: '32x32' },
      { url: '/favicon-192.png', type: 'image/png', sizes: '192x192' },
      { url: '/favicon-512.png', type: 'image/png', sizes: '512x512' },
      { url: '/favicon.ico', sizes: 'any' },
    ],
    shortcut: ['/favicon.ico'],
    apple: [{ url: '/apple-touch-icon.png', type: 'image/png', sizes: '180x180' }],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
  formatDetection: { telephone: true, email: true, address: true },
};

const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: "EL CERCLE",
      url: SITE_URL,
      logo: `${SITE_URL}/LOGO_NEGRE.png`,
      email: 'joancarlesdisseny@hotmail.com',
      telephone: '+34640543626',
      address: {
        '@type': 'PostalAddress',
        streetAddress: 'Calle Moriles, 8 Casa 25',
        postalCode: '29740',
        addressLocality: 'Vélez-Málaga',
        addressRegion: 'Málaga',
        addressCountry: 'ES',
      },
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: SITE_URL,
      name: "EL CERCLE",
      inLanguage: 'ca',
      publisher: { '@id': `${SITE_URL}/#organization` },
    },
    {
      '@type': 'Product',
      '@id': `${SITE_URL}/#product`,
      name: 'Vi El Cercle 2026 · Edició Limitada Numerada',
      description:
        'Edició limitada i numerada de 500 ampolles. Etiqueta personalitzada amb el teu nom i certificat oficial de propietat.',
      image: [`${SITE_URL}/Botella_Fondo_Negro.jpg`],
      brand: { '@type': 'Brand', name: 'El Cercle' },
      category: 'Vi',
      offers: {
        '@type': 'Offer',
        url: SITE_URL,
        priceCurrency: 'EUR',
        price: '7.50',
        availability: 'https://schema.org/InStock',
        seller: { '@id': `${SITE_URL}/#organization` },
      },
    },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ca">
      <body className="bg-[#0a0a0a] text-[#e5e5e5] antialiased">
        {/* Aplica el "mode fàcil" abans del primer pintat perquè no es vegi
            cap salt de mida en carregar. Mai a /ar (experiència acceptada)
            ni a /admin. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(!/^\\/(ar|admin)(\\/|$)/.test(location.pathname)&&localStorage.getItem('elcercle_easy')==='1'){document.documentElement.classList.add('easy-mode')}}catch(e){}try{if(localStorage.getItem('elcercle_age')==='1'){document.documentElement.classList.add('age-ok')}var cc=localStorage.getItem('elcercle_cookies');if(cc==='1'||cc==='all'||cc==='necessary'){document.documentElement.classList.add('cookies-ok')}}catch(e){}",
          }}
        />
        <EasyModeToggle />
        <StickyPinGuard />
        <GoogleAnalytics />
        <MetaPixel />
        <HelpChat />
        {children}
        <script
          type="application/ld+json"
          // Dades estructurades per a cercadors (Product/Offer/Organization).
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
      </body>
    </html>
  );
}
