'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Meta (Facebook) Pixel, carregat NOMÉS després que el visitant accepti cookies.
 *
 * - L'ID ve de NEXT_PUBLIC_META_PIXEL_ID (valor públic, no és un secret).
 * - Si no hi ha ID, no carrega res.
 * - No es carrega a /ar ni a /admin (experiència i panell privat).
 * - Si el visitant tria "necessàries", no s'envia res a Meta.
 * - Escolta el banner per activar-se en quant s'accepta, sense recarregar.
 */

const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || '';

type FbqWindow = Window & {
  fbq?: (...args: unknown[]) => void;
  _fbq?: (...args: unknown[]) => void;
};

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

export default function MetaPixel() {
  const pathname = usePathname();
  const loadedRef = useRef(false);
  const lastPathRef = useRef<string | null>(null);

  useEffect(() => {
    if (!PIXEL_ID || isPrivatePath(pathname)) return;

    const load = () => {
      if (loadedRef.current || !hasAnalyticsConsent()) return;
      loadedRef.current = true;

      const w = window as FbqWindow;
      if (typeof w.fbq !== 'function') {
        const fbq = function (...args: unknown[]) {
          (fbq as unknown as { queue: unknown[][] }).queue.push(args);
        };
        (fbq as unknown as { queue: unknown[][] }).queue = [];
        (fbq as unknown as { loaded: boolean }).loaded = true;
        (fbq as unknown as { version: string }).version = '2.0';
        w.fbq = fbq;
        w._fbq = fbq;
      }

      w.fbq?.('init', PIXEL_ID);
      w.fbq?.('track', 'PageView');

      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      document.head.appendChild(script);
    };

    load();
    window.addEventListener('elcercle-cookies-choice', load);
    return () => window.removeEventListener('elcercle-cookies-choice', load);
  }, [pathname]);

  // El 'init' ja envia un PageView. Només cal avisar en canvis de ruta.
  useEffect(() => {
    if (!loadedRef.current || isPrivatePath(pathname)) return;
    if (lastPathRef.current === null) {
      lastPathRef.current = pathname;
      return;
    }
    if (lastPathRef.current === pathname) return;
    lastPathRef.current = pathname;
    (window as FbqWindow).fbq?.('track', 'PageView');
  }, [pathname]);

  return null;
}
