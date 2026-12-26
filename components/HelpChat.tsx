'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Chat d'ajuda per als clients de la web general (campanya NOUS CLIENTS).
 *
 * - Només respostes guiades en català: cap IA, cap clau API i cap dada personal.
 * - Sempre ofereix la opció de parlar amb una persona (640 543 626).
 * - No es mostra al canal WhatsApp (/whatsapp), on el client ja té contacte
 *   directe, ni a /ar ni a /admin. /compra i /comprar ja no són pàgines:
 *   redirigeixen a la web general i al WhatsApp respectivament.
 * - No carrega res de tercers i no interfereix amb el checkout.
 * - SENSE SCROLL: l'historial es limita a un sol intercanvi i el panell creix
 *   amb el contingut. No hi ha desplaçament vertical ni horitzontal.
 */

type ChatMessage = {
  id: number;
  from: 'bot' | 'user';
  text: string;
  href?: string;
  hrefLabel?: string;
  external?: boolean;
};

const CONTACT_PHONE = '640543626';

const GREETING: ChatMessage = {
  id: 0,
  from: 'bot',
  text: "Hola! 👋 Sóc l'ajudant d'EL CERCLE. Tria una pregunta i et responc al moment. Si ho prefereixes, parla directament amb nosaltres.",
};

type QuickAnswer = {
  label: string;
  question: string;
  answer: Omit<ChatMessage, 'id' | 'from'>;
};

const QUICK_ANSWERS: QuickAnswer[] = [
  {
    label: 'PREU I ENVIAMENT',
    question: 'Quant costa?',
    answer: {
      text: "Cada ampolla costa 7,50 €. A la nostra plataforma podràs triar el transport i el preu que prefereixis: veuràs les opcions disponibles amb els seus preus abans de confirmar la compra.",
      href: '/',
      hrefLabel: 'COMPRAR A LA WEB',
    },
  },
  {
    label: 'COM PUC COMPRAR?',
    question: 'Com puc comprar?',
    answer: {
      text: "A la nostra plataforma pots pagar amb targeta o Bizum de forma segura. Només cal que triïs les ampolles, les etiquetes i el transport que prefereixis, i confirmis la compra.",
      href: '/',
      hrefLabel: 'ANAR A LA COMPRA',
    },
  },
  {
    label: 'NOM PERSONALITZAT',
    question: 'Puc posar-hi el meu nom?',
    answer: {
      text: "Sí. A partir de 6 ampolles, la contraetiqueta es personalitza gratuïtament amb el nom que triïs. Cada tirada és limitada a 500 ampolles numerades.",
      href: '/',
      hrefLabel: 'TRIAR LES AMPOLLES',
    },
  },
  {
    label: 'CERTIFICAT I QR',
    question: 'Què és el certificat?',
    answer: {
      text: "Quan confirmem la comanda t'enviem per correu el certificat personal d'autenticitat en PDF, amb el número de col·lecció de cada ampolla. Imprimeix el certificat i escaneja amb la càmera del mòbil el QR que hi surt imprès: et portarà a una experiència única en realitat augmentada, creada per a la teva ampolla. No cal instal·lar res.",
    },
  },
  {
    label: 'LLIURAMENT',
    question: 'Quan rebré la comanda?',
    answer: {
      text: 'El lliurament depèn de l’opció que triïs en fer la comanda: pots rebre-la a casa o recollir-la al punt que tu ens indiquis. Un cop confirmada, t’informarem dels terminis (habitualment 3 a 7 dies laborables) i de com es farà el lliurament. Si tens qualsevol dubte, truca’ns.',
      href: `tel:${CONTACT_PHONE}`,
      hrefLabel: 'TRUCAR 640 543 626',
      external: true,
    },
  },
  {
    label: 'PARLAR AMB UNA PERSONA',
    question: 'Vull parlar amb una persona',
    answer: {
      text: "Sense problema: som nosaltres qui t'atenem un a un. Truca al 640 543 626 (contacte i consultes) o escriu-nos per WhatsApp.",
      href: `tel:${CONTACT_PHONE}`,
      hrefLabel: 'TRUCAR 640 543 626',
      external: true,
    },
  },
];

function isHiddenPath(pathname: string): boolean {
  return /^\/(ar|admin|whatsapp)(\/|$)/.test(pathname);
}

export default function HelpChat() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([GREETING]);
  const [question, setQuestion] = useState('');
  const [thinking, setThinking] = useState(false);
  const nextId = useRef(1);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // En canviar de pàgina es tanca, per no tapar cap formulari de compra.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  if (isHiddenPath(pathname)) return null;

  const ask = (item: QuickAnswer) => {
    // Un sol intercanvi a la vegada: així el panell mai creix prou per
    // necessitar desplaçament (scroll).
    setMessages([
      GREETING,
      { id: nextId.current++, from: 'user', text: item.question },
      { id: nextId.current++, from: 'bot', ...item.answer },
    ]);
  };

  // Pregunta lliure: només quan no coincideix amb les 6 respostes guiades.
  const askQuestion = async () => {
    const text = question.trim().slice(0, 300);
    if (!text || thinking) return;

    const userMessage: ChatMessage = {
      id: nextId.current++,
      from: 'user',
      text,
    };
    setQuestion('');
    setThinking(true);
    setMessages([GREETING, userMessage]);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text }),
      });
      const data = (await response.json()) as { answer?: unknown };
      const answer =
        typeof data.answer === 'string' && data.answer.trim()
          ? data.answer.trim()
          : 'No ho sé amb certesa. Truca al 640 543 626 i t’ho expliquem.';
      setMessages([
        GREETING,
        userMessage,
        { id: nextId.current++, from: 'bot', text: answer },
      ]);
    } catch {
      setMessages([
        GREETING,
        userMessage,
        {
          id: nextId.current++,
          from: 'bot',
          text: 'No ho sé amb certesa. Truca al 640 543 626 i t’ho expliquem.',
        },
      ]);
    } finally {
      setThinking(false);
    }
  };

  const linkAttrs = (message: ChatMessage) =>
    message.external
      ? { target: '_blank', rel: 'noopener noreferrer' }
      : {};

  return (
    // El botó flotant s'alinea amb el cercle de DUBTES i el botó A+ de la
    // franja negra dreta. La posició i la mida viuen a globals.css perquè
    // comparteixen la fórmula de centrat amb aquests dos elements.
    <div className="help-chat-float">
      {open && (
        <section
          role="dialog"
          aria-label="Ajuda d'EL CERCLE"
          style={{
            width: 'min(360px, calc(100vw - 32px))',
            maxWidth: '100%',
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            marginBottom: '12px',
            background: 'rgba(15, 15, 15, 0.97)',
            border: '1px solid rgba(212, 175, 55, 0.55)',
            borderRadius: '20px',
            boxShadow: '0 24px 60px rgba(0,0,0,0.85)',
            backdropFilter: 'blur(14px)',
          }}
        >
          <header
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              padding: '14px 16px',
              borderBottom: '1px solid rgba(255,255,255,0.12)',
            }}
          >
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', textAlign: 'center' }}>
              <strong style={{ color: '#d4af37', fontSize: '14px', letterSpacing: '1px' }}>
                AJUDA · EL CERCLE
              </strong>
              <span style={{ color: '#bfbfbf', fontSize: '11px' }}>
                RESPOSTES RÀPIDES EN CATALÀ
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tancar l'ajuda"
              style={{
                background: 'transparent',
                border: '1px solid rgba(255,255,255,0.35)',
                borderRadius: '10px',
                color: '#ffffff',
                width: '34px',
                height: '34px',
                fontSize: '18px',
                lineHeight: 1,
                cursor: 'pointer',
              }}
            >
              ×
            </button>
          </header>

          <div
            style={{
              padding: '14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            {messages.map((message) => (
              <div
                key={message.id}
                style={{
                  alignSelf: 'stretch',
                  width: '100%',
                  maxWidth: '100%',
                  boxSizing: 'border-box',
                  overflowWrap: 'anywhere',
                  wordBreak: 'break-word',
                  background: message.from === 'bot' ? '#232323' : '#3a2f10',
                  border: `1px solid ${message.from === 'bot' ? 'rgba(255,255,255,0.12)' : 'rgba(212,175,55,0.5)'}`,
                  borderRadius: '14px',
                  padding: '10px 12px',
                  color: '#f2f2f2',
                  fontSize: '13px',
                  lineHeight: 1.5,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                }}
              >
                <span>{message.text}</span>
                {message.href && message.hrefLabel && (
                  <a
                    href={message.href}
                    {...linkAttrs(message)}
                    style={{
                      display: 'block',
                      width: '100%',
                      maxWidth: '100%',
                      marginTop: '9px',
                      textAlign: 'center',
                      color: '#d4af37',
                      fontWeight: 700,
                      fontSize: '16px',
                      letterSpacing: '0.5px',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {message.hrefLabel} →
                  </a>
                )}
              </div>
            ))}
          </div>

          <div
            style={{
              borderTop: '1px solid rgba(255,255,255,0.12)',
              padding: '12px',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            {QUICK_ANSWERS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => ask(item)}
                style={{
                  flex: '1 1 46%',
                  minWidth: 0,
                  minHeight: '40px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  padding: '8px 10px',
                  borderRadius: '12px',
                  border: '1px solid rgba(212,175,55,0.55)',
                  background: 'rgba(212,175,55,0.08)',
                  color: '#f5e7bd',
                  fontSize: '11px',
                  fontWeight: 700,
                  letterSpacing: '0.4px',
                  cursor: 'pointer',
                  overflowWrap: 'anywhere',
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div
            style={{
              borderTop: '1px solid rgba(255,255,255,0.12)',
              padding: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <input
              type="text"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void askQuestion();
              }}
              maxLength={300}
              placeholder="Escriu la teva pregunta..."
              aria-label="Escriu la teva pregunta"
              style={{
                flex: 1,
                minWidth: 0,
                boxSizing: 'border-box',
                height: '40px',
                padding: '0 10px',
                textAlign: 'center',
                borderRadius: '12px',
                border: '1px solid rgba(255,255,255,0.25)',
                background: 'rgba(255,255,255,0.06)',
                color: '#ffffff',
                fontSize: '16px',
              }}
            />
            <button
              type="button"
              onClick={() => void askQuestion()}
              disabled={thinking || question.trim().length < 3}
              style={{
                flex: '0 0 auto',
                height: '40px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                padding: '0 12px',
                borderRadius: '12px',
                border: '1px solid #d4af37',
                background: '#d4af37',
                color: '#111111',
                fontSize: '11px',
                fontWeight: 900,
                letterSpacing: '0.4px',
                cursor: thinking ? 'wait' : 'pointer',
                opacity: thinking || question.trim().length < 3 ? 0.55 : 1,
              }}
            >
              {thinking ? '...' : 'PREGUNTA'}
            </button>
          </div>
        </section>
      )}

      <button
        type="button"
        className="help-chat-button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={open ? "Tancar l'ajuda" : "Obrir l'ajuda d'EL CERCLE"}
        style={{
          display: 'inline-flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '2px',
          border: '2px solid #111111',
          background: 'linear-gradient(145deg, #ffd700, #d4af37 60%, #b8860b)',
          color: '#111111',
          cursor: 'pointer',
          boxShadow: '0 10px 26px rgba(0,0,0,0.8)',
          textAlign: 'center',
        }}
      >
        <span aria-hidden="true" className="help-chat-icon">
          {open ? '×' : '💬'}
        </span>
        <span className="help-chat-label">{open ? 'TANCA' : 'AJUDA'}</span>
      </button>
    </div>
  );
}
