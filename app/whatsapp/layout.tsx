import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: "Comprar · ALLIBERA'M - \"EL CERCLE\"",
  description:
    "Tria les teves etiquetes, indica quantes ampolles vols i envia la comanda per WhatsApp. Pagament en mà.",
  robots: { index: false, follow: false },
  openGraph: {
    title: "ALLIBERA'M - \"EL CERCLE\" · Edició limitada de 500 ampolles",
    description:
      "500 ampolles numerades amb el teu nom i el teu certificat. 7,50 € per ampolla + 5,50 € d'enviament. Pagament en mà.",
    url: 'https://www.alliberamelcercle.digital/whatsapp',
    siteName: "ALLIBERA'M - \"EL CERCLE\"",
    locale: 'ca_ES',
    type: 'website',
    images: [
      {
        url: 'https://www.alliberamelcercle.digital/og-el-cercle.jpg',
        width: 1200,
        height: 630,
        alt: "ALLIBERA'M - EL CERCLE",
      },
    ],
  },
};

export default function WhatsAppLayout({ children }: { children: React.ReactNode }) {
  return children;
}
