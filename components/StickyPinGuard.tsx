'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Xarxa de seguretat per als elements fixos de la cantonada (DUBTES + A+).
 *
 * En teoria `position: fixed` n'hi ha prou, però alguns navegadors (iOS Safari
 * 26, i alguns Chrome) desplacen aquests elements amb el contingut. Aquí ho
 * detectem en calent: si l'element es mou respecte de la seva posició esperada
 * mentre es fa scroll, el passem a posicionament absolut compensat amb
 * transform, que sempre queda clavat.
 *
 * En un navegador que funciona bé no s'activa mai: només mira i no toca res.
 */

const SELECTORS = ['.easy-toggle', '.dubtes-badge'];
const TOLERANCE_PX = 3;

type Guarded = {
  el: HTMLElement;
  baseTop: number;
  active: boolean;
};

export default function StickyPinGuard() {
  const pathname = usePathname() || '/';

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const plain = pathname.startsWith('/ar') || pathname.startsWith('/admin');
    if (plain) return;

    // Si el cercle i el A+ van en el flux de la pàgina (vegeu lib/pin.ts),
    // no hi ha res a clavar i el guardià no ha d'intervindre.
    if (document.querySelector('.easy-toggle-flow, .dubtes-badge-flow')) return;

    let guarded: Guarded[] = [];
    let frame = 0;
    let captured = false;

    const applyFallback = (item: Guarded) => {
      if (item.active) return;
      item.active = true;
      const { el, baseTop } = item;
      // Important: alguns blocs CSS porten `!important` (per exemple a
      // l'escriptori), i un estil en línia normal no el guanyaria.
      el.style.setProperty('position', 'absolute', 'important');
      el.style.setProperty('top', `${baseTop}px`, 'important');
      el.style.setProperty('transition', 'none', 'important');
      el.style.setProperty('will-change', 'transform', 'important');
      el.style.setProperty('transform', `translate3d(0, ${window.scrollY}px, 0)`, 'important');
    };

    const syncFallback = () => {
      if (!guarded.some((g) => g.active)) return;
      const y = window.scrollY;
      for (const item of guarded) {
        if (!item.active) continue;
        item.el.style.setProperty('transform', `translate3d(0, ${y}px, 0)`, 'important');
      }
    };

    const capture = () => {
      const found = SELECTORS.map((sel) => document.querySelector(sel) as HTMLElement | null)
        .filter((el): el is HTMLElement => !!el);
      if (!found.length) return false;
      guarded = found.map((el) => ({
        el,
        baseTop: Math.round(el.getBoundingClientRect().top),
        active: false,
      }));
      captured = true;
      return true;
    };

    const check = () => {
      frame = 0;
      if (!captured) {
        capture();
        return;
      }
      if (window.scrollY <= 0) {
        // A dalt de tot refresquem la referència: si la pàgina encara s'estava
        // pintant, la primera mesura pot haver quedat curta.
        for (const item of guarded) {
          if (!item.active) item.baseTop = Math.round(item.el.getBoundingClientRect().top);
        }
        syncFallback();
        return;
      }
      for (const item of guarded) {
        if (item.active || !item.el.isConnected) continue;
        const rect = item.el.getBoundingClientRect();
        const drift = Math.abs(rect.top - item.baseTop);
        if (drift > TOLERANCE_PX) {
          applyFallback(item);
        }
      }
      syncFallback();
    };

    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(check);
    };

    const onResize = () => {
      if (guarded.some((g) => g.active)) return;
      captured = false;
      onScroll();
    };

    const boot = window.setTimeout(() => {
      capture();
      onScroll();
    }, 600);

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    window.visualViewport?.addEventListener('scroll', onScroll, { passive: true });
    window.visualViewport?.addEventListener('resize', onScroll, { passive: true });

    return () => {
      window.clearTimeout(boot);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('scroll', onScroll);
      window.visualViewport?.removeEventListener('resize', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [pathname]);

  return null;
}
