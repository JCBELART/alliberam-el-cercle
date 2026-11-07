import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: "Compartir per WhatsApp · ALLIBERA'M - \"EL CERCLE\"",
  description: "Genera el missatge amb l'enllaç de compra per enviar als teus contactes.",
  robots: { index: false, follow: false },
};

export default function CompartirLayout({ children }: { children: React.ReactNode }) {
  return children;
}
