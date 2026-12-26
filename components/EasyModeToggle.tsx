'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { PINS_FOLLOW_SCROLL } from '../lib/pin';

/**
 * Botó de "mode fàcil" per a persones amb poca visió o presbícia.
 *
 * - Apuja tota la pàgina un 12 % (zoom) sense haver de tocar cap estil en línia.
 * - Els paràgrafs passen a minúscules; els títols i botons segueixen en
 *   majúscules perquè la identitat visual no canviï.
 * - Es recorda al navegador (localStorage) i s'aplica abans del primer pintat
 *   gràcies a l'script del layout, així no hi ha salt de mida.
 * - No apareix a /ar (experiència AR acceptada) ni a /admin.
 */

const EASY_MODE_KEY = 'elcercle_easy';

export default function EasyModeToggle() {
  const pathname = usePathname() || '/';

  // A la portada el botó segueix el mateix mode que el cercle DUBTES
  // (vegeu lib/pin.ts): o tots dos en el flux, o tots dos clavats.
  const inFlow = pathname === '/' && PINS_FOLLOW_SCROLL;
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false);

  const hidden = pathname.startsWith('/ar') || pathname.startsWith('/admin');

  useEffect(() => {
    try {
      setActive(window.localStorage.getItem(EASY_MODE_KEY) === '1');
    } catch {
      setActive(false);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    // A /ar i /admin no s'aplica mai: l'experiència AR està acceptada i no es
    // pot escalar, i el panell ha de veure's sempre a mida real.
    if (hidden) {
      root.classList.remove('easy-mode');
      return;
    }
    if (active) root.classList.add('easy-mode');
    else root.classList.remove('easy-mode');
  }, [active, hidden]);

  if (hidden || !ready) return null;

  const toggle = () => {
    const next = !active;
    setActive(next);
    try {
      window.localStorage.setItem(EASY_MODE_KEY, next ? '1' : '0');
    } catch {
      // almacenamiento no disponible: el canvi s'aplica igualment en aquesta visita
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      className={`easy-toggle${pathname === '/' ? ' easy-toggle-home' : ''}${inFlow ? ' easy-toggle-flow' : ''}`}
      aria-pressed={active}
      aria-label={
        active
          ? 'Tornar a la mida de lletra normal'
          : 'Veure la pàgina amb la lletra més gran'
      }
      title={
        active
          ? 'Tornar a la mida de lletra normal'
          : 'Veure la pàgina amb la lletra més gran'
      }
      style={{
        position: inFlow ? 'absolute' : 'fixed',
        top: inFlow ? 'auto' : '12px',
        right: inFlow ? 'auto' : '12px',
        // El mateix z-index que el cercle DUBTES: si anés per sota, el
        // contingut de la pàgina el taparia i semblaria que ha desaparegut.
        zIndex: 950,
        display: 'inline-flex',
        // Apilat a totes les mides i a totes les pàgines: el símbol a dalt i
        // l'etiqueta a baix, els dos centrats respecte de l'amplada del botó.
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '2px',
        minHeight: '44px',
        padding: '4px 4px',
        borderRadius: '14px',
        border: active ? '2px solid #d4af37' : '2px solid rgba(255,255,255,0.55)',
        background: active ? '#d4af37' : 'rgba(10,10,10,0.9)',
        color: active ? '#111111' : '#ffffff',
        fontSize: '14px',
        fontWeight: 800,
        letterSpacing: '1px',
        cursor: 'pointer',
        boxShadow: '0 6px 18px rgba(0,0,0,0.6)',
        textTransform: 'uppercase',
      }}
    >
      <span aria-hidden="true" style={{ fontSize: '17px', lineHeight: 1 }}>
        {active ? 'A−' : 'A+'}
      </span>
      <span className="easy-toggle-label">{active ? 'LLETRA NORMAL' : 'LLETRA GRAN'}</span>
    </button>
  );
}
