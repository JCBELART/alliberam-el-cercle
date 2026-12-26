import type { Metadata } from 'next';
import { canonicalUrl } from '../../lib/site-url';

// Pàgina de confirmació posterior al pagament: mai ha de ser indexada ni
// competir amb la portada. robots.txt ja la bloqueja, però el meta noindex
// evita que s'indexi si algú l'enllaça des de fora.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  alternates: { canonical: canonicalUrl('/gracies') },
};

export default function GraciesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
