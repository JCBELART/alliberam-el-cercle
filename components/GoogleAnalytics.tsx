'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Google Analytics 4, carregat NOMÉS després que el visitant accepti cookies.
 *
 * - No es carrega a /ar ni a /admin (experiència i panell privat).
 * - Si el visitant tria "necessàries", no es carrega res.
 * - Quan accepta més tard des del banner, escolta l'esdeveniment i s'activa
 *   sense necessitat de recarregar la pàgina.
 */

const GA_MEASUREMENT_ID =
  process.env.NEXT_PUBLIC_GA_ID || 'G-0HQGCD4WH2';

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag: (...args: unknown[]) => void;
  }
}

function isPrivatePath(pathname: string): boolean {
  return /^\/(ar|admin)(\/|$)/.test(pathname);
}

function hasAnalyticsConsent(): boolean {
  try {
    const choice = window.localStorage.getItem('elcercle_cookies');
    // '1' és el valor antic; 'all' és el que desa el banner actual.
    return choice === 'all' || choice === '1';
  } catch {
    return false;
  }
}

export default function GoogleAnalytics() {
  const pathname = usePathname();
  const loadedRef = useRef(false);
  const lastPathRef = useRef<string | null>(null);

  useEffect(() => {
    if (isPrivatePath(pathname)) return;

    const load = () => {
      if (loadedRef.current || !hasAnalyticsConsent()) return;
      loadedRef.current = true;

      window.dataLayer = window.dataLayer || [];
      window.gtag = function gtag() {
        window.dataLayer.push(arguments);
      };
      window.gtag('js', new Date());
      window.gtag('config', GA_MEASUREMENT_ID);

      const script = document.createElement('script');
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
      document.head.appendChild(script);
    };

    load();
    window.addEventListener('elcercle-cookies-choice', load);
    return () => window.removeEventListener('elcercle-cookies-choice', load);
  }, [pathname]);

  // El config inicial ja envia un page_view. Només cal avisar en canvis de ruta.
  useEffect(() => {
    if (!loadedRef.current || isPrivatePath(pathname)) return;
    if (lastPathRef.current === null) {
      lastPathRef.current = pathname;
      return;
    }
    if (lastPathRef.current === pathname) return;
    lastPathRef.current = pathname;
    window.gtag('config', GA_MEASUREMENT_ID, { page_path: pathname });
  }, [pathname]);

  return null;
}
