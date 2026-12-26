import type { Metadata } from 'next';
import { canonicalUrl } from '../../lib/site-url';

export const metadata: Metadata = {
  title: "Compartir per WhatsApp · EL CERCLE - \"EL CERCLE\"",
  description: "Genera el missatge amb l'enllaç de compra per enviar als teus contactes.",
  robots: { index: false, follow: false },
  alternates: { canonical: canonicalUrl('/compartir') },
};

export default function CompartirLayout({ children }: { children: React.ReactNode }) {
  return children;
}
