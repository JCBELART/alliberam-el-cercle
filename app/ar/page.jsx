'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import ARExperience from '../../components/ARExperience';
import CameraAR from '../../components/CameraAR';
import { getLabel } from '../../lib/labels';

const GOLD = '#d4af37';
const MODEL_PATH = '/models/ampolla_cercle.glb';
const AUDIO_URL = '/audio/veu_off_cercle.mp3';
const POSTER_URL = '/Botella_Fondo_Negro.jpg';

// En previews con Deployment Protection, el token viaja en la URL para que
// el GLB se pueda descargar tambiÃƒÂ©n con el token de bypass.
function protectionSuffix() {
  if (typeof window === 'undefined') return '';
  const token = new URLSearchParams(window.location.search).get('x-vercel-protection-bypass');
  return token ? `?x-vercel-protection-bypass=${encodeURIComponent(token)}` : '';
}

const MODEL_URL = `${MODEL_PATH}${protectionSuffix()}`;

const shareBody =
  "Celebrant el Nadal amb l'ediciÃƒÂ³ limitada d'EL CERCLE Ã¢â‚¬â€œ El Cercle! Ã°Å¸ÂÂ·Ã¢Å“Â¨ La meva ampolla personalitzada ja ÃƒÂ©s a casa.";

const shareHashtags =
  '#ElCercle #ElCercleVi #ViCatalÃƒÂ  #TerraAlta #Garnatxa #Nadal2026 #EdiciÃƒÂ³Limitada #WebAR #PatrimoniCatalÃƒÂ ';

// Tot el text en majÃƒÂºscules menys els hashtags.
const shareText = `${shareBody.toUpperCase()}\n\n${shareHashtags}`;

const page = {
  position: 'fixed',
  inset: 0,
  overflow: 'hidden',
  background: 'radial-gradient(circle at 50% 20%, #171307 0%, #0a0a0a 55%, #000000 100%)',
  color: '#f5f5f5',
  fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif',
};

const centered = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: '100%',
  padding: '24px 18px',
};

const card = {
  width: '100%',
  maxWidth: '520px',
  padding: '36px 28px',
  borderRadius: '28px',
  border: '1px solid rgba(212, 175, 55, 0.28)',
  background: 'rgba(20, 20, 20, 0.88)',
  boxShadow: '0 30px 70px rgba(0, 0, 0, 0.6)',
  textAlign: 'center',
};

const badge = {
  display: 'inline-block',
  padding: '6px 14px',
  marginBottom: '18px',
  borderRadius: '999px',
  border: '1px solid rgba(212, 175, 55, 0.28)',
  background: 'rgba(212, 175, 55, 0.1)',
  color: GOLD,
  fontSize: '11px',
  fontWeight: 700,
  letterSpacing: '2px',
  textTransform: 'uppercase',
};

const title = {
  margin: '0 0 12px 0',
  fontFamily: 'Georgia, "Times New Roman", serif',
  fontSize: '34px',
  lineHeight: 1.15,
  fontWeight: 400,
  color: GOLD,
};

const paragraph = {
  margin: '0 0 26px 0',
  color: '#bfbfbf',
  fontSize: '14px',
  lineHeight: 1.75,
};

const primaryButton = {
  width: '100%',
  minHeight: '56px',
  padding: '16px 24px',
  borderRadius: '16px',
  border: 'none',
  background: 'linear-gradient(135deg, #d4af37, #b8860b)',
  color: '#111111',
  fontSize: '14px',
  fontWeight: 800,
  letterSpacing: '1px',
  textTransform: 'uppercase',
  cursor: 'pointer',
  boxShadow: '0 14px 30px rgba(212, 175, 55, 0.22)',
};

const pill = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '8px',
  minHeight: '38px',
  padding: '8px 16px',
  borderRadius: '999px',
  border: '1px solid rgba(255, 255, 255, 0.12)',
  background: 'rgba(0, 0, 0, 0.62)',
  color: '#e9e9e9',
  fontSize: '12px',
  letterSpacing: '1.5px',
  textTransform: 'uppercase',
  cursor: 'pointer',
};

const topBar = {
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  zIndex: 20,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '12px',
  padding: '18px',
  pointerEvents: 'none',
};

const captureBar = {
  position: 'absolute',
  left: 0,
  right: 0,
  bottom: '30px',
  zIndex: 20,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: '14px',
  padding: '0 18px',
  pointerEvents: 'none',
};

const modal = {
  position: 'fixed',
  inset: 0,
  zIndex: 50,
  display: 'flex',
  alignItems: 'flex-end',
  justifyContent: 'center',
  padding: '18px',
  background: 'rgba(0, 0, 0, 0.86)',
  backdropFilter: 'blur(14px)',
};

export default function ExperienceARPage() {
  const [arStarted, setArStarted] = useState(false);
  const [capturedImage, setCapturedImage] = useState(null);
  const [bottle, setBottle] = useState(null);
  const [modelState, setModelState] = useState('checking');
  const [audioReady, setAudioReady] = useState(false);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [webxrSupported, setWebxrSupported] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const audioRef = useRef(null);
  const streamRef = useRef(null);

  // Callback estable: si cambia en cada render, el efecte de CameraAR es reinicia.
  const handleCameraError = useCallback(() => {}, []);

  useEffect(() => {
    setIsAndroid(/Android/i.test(navigator.userAgent || ''));
    const xr = navigator.xr;
    if (xr?.isSessionSupported) {
      xr.isSessionSupported('immersive-ar').then((v) => setWebxrSupported(Boolean(v))).catch(() => {});
    }
  }, []);

  // Comprueba si el modelo 3D y el audio ya estÃƒÂ¡n instalados en /public.
  useEffect(() => {
    let cancelled = false;

    Promise.all([
      fetch(MODEL_URL, { method: 'HEAD', cache: 'no-store' })
        .then((response) => (response.ok ? 'ready' : 'fallback'))
        .catch(() => 'fallback'),
      fetch(AUDIO_URL, { method: 'HEAD', cache: 'no-store' })
        .then((response) => response.ok)
        .catch(() => false),
    ]).then(([model, audio]) => {
      if (cancelled) return;
      setModelState(model);
      setAudioReady(audio);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Si el QR trae el token de la botella, mostramos sus datos.
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const token = new URLSearchParams(window.location.search).get('token');
    if (!token) return;

    let cancelled = false;
    fetch(`/api/experience?token=${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!cancelled && data?.success && data.bottle) setBottle(data.bottle);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  // En AR el fons ha de ser transparent perquÃƒÂ¨ es veu la cÃƒÂ mera real de la
  // habitaciÃƒÂ³. Sense aixÃƒÂ² es veu el degradat negre creat en 3D.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.body.style.background = arStarted ? 'transparent' : '#000000';
    document.documentElement.style.background = arStarted ? 'transparent' : '#000000';
    return () => {
      document.body.style.background = '#000000';
      document.documentElement.style.background = '#000000';
    };
  }, [arStarted]);

  // Demanem la cÃƒÂ mera DINS del clic: iOS/Safari nomÃƒÂ©s la deixa obrir amb un
  // gest real de l'usuari. El stream es passa a CameraAR perquÃƒÂ¨ no en demani un altre.
  const handleStartAR = async () => {
    // iOS exigeix que el permÃƒÂ­s del giroscopi es demani dins d'un clic real.
    try {
      const DOE = typeof window !== 'undefined' ? window.DeviceOrientationEvent : null;
      if (DOE && typeof DOE.requestPermission === 'function') {
        DOE.requestPermission().catch(() => {});
      }
    } catch {
      /* ignore */
    }

    try {
      if (!streamRef.current && navigator.mediaDevices?.getUserMedia) {
        streamRef.current = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            // Igual que CameraAR: resoluciÃƒÂ³ de sempre perquÃƒÂ¨ el visor no canviÃƒÂ¯.
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        });
      }
    } catch (error) {
      // Si falla (permÃƒÂ­s denegat, etc.) CameraAR ho tornarÃƒÂ  a provar i mostrarÃƒÂ  l'avÃƒÂ­s.
      console.warn('No sÃ¢â‚¬â„¢ha pogut obrir la cÃƒÂ mera en el clic:', error);
      streamRef.current = null;
    }

    setArStarted(true);
  };

  // La veu en off + mÃƒÂºsica sona quan l'ampolla apareix al terra (primer toc),
  // no en obrir la cÃƒÂ mera. El toc ÃƒÂ©s un gest d'usuari, aixÃƒÂ­ que el navegador
  // deixa reproduir l'ÃƒÂ udio.
  const handleBottlePlaced = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.currentTime = 0;
      audio.play().catch(() => {
        // Si el navegador ho bloqueja, no trenquem l'experiÃƒÂ¨ncia.
      });
    } catch {
      /* ignore */
    }
  }, []);

  const handleExitAR = () => {
    setArStarted(false);
    setCapturedImage(null);
    // Aturem la veu en off si encara estava sonant.
    try {
      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
      }
    } catch {
      /* ignore */
    }
    try {
      streamRef.current?.getTracks().forEach((track) => track.stop());
    } catch {
      /* ignore */
    }
    streamRef.current = null;
  };

  const handleCapturePhoto = () => {
    // ComposiciÃƒÂ³: vÃƒÂ­deo real de la cÃƒÂ mera (fons) + canvas 3D transparent (ampolla).
    const video = document.getElementById('cam-video');
    const arCanvas = document.getElementById('ar-canvas');

    const cssW = window.innerWidth || 390;
    const cssH = window.innerHeight || 844;

    // Important per a la NITIDESA: capturem a la resoluciÃƒÂ³ real de la cÃƒÂ mera i
    // no a la mida de la pantalla. Mantenim la proporciÃƒÂ³ que veu l'usuari, perÃƒÂ²
    // el costat llarg surt de la mida nativa del vÃƒÂ­deo (o com a mÃƒÂ­nim el doble
    // de la mida en pantalla). Abans es capturava a ~390x844 px i eixia borrÃƒÂ³s.
    const vw = video?.videoWidth || 0;
    const vh = video?.videoHeight || 0;
    const srcLong = Math.max(vw, vh);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    let long = Math.max(srcLong, Math.round(Math.max(cssW, cssH) * Math.min(dpr, 2)));
    // Ni per sota de 1280 px (perdria detall) ni per sobre de 2600 (PNG enorme).
    long = Math.min(Math.max(long, 1280), 2600);

    const portrait = cssH >= cssW;
    const canvas = document.createElement('canvas');
    if (portrait) {
      canvas.height = long;
      canvas.width = Math.round(long * (cssW / cssH));
    } else {
      canvas.width = long;
      canvas.height = Math.round(long * (cssH / cssW));
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Escala respecte la mida en pantalla: aixÃƒÂ­ la marca d'aigua queda
    // exactament igual de gran que la que veu l'usuari (nomÃƒÂ©s canvia la
    // resoluciÃƒÂ³, no les proporcions).
    const k = canvas.width / cssW;

    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (video && video.videoWidth > 0) {
      try {
        const ratio = Math.max(
          canvas.width / video.videoWidth,
          canvas.height / video.videoHeight
        );
        const width = video.videoWidth * ratio;
        const height = video.videoHeight * ratio;
        ctx.drawImage(
          video,
          (canvas.width - width) / 2,
          (canvas.height - height) / 2,
          width,
          height
        );
      } catch {
        // Si la cÃƒÂ¡mara no permite captura, dejamos el fondo oscuro.
      }
    }

    if (arCanvas && arCanvas.width > 0) {
      try {
        ctx.drawImage(arCanvas, 0, 0, canvas.width, canvas.height);
      } catch {
        // El canvas 3D podrÃƒÂ­a no permitir lectura en algunos navegadores.
      }
    }

    // Marca de agua: recuadro centrado y textos centrados dentro del recuadro.
    // Se coloca en la zona alta del tercio inferior para que el pie de foto de
    // WhatsApp no la tape al compartir la imagen. Todo va escalado con k para
    // que mantenga el mismo tamaÃƒÂ±o visual que en pantalla.
    // Ajuste pedido: un 10% de la altura mÃƒÂ¡s abajo (margen inferior 17% -> 7%).
    const boxW = Math.min(340 * k, canvas.width - 48 * k);
    const boxH = 74 * k;
    const boxX = (canvas.width - boxW) / 2;
    const boxY = Math.max(
      24 * k,
      Math.round(canvas.height - boxH - canvas.height * 0.07)
    );

    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 14 * k);
      ctx.fill();
    } else {
      ctx.fillRect(boxX, boxY, boxW, boxH);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = '#f59e0b';
    ctx.font = `bold ${Math.round(16 * k)}px sans-serif`;
    ctx.fillText("EL CERCLE Ã‚Â· EL CERCLE", canvas.width / 2, boxY + 26 * k);

    ctx.fillStyle = '#ffffff';
    ctx.font = `${Math.round(13 * k)}px sans-serif`;
    ctx.fillText('alliberamelcercle.digital', canvas.width / 2, boxY + 50 * k);

    ctx.textAlign = 'start';
    ctx.textBaseline = 'alphabetic';

    // JPEG a qualitat alta en lloc de PNG: WhatsApp recomprimeix igualment les
    // imatges, i un JPEG ben resolt passat pel seu compressor queda molt mÃƒÂ©s
    // nÃƒÂ­tid que un PNG gran reconvertit (que acaba amb artefactes i mÃƒÂ©s pÃƒÂ¨rdua).
    setCapturedImage(canvas.toDataURL('image/jpeg', 0.95));
  };

  // Comparteix la FOTO capturada juntament amb el text i els hashtags (un sol
  // bloc) fent servir el full natiu del mÃƒÂ²bil. Si el navegador no ho permet,
  // descarrega la imatge i obre WhatsApp/Telegram amb el text.
  const shareToSocial = async (platform) => {
    const encodedText = encodeURIComponent(shareText);

    if (capturedImage && typeof navigator !== 'undefined' && navigator.share) {
      try {
        const blob = await (await fetch(capturedImage)).blob();
        const file = new File([blob], 'el-cercle-ar.jpg', { type: 'image/jpeg' });
        const canShareFiles = navigator.canShare?.({ files: [file] });
        if (canShareFiles) {
          await navigator.share({ files: [file], text: shareText });
          return;
        }
      } catch (error) {
        if (error?.name === 'AbortError') return;
      }
    }

    // Fallback: baixa la foto perquÃƒÂ¨ es pugui adjuntar i obre l'app amb el text.
    if (capturedImage) {
      const link = document.createElement('a');
      link.href = capturedImage;
      link.download = 'el-cercle-ar.jpg';
      document.body.appendChild(link);
      link.click();
      link.remove();
    }

    if (platform === 'whatsapp') {
      window.open(`https://api.whatsapp.com/send?text=${encodedText}`, '_blank', 'noopener');
    } else if (platform === 'telegram') {
      window.open(
        `https://t.me/share/url?url=${encodeURIComponent('https://alliberamelcercle.digital')}&text=${encodedText}`,
        '_blank',
        'noopener'
      );
    }
  };

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      alert('Text i hashtags copiats al porta-retalls.');
    } catch {
      alert('No sÃ¢â‚¬â„¢ha pogut copiar automÃƒÂ ticament. Selecciona el text manualment.');
    }
  };

  const bottleLabel = bottle
    ? `Núm. ${String(bottle.serial).padStart(3, '0')} · ${bottle.labelName} · ${bottle.wineType === 'NEGRE' ? 'NEGRE' : 'BLANC'}`
    : 'Edició limitada · 500 ampolles';

  return (
    <main
      style={{
        ...page,
        // En AR el fons ha de ser transparent perquÃƒÂ¨ es veu la cÃƒÂ mera real de la
        // habitaciÃƒÂ³. Sense aixÃƒÂ² es veu el degradat negre creat en 3D.
        background: arStarted ? 'transparent' : page.background,
      }}
    >
      {/* Veu en off + mÃƒÂºsica. Sempre present perquÃƒÂ¨ soni de seguida en el primer
          toc al terra (l'audioReady nomÃƒÂ©s ajusta la precÃƒÂ rrega). */}
      <audio
        ref={audioRef}
        src={AUDIO_URL}
        preload={audioReady ? 'auto' : 'metadata'}
        playsInline
        onPlay={() => setIsAudioPlaying(true)}
        onPause={() => setIsAudioPlaying(false)}
        onEnded={() => setIsAudioPlaying(false)}
      />
      {!arStarted ? (
        <div style={centered}>
          <div style={card}>
            <span style={badge}>Experiència WebAR exclusiva</span>

            <h1 style={title}>EL CERCLE</h1>

            <p style={paragraph}>
              Col·loca la teva ampolla commemorativa de col·lecció en Realitat Augmentada
              i immortalitza el moment amb una foto.
            </p>

            <p
              style={{
                ...paragraph,
                color: '#8f8f8f',
                fontSize: '12.5px',
                textWrap: 'balance',
              }}
            >
              Quan s&apos;obri la càmera, apunta a una zona lliure del terra i toca la
              pantalla.
              <br />I veuràs com apareix la teva ampolla allà on has tocat, girant sobre
              si mateixa.
            </p>

            <p
              style={{
                margin: '0 0 24px 0',
                color: GOLD,
                fontSize: '12px',
                letterSpacing: '2px',
                textTransform: 'uppercase',
              }}
            >
              {bottleLabel}
            </p>

            <button type="button" onClick={handleStartAR} style={primaryButton}>
              Iniciar experiència AR
            </button>

            <p style={{ margin: '18px 0 0 0', color: '#7d7d7d', fontSize: '12px', lineHeight: 1.6 }}>
              Consum responsable. Venda exclusiva a majors de 18 anys.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div style={{ position: 'absolute', inset: 0, zIndex: 0 }}>
            {(modelState === 'ready' || isAndroid) ? (
              <CameraAR
                modelUrl={MODEL_URL}
                initialStream={streamRef.current}
                onCameraError={handleCameraError}
                onFirstPlace={handleBottlePlaced}
                isAudioPlaying={isAudioPlaying}
              />
            ) : (
              <div
                style={{
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '84px 18px 120px 18px',
                  overflowY: 'auto',
                }}
              >
                <div style={{ width: '100%', maxWidth: '560px' }}>
                  <ARExperience
                    labelImage={(bottle && getLabel(bottle.labelId)?.image) || POSTER_URL}
                    labelName={bottle?.labelName ?? 'El Cercle'}
                    serial={bottle?.serial ?? 1}
                    wineType={bottle?.wineType ?? 'NEGRE'}
                    isAudioPlaying={isAudioPlaying}
                    onFirstPlace={handleBottlePlaced}
                  />
                </div>
              </div>
            )}
          </div>

          <div style={topBar}>
            <span style={{ ...pill, pointerEvents: 'auto', background: 'transparent', border: 'none', padding: '4px 10px', display: 'inline-flex', alignItems: 'center' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/LOGO_NEGRE.png"
                alt="EL CERCLE · El Cercle"
                style={{ width: 44, height: 44, objectFit: 'contain', display: 'block' }}
              />
            </span>

            <button
              type="button"
              onClick={handleExitAR}
              style={{ ...pill, pointerEvents: 'auto' }}
            >
              Sortir
            </button>
          </div>
          {modelState === 'ready' && !capturedImage ? (
            <div style={captureBar}>
              <p
                style={{
                  margin: 0,
                  color: '#f5f5f5',
                  fontSize: 15,
                  fontWeight: 800,
                  letterSpacing: 1,
                  textAlign: 'center',
                  textTransform: 'uppercase',
                  textShadow: '0 2px 12px rgba(0,0,0,0.9)',
                }}
              >
                FES CLIC A QUALSEVOL LLOC DEL TERRA DE L&apos;ESTANCIA
              </p>
              <button
                type="button"
                onClick={handleCapturePhoto}
                style={{
                  ...primaryButton,
                  width: 'auto',
                  minWidth: '260px',
                  borderRadius: '999px',
                  pointerEvents: 'auto',
                }}
              >
                Fer foto amb l&apos;ampolla
              </button>
            </div>
          ) : null}

          {capturedImage ? (
            <div style={modal}>
              <div
                style={{
                  width: '100%',
                  maxWidth: '440px',
                  padding: '26px',
                  borderRadius: '26px',
                  border: '1px solid rgba(212, 175, 55, 0.3)',
                  background: '#181818',
                  boxShadow: '0 30px 70px rgba(0, 0, 0, 0.65)',
                  textAlign: 'center',
                }}
              >
                <h2
                  style={{
                    margin: '0 0 6px 0',
                    fontFamily: 'Georgia, "Times New Roman", serif',
                    fontSize: '24px',
                    fontWeight: 400,
                    color: GOLD,
                  }}
                >
                  Foto capturada!
                </h2>
                <p style={{ margin: '0 0 18px 0', color: '#9a9a9a', fontSize: '12px', lineHeight: 1.6 }}>
                  La teva ampolla i la marca d&apos;aigua ja formen part del record.
                </p>

                <div
                  style={{
                    margin: '0 auto 18px auto',
                    width: '176px',
                    borderRadius: '18px',
                    overflow: 'hidden',
                    border: '1px solid rgba(255, 255, 255, 0.12)',
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={capturedImage} alt="Captura en realitat augmentada" style={{ display: 'block', width: '100%' }} />
                </div>

                <div style={{ display: 'grid', gap: '10px' }}>
                  <a
                    href={capturedImage}
                    download="el-cercle-ar.png"
                    style={{
                      ...primaryButton,
                      display: 'block',
                      textDecoration: 'none',
                      minHeight: '48px',
                      padding: '13px 18px',
                    }}
                  >
                    Descarregar foto
                  </a>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <button
                      type="button"
                      onClick={() => shareToSocial('whatsapp')}
                      style={{
                        minHeight: '46px',
                        borderRadius: '14px',
                        border: 'none',
                        background: '#128c4a',
                        color: '#ffffff',
                        fontWeight: 700,
                        fontSize: '13px',
                        cursor: 'pointer',
                      }}
                    >
                      WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={() => shareToSocial('telegram')}
                      style={{
                        minHeight: '46px',
                        borderRadius: '14px',
                        border: '1px solid #2f6f9f',
                        background: '#1f4f72',
                        color: '#ffffff',
                        fontWeight: 700,
                        fontSize: '13px',
                        cursor: 'pointer',
                      }}
                    >
                      Telegram
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={copyToClipboard}
                    style={{
                      minHeight: '46px',
                      borderRadius: '14px',
                      border: '1px solid #333333',
                      background: '#242424',
                      color: '#e5e5e5',
                      fontWeight: 700,
                      fontSize: '13px',
                      cursor: 'pointer',
                    }}
                  >
                    Copiar text i hashtags
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setCapturedImage(null)}
                  style={{
                    marginTop: '14px',
                    padding: '10px 12px',
                    border: 'none',
                    background: 'transparent',
                    color: '#8a8a8a',
                    fontSize: '12px',
                    textDecoration: 'underline',
                    cursor: 'pointer',
                  }}
                >
                  Tornar a l&apos;experiÃƒÂ¨ncia AR
                </button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </main>
  );
}
