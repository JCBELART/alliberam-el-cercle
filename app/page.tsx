'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import SiteFooter from '../components/SiteFooter';
import { PINS_FOLLOW_SCROLL } from '../lib/pin';
import {
  hasNameAndSurname,
  hasStreetNumber,
  isValidSpanishPhone,
  isValidSpanishTaxId,
  suggestEmail,
} from '../lib/validators';
import type { ShippingGroups, ShippingOption } from '../lib/shipping';

declare global {
  interface Window {
    confetti?: (options?: any) => void;
  }
}

interface LabelOption {
  id: string;
  name: string;
  location: string;
  image: string;
}

const LABELS: LabelOption[] = [
  { id: 'barcelona', name: 'Montserrat', location: 'Barcelona', image: '/BARCELONA.jpg' },
  { id: 'girona', name: 'Costa Brava', location: 'Girona', image: '/GIRONA.jpg' },
  { id: 'girona_ciutat', name: 'Girona', location: 'Gironès', image: '/GIRONA_CIUTAT.jpg' },
  { id: 'lleida', name: 'Seu Vella', location: 'Lleida', image: '/LLEIDA.jpg' },
  { id: 'tarragona', name: 'Catedral de Tarragona', location: 'Tarragona', image: '/TARRAGONA.jpg' },
  { id: 'manresa', name: 'Manresa', location: 'Bages', image: '/MANRESA.jpg' },
  { id: 'vic', name: 'Vic', location: 'Osona', image: '/VIC.jpg' },
  { id: 'segadors', name: 'Els Segadors', location: 'Camp Català', image: '/SEGADORS.jpg' },
  { id: 'bruc', name: 'Timbaler del Bruc', location: 'El Bruc', image: '/TAMBOLIRE_BRUC.jpg' },
];

const STEPS = [
  { id: 1, label: 'Inici', ariaLabel: 'Pas 1: Inici i presentació' },
  { id: 2, label: 'Vins', ariaLabel: 'Pas 2: Notes de tast' },
  { id: 3, label: 'Etiquetes', ariaLabel: 'Pas 3: Selecció d’etiquetes' },
  { id: 4, label: 'Dades', ariaLabel: 'Pas 4: Dades d’enviament i facturació' },
  { id: 5, label: 'Resum', ariaLabel: 'Pas 5: Resum i pagament' },
] as const;

const NON_PENINSULA_PREFIXES = ['07', '35', '38', '51', '52'];

const INITIAL_QUANTITIES: { [key: string]: number } = {
  barcelona: 0,
  girona: 0,
  girona_ciutat: 0,
  lleida: 0,
  tarragona: 0,
  manresa: 0,
  vic: 0,
  segadors: 0,
  bruc: 0,
};

const INITIAL_WINE_TYPES: { [key: string]: 'BLANC' | 'NEGRE' } = {
  barcelona: 'BLANC',
  girona: 'BLANC',
  girona_ciutat: 'BLANC',
  lleida: 'BLANC',
  tarragona: 'BLANC',
  manresa: 'BLANC',
  vic: 'BLANC',
  segadors: 'BLANC',
  bruc: 'BLANC',
};

function isNonPeninsulaPostalCode(cp: string): boolean {
  return /^\d{5}$/.test(cp) && NON_PENINSULA_PREFIXES.includes(cp.slice(0, 2));
}

function formatEur(amount: number): string {
  return `${amount.toFixed(2).replace('.', ',')} €`;
}

export default function Home() {
  const [ageVerified, setAgeVerified] = useState<boolean>(false);
  const [cookiesChoice, setCookiesChoice] = useState<boolean>(false);
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [selectedImageAlt, setSelectedImageAlt] = useState<string>('Etiqueta El Cercle');
  const [loadingPayment, setLoadingPayment] = useState<boolean>(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [stepNotice, setStepNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<{ field?: string; message: string } | null>(null);

  const [quantities, setQuantities] = useState<{ [key: string]: number }>(INITIAL_QUANTITIES);
  const [wineTypes, setWineTypes] = useState<{ [key: string]: 'BLANC' | 'NEGRE' }>(INITIAL_WINE_TYPES);

  const [formData, setFormData] = useState({
    fullName: '',
    customName: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    postalCode: '',
    needsInvoice: false,
    taxId: '',
    invoiceName: '',
    invoiceAddress: '',
    invoiceCity: '',
    invoicePostalCode: '',
  });

  const [orderComplete, setOrderComplete] = useState(false);
  const [bizumModal, setBizumModal] = useState(false);

  const [stock, setStock] = useState<{
    available: number;
    total: number;
    sold: number;
    batch: number;
    totalSold: number;
    salesOpen: boolean;
  } | null>(null);
  const [stockStale, setStockStale] = useState(false);
  const [acceptsTerms, setAcceptsTerms] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [manualLoading, setManualLoading] = useState(false);
  const [manualOrder, setManualOrder] = useState<{ id: string; message: string; total: number } | null>(null);
  const [manualError, setManualError] = useState<string | null>(null);

  // Captació de leads (portada)
  const [leadName, setLeadName] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadConsent, setLeadConsent] = useState(false);
  const [leadWebsite, setLeadWebsite] = useState('');
  const [leadStatus, setLeadStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [leadMessage, setLeadMessage] = useState<string | null>(null);

  // Tarifes reals de Packlink (només a la web general; /whatsapp no les fa servir).
  const [shippingGroups, setShippingGroups] = useState<ShippingGroups | null>(null);
  const [shippingLoading, setShippingLoading] = useState(false);
  const [shippingFallback, setShippingFallback] = useState(false);
  const [selectedShippingId, setSelectedShippingId] = useState<string | null>(null);

  const navRef = useRef<HTMLDivElement>(null);

  const totalBottles = Object.values(quantities).reduce((a, b) => a + b, 0);
  const bottlePrice = 7.50;
  const shippingOptions: ShippingOption[] = shippingGroups
    ? [...shippingGroups.home, ...shippingGroups.pickup]
    : [];
  const selectedShipping =
    shippingOptions.find((option) => option.id === selectedShippingId) ?? null;
  // 5,50 € és el valor de reserva fins que arribin les tarifes reals.
  const shippingCost = selectedShipping ? selectedShipping.priceCents / 100 : 5.50;
  const subtotal = totalBottles * bottlePrice;
  const grandTotal = subtotal > 0 ? subtotal + shippingCost : 0;
  const isPersonalizedUnlocked = totalBottles >= 6;
  const bottlesNeededForPersonalization = Math.max(0, 6 - totalBottles);
  const nonPeninsula = isNonPeninsulaPostalCode(formData.postalCode);

  const selectedItems = LABELS.filter((label) => (quantities[label.id] || 0) > 0).map((label) => ({
    ...label,
    quantity: quantities[label.id] || 0,
    wineType: wineTypes[label.id] || 'BLANC',
  }));

  useEffect(() => {
    if (currentStep === 1) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      const timer = setTimeout(() => {
        if (navRef.current) {
          const elementPosition = navRef.current.getBoundingClientRect().top;
          const offsetPosition = Math.max(0, elementPosition + window.pageYOffset - 12);
          window.scrollTo({
            top: offsetPosition,
            behavior: 'smooth',
          });
        }
      }, 40);
      return () => clearTimeout(timer);
    }
  }, [currentStep]);

  // Marca body quan la barra fixa de carret del pas 3 és visible perquè el botó AJUDA s'elevi
  useEffect(() => {
    if (currentStep === 3 && totalBottles > 0) {
      document.body.classList.add('has-sticky-cart');
    } else {
      document.body.classList.remove('has-sticky-cart');
    }
    return () => {
      document.body.classList.remove('has-sticky-cart');
    };
  }, [currentStep, totalBottles]);

  // Tancar modals amb Escape
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (selectedImage) setSelectedImage(null);
        else if (bizumModal && !manualLoading) setBizumModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedImage, bizumModal, manualLoading]);

  // Reobrir banner de cookies sense recarregar la pàgina ni perdre el carret
  useEffect(() => {
    const reopenCookies = () => setCookiesChoice(false);
    window.addEventListener('elcercle-open-cookies', reopenCookies);
    return () => window.removeEventListener('elcercle-open-cookies', reopenCookies);
  }, []);

  // Llegeix paràmetres URL (?etiqueta=..., ?pas=..., ?configurar-cookies=1)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('configurar-cookies') === '1') {
        setCookiesChoice(false);
      }
      const labelParam = params.get('etiqueta');
      const stepParam = params.get('pas');
      if (labelParam && LABELS.some((l) => l.id === labelParam)) {
        setQuantities((prev) => ({
          ...prev,
          [labelParam]: Math.max(1, prev[labelParam] || 0),
        }));
        setCurrentStep(3);
      } else if (stepParam === '2' || stepParam === '3') {
        setCurrentStep(Number(stepParam));
      }
    } catch {
      // ignora si no hi ha window.location
    }
  }, []);

  // Consulta les tarifes reals quan el client ja ha posat un codi postal vàlid.
  // Si falla, la ruta torna 5,50 € i la compra segueix funcionant.
  useEffect(() => {
    if (!/^\d{5}$/.test(formData.postalCode) || totalBottles < 1) {
      setShippingGroups(null);
      setSelectedShippingId(null);
      setShippingFallback(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setShippingLoading(true);
      try {
        const response = await fetch(
          `/api/shipping/rates?postalCode=${encodeURIComponent(formData.postalCode)}&totalBottles=${totalBottles}`,
          { signal: controller.signal, cache: 'no-store' }
        );
        const data = await response.json();
        if (!response.ok || data?.success !== true) {
          throw new Error(data?.error || 'No s’han pogut carregar les tarifes.');
        }
        const groups = data.groups as ShippingGroups;
        setShippingGroups(groups);
        setShippingFallback(Boolean(data.fallback));
        const options: ShippingOption[] = [...(groups?.home ?? []), ...(groups?.pickup ?? [])];
        setSelectedShippingId((current) =>
          options.some((option) => option.id === current) ? current : (options[0]?.id ?? null)
        );
      } catch (error) {
        if ((error as Error).name !== 'AbortError') {
          setShippingGroups(null);
          setSelectedShippingId(null);
          setShippingFallback(false);
        }
      } finally {
        if (!controller.signal.aborted) setShippingLoading(false);
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [formData.postalCode, totalBottles]);

  const wasUnlocked = useRef<boolean>(false);

  useEffect(() => {
    if (isPersonalizedUnlocked && !wasUnlocked.current) {
      wasUnlocked.current = true;

      const triggerMassiveConfetti = () => {
        if (window.confetti) {
          window.confetti({
            particleCount: 180,
            spread: 120,
            origin: { x: 0.5, y: 0.8 },
            colors: ['#d4af37', '#ffffff', '#ffd700', '#22c55e', '#e57373'],
          });

          setTimeout(() => {
            window.confetti?.({
              particleCount: 120,
              spread: 160,
              origin: { x: 0.2, y: 0.9 },
            });
          }, 250);

          setTimeout(() => {
            window.confetti?.({
              particleCount: 120,
              spread: 160,
              origin: { x: 0.8, y: 0.9 },
            });
          }, 500);
        }
      };

      if (!window.confetti) {
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/canvas-confetti@1.6.0/dist/confetti.browser.min.js';
        script.async = true;
        script.onload = () => triggerMassiveConfetti();
        document.body.appendChild(script);
      } else {
        triggerMassiveConfetti();
      }
    } else if (!isPersonalizedUnlocked) {
      wasUnlocked.current = false;
    }
  }, [isPersonalizedUnlocked]);

  useEffect(() => {
    try {
      if (window.localStorage.getItem('elcercle_age') === '1') setAgeVerified(true);
      const cookieChoice = window.localStorage.getItem('elcercle_cookies');
      if (cookieChoice === '1' || cookieChoice === 'all' || cookieChoice === 'necessary') {
        setCookiesChoice(true);
      }
    } catch {
      // emmagatzematge no disponible
    }
  }, []);

  useEffect(() => {
    let active = true;
    const loadStock = async () => {
      try {
        const response = await fetch('/api/stock', { cache: 'no-store' });
        const data = await response.json();
        if (!response.ok) throw new Error('stock');
        if (active) {
          setStock(data);
          setStockStale(false);
        }
      } catch {
        if (active) setStockStale(true);
      }
    };
    loadStock();
    const timer = setInterval(loadStock, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const availableNow = stock ? stock.available : 500;
  const totalInBatch = stock ? stock.total : 500;
  const salesOpen = stock ? stock.salesOpen : true;

  const handleAgeVerified = () => {
    setAgeVerified(true);
    try {
      window.localStorage.setItem('elcercle_age', '1');
      document.documentElement.classList.add('age-ok');
    } catch {
      // emmagatzematge no disponible
    }
  };

  const handleCookies = (choice: 'all' | 'necessary') => {
    setCookiesChoice(true);
    try {
      window.localStorage.setItem('elcercle_cookies', choice);
      document.documentElement.classList.add('cookies-ok');
    } catch {
      // emmagatzematge no disponible
    }
    window.dispatchEvent(new CustomEvent('elcercle-cookies-choice', { detail: choice }));
  };

  const handleQuantityChange = (id: string, delta: number) => {
    setStepNotice(null);
    setQuantities((prev) => {
      const next = Math.max(0, (prev[id] || 0) + delta);
      const currentTotal = Object.values(prev).reduce((a, b) => a + b, 0);
      if (delta > 0 && currentTotal >= availableNow) return prev;
      return { ...prev, [id]: next };
    });
  };

  const handleWineTypeChange = (id: string, type: 'BLANC' | 'NEGRE') => {
    setWineTypes((prev) => ({
      ...prev,
      [id]: type,
    }));
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setFormData((prev) => ({ ...prev, [e.target.name]: value }));
    if (formError?.field === e.target.name || (e.target.name === 'needsInvoice' && formError?.field?.startsWith('invoice'))) {
      setFormError(null);
    }
    if (checkoutError) setCheckoutError(null);
  };

  const buildOrderPayload = () => ({
    quantities,
    wineTypes,
    customer: {
      name: formData.fullName,
      email: formData.email,
      phone: formData.phone,
      address: formData.address,
      city: formData.city,
      postalCode: formData.postalCode,
      country: 'ES',
    },
    invoice: formData.needsInvoice
      ? {
          invoiceName: formData.invoiceName,
          taxId: formData.taxId,
          invoiceAddress: formData.invoiceAddress,
          invoiceCity: formData.invoiceCity,
          invoicePostalCode: formData.invoicePostalCode,
        }
      : null,
    needsInvoice: formData.needsInvoice,
    personalizedName: isPersonalizedUnlocked ? (formData.customName || formData.fullName) : formData.fullName,
    acceptsTerms,
    marketingConsent,
    totalBottles,
    // El servidor tornarà a verificar l'import contra Packlink abans de cobrar.
    shipping: selectedShipping
      ? {
          id: selectedShipping.id,
          carrier: selectedShipping.carrier,
          name: selectedShipping.name,
          priceCents: selectedShipping.priceCents,
          kind: selectedShipping.kind,
          transitHours: selectedShipping.transitHours,
        }
      : null,
  });

  const validateOrderDataDetailed = (): { field: string; message: string } | null => {
    if (!hasNameAndSurname(formData.fullName)) {
      return { field: 'fullName', message: 'Introdueix el nom i els cognoms.' };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(formData.email.trim())) {
      return { field: 'email', message: 'Introdueix un correu electrònic vàlid.' };
    }
    if (!hasStreetNumber(formData.address)) {
      return { field: 'address', message: "L'adreça ha d'incloure el carrer i el número." };
    }
    if (formData.city.trim().length < 2) {
      return { field: 'city', message: 'Introdueix la població d’enviament.' };
    }
    if (!/^\d{5}$/.test(formData.postalCode.trim())) {
      return { field: 'postalCode', message: 'El codi postal ha de tenir 5 xifres.' };
    }
    if (isNonPeninsulaPostalCode(formData.postalCode.trim())) {
      return {
        field: 'postalCode',
        message: 'De moment només fem enviaments a la Península. Per a altres destinacions, truca al 640 543 626.',
      };
    }
    if (!isValidSpanishPhone(formData.phone)) {
      return { field: 'phone', message: 'El telèfon ha de tenir 9 xifres.' };
    }
    if (formData.needsInvoice) {
      if (!formData.invoiceName.trim()) {
        return { field: 'invoiceName', message: "Introdueix la raó social de l'empresa o nom fiscal." };
      }
      if (!isValidSpanishTaxId(formData.taxId)) {
        return { field: 'taxId', message: 'El NIF/CIF no és vàlid. Revisa la lletra de control.' };
      }
    }
    return null;
  };

  const validateOrderData = (): string | null => validateOrderDataDetailed()?.message ?? null;

  const focusField = (fieldName: string) => {
    setTimeout(() => {
      const el = document.querySelector(`[name="${fieldName}"]`) as HTMLElement | null;
      if (el) {
        el.focus({ preventScroll: false });
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 30);
  };

  // Navegació segura entre passos (impedeix saltar-se la selecció d'ampolles o la validació del pas 4)
  const goToStep = (target: number) => {
    setStepNotice(null);
    setCheckoutError(null);

    if (target <= 3) {
      setCurrentStep(target);
      return;
    }

    if (totalBottles === 0) {
      setCurrentStep(3);
      setStepNotice('Tria almenys una ampolla abans de continuar.');
      return;
    }

    if (!salesOpen) {
      setCurrentStep(3);
      setStepNotice('Les vendes estan temporalment tancades.');
      return;
    }

    if (target === 4) {
      setCurrentStep(4);
      return;
    }

    if (target === 5) {
      const detailError = validateOrderDataDetailed();
      if (detailError) {
        setCurrentStep(4);
        setFormError(detailError);
        focusField(detailError.field);
        return;
      }
      setFormError(null);
      setCurrentStep(5);
    }
  };

  const handleStep4Submit = (event: React.FormEvent) => {
    event.preventDefault();
    const detailError = validateOrderDataDetailed();
    if (detailError) {
      setFormError(detailError);
      focusField(detailError.field);
      return;
    }
    setFormError(null);
    setCurrentStep(5);
  };

  const handleLeadSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!leadName.trim() || leadName.trim().length < 2) {
      setLeadStatus('error');
      setLeadMessage('Introdueix el teu nom.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(leadEmail.trim())) {
      setLeadStatus('error');
      setLeadMessage('Introdueix un correu electrònic vàlid.');
      return;
    }
    if (!leadConsent) {
      setLeadStatus('error');
      setLeadMessage('Has d’acceptar la política de privacitat.');
      return;
    }

    setLeadStatus('loading');
    setLeadMessage(null);
    try {
      const response = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: leadName.trim(),
          email: leadEmail.trim(),
          source: 'portada_avis',
          consent: true,
          website: leadWebsite,
        }),
      });
      const data = await response.json();
      if (!response.ok || !data?.success) {
        throw new Error(data?.error || 'No s’ha pogut registrar el correu.');
      }
      setLeadStatus('success');
      setLeadMessage('Apuntat! T’avisarem de noves tirades numerades i edicions especials.');
      setLeadName('');
      setLeadEmail('');
      setLeadConsent(false);
    } catch (error) {
      setLeadStatus('error');
      setLeadMessage(error instanceof Error ? error.message : 'No s’ha pogut registrar el correu.');
    }
  };

  const suggestEmailFix = (): boolean => {
    const suggestion = suggestEmail(formData.email);
    if (
      suggestion &&
      window.confirm(`El correu sembla tenir una errata. Volies dir ${suggestion}?`)
    ) {
      setFormData({ ...formData, email: suggestion });
      return true;
    }
    return false;
  };

  const handleStripeCheckout = async () => {
    setCheckoutError(null);
    if (!acceptsTerms) {
      setCheckoutError('Has d’acceptar les condicions de compra i la política de privacitat.');
      return;
    }
    const detailError = validateOrderDataDetailed();
    if (detailError) {
      setCurrentStep(4);
      setFormError(detailError);
      focusField(detailError.field);
      return;
    }
    if (suggestEmailFix()) return;
    setLoadingPayment(true);
    try {
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildOrderPayload()),
      });

      const data = await response.json();

      if (data.url) {
        window.location.href = data.url;
      } else {
        setCheckoutError(data.error || 'Error en connectar amb la passarel·la de pagament.');
        setLoadingPayment(false);
      }
    } catch (error) {
      console.error('Error en el pagament:', error);
      setCheckoutError('No hem pogut connectar amb la passarel·la de pagament. Torna-ho a provar.');
      setLoadingPayment(false);
    }
  };

  const handleManualOrder = async () => {
    if (!acceptsTerms) {
      setManualError('Has d’acceptar les condicions de compra i la política de privacitat.');
      return;
    }
    const validationError = validateOrderData();
    if (validationError) {
      setManualError(validationError);
      return;
    }
    if (suggestEmailFix()) return;
    setManualLoading(true);
    setManualError(null);
    try {
      const response = await fetch('/api/manual-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...buildOrderPayload(), channel: 'bizum' }),
      });
      const data = await response.json();
      if (!response.ok || !data?.success) {
        throw new Error(data?.error || 'No hem pogut registrar la comanda.');
      }
      setManualOrder({ id: data.orderId, message: data.message, total: data.total });
      setStock((current) =>
        current
          ? {
              ...current,
              available: Math.max(0, current.available - totalBottles),
              sold: current.sold + totalBottles,
              totalSold: current.totalSold + totalBottles,
            }
          : current
      );
    } catch (error) {
      setManualError(error instanceof Error ? error.message : 'Error desconegut.');
    } finally {
      setManualLoading(false);
    }
  };

  const openZoom = (image: string, alt: string) => {
    setSelectedImage(image);
    setSelectedImageAlt(alt);
  };

  const glassButtonStyle: React.CSSProperties = {
    background: 'linear-gradient(180deg, rgba(255, 255, 255, 0.36) 0%, rgba(255, 255, 255, 0.12) 50%, rgba(255, 255, 255, 0.04) 100%)',
    borderTop: '2px solid rgba(255, 255, 255, 0.85)',
    borderLeft: '1.5px solid rgba(255, 255, 255, 0.6)',
    borderRight: '1.5px solid rgba(255, 255, 255, 0.6)',
    borderBottom: '1.5px solid rgba(255, 255, 255, 0.25)',
    borderRadius: '100px',
    boxShadow: '0 10px 22px rgba(0, 0, 0, 0.75), inset 0 2px 3px rgba(255, 255, 255, 0.65), inset 0 -3px 6px rgba(0, 0, 0, 0.65)',
    backdropFilter: 'blur(16px)',
    WebkitBackdropFilter: 'blur(16px)',
    color: '#ffffff',
    fontWeight: '800',
    letterSpacing: '0.7px',
    cursor: 'pointer',
    transition: 'transform 0.15s ease, opacity 0.15s ease, filter 0.15s ease',
    textShadow: '0 2px 4px rgba(0, 0, 0, 0.85)',
    textTransform: 'uppercase',
    boxSizing: 'border-box',
  };

  const goldPrimaryButtonStyle: React.CSSProperties = {
    background: 'linear-gradient(145deg, #ffd966 0%, #d4af37 55%, #b8860b 100%)',
    border: '1.5px solid #f7dc88',
    borderRadius: '100px',
    boxShadow: '0 10px 26px rgba(212, 175, 55, 0.32)',
    color: '#111111',
    fontWeight: 900,
    letterSpacing: '0.6px',
    cursor: 'pointer',
    textTransform: 'uppercase',
    transition: 'transform 0.15s ease, filter 0.15s ease',
    boxSizing: 'border-box',
  };

  const glassCircleStyle: React.CSSProperties = {
    ...glassButtonStyle,
    width: '44px',
    height: '44px',
    minWidth: '44px',
    minHeight: '44px',
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 0,
    lineHeight: '1',
  };

  const glassCardStyle: React.CSSProperties = {
    background: 'rgba(14, 14, 14, 0.90)',
    borderTop: '1.5px solid rgba(255, 255, 255, 0.35)',
    borderLeft: '1px solid rgba(255, 255, 255, 0.2)',
    borderRight: '1px solid rgba(255, 255, 255, 0.2)',
    borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
    borderRadius: '28px',
    boxShadow: '0 24px 50px rgba(0, 0, 0, 0.85), inset 0 1px 2px rgba(255, 255, 255, 0.18)',
    backdropFilter: 'blur(20px)',
    WebkitBackdropFilter: 'blur(20px)',
    width: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
  };

  const isCompactHeader = currentStep > 1;
  const orderValid = validateOrderDataDetailed() === null;

  return (
    <>
      {/* BADGE FLOTANT DE DUBTES */}
      <a
        href="tel:640543626"
        className={`dubtes-badge${PINS_FOLLOW_SCROLL ? ' dubtes-badge-flow' : ''}`}
      >
        <div className="dubtes-dashed" aria-hidden="true" />
        <span className="dubtes-title">DUBTES?</span>
        <span className="dubtes-phone">640 543 626</span>
        <span className="dubtes-name">(JOAN CARLES)</span>
      </a>

      {/* FOTO DE FONS */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: '#000000',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          pointerEvents: 'none',
          zIndex: 0,
          overflow: 'hidden',
        }}
      >
        <picture>
          <source
            type="image/avif"
            sizes="(max-width: 767.98px) 150vw, 50vw"
            srcSet="/img/botella-fondo-480.avif 480w, /img/botella-fondo-720.avif 720w, /img/botella-fondo-960.avif 960w, /img/botella-fondo-1280.avif 1280w, /img/botella-fondo-1800.avif 1800w, /img/botella-fondo-2400.avif 2400w"
          />
          <source
            type="image/webp"
            sizes="(max-width: 767.98px) 150vw, 50vw"
            srcSet="/img/botella-fondo-480.webp 480w, /img/botella-fondo-720.webp 720w, /img/botella-fondo-960.webp 960w, /img/botella-fondo-1280.webp 1280w, /img/botella-fondo-1800.webp 1800w, /img/botella-fondo-2400.webp 2400w"
          />
          <img
            src="/Botella_Fondo_Negro.jpg"
            alt="Ampolla El Cercle DO Terra Alta"
            width={1280}
            height={1920}
            decoding="async"
            style={{
              maxWidth: '148.5vw',
              maxHeight: '126.5vh',
              width: 'auto',
              height: 'auto',
              transform: 'scale(1.265)',
              objectFit: 'contain',
              objectPosition: 'center 20%',
              opacity: 0.32,
              filter: 'drop-shadow(0 0 45px rgba(255, 255, 255, 0.15))',
            }}
          />
        </picture>
      </div>

      <div
        style={{
          width: '100%',
          maxWidth: '100%',
          minHeight: '100vh',
          backgroundColor: 'transparent',
          color: '#ffffff',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'flex-start',
          margin: 0,
          padding:
            currentStep === 3 && totalBottles > 0
              ? '14px 14px 160px 14px'
              : '14px 14px 120px 14px',
          boxSizing: 'border-box',
          position: 'relative',
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
      >
        {/* VERIFICACIÓ D'EDAT (estètica fosca integrada amb la marca) */}
        {!ageVerified && (
          <div
            className="age-gate"
            role="dialog"
            aria-modal="true"
            aria-labelledby="age-gate-title"
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(0,0,0,0.88)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 9999,
              padding: '20px',
            }}
          >
            <div
              style={{
                background: 'rgba(16, 16, 16, 0.98)',
                color: '#f5f5f5',
                border: '1px solid rgba(212, 175, 55, 0.55)',
                borderRadius: '24px',
                padding: '32px 24px',
                maxWidth: '440px',
                width: '100%',
                textAlign: 'center',
                boxShadow: '0 25px 60px rgba(0,0,0,0.9)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '16px',
              }}
            >
              <img
                src="/LOGO_BLANC.png"
                alt="El Cercle"
                style={{ width: '165px', height: 'auto', objectFit: 'contain' }}
              />
              <h2
                id="age-gate-title"
                style={{
                  fontSize: '20px',
                  fontFamily: 'serif',
                  margin: 0,
                  color: '#d4af37',
                  textTransform: 'uppercase',
                  letterSpacing: '1px',
                }}
              >
                Benvingut a El Cercle
              </h2>
              <p style={{ fontSize: '14px', lineHeight: 1.55, color: '#cccccc', margin: 0 }}>
                L&apos;accés a aquesta web està reservat a persones majors de 18 anys. En continuar, confirmes que tens l&apos;edat legal per consumir alcohol al teu país.
              </p>
              <p style={{ fontSize: '15px', fontWeight: 700, margin: '2px 0', color: '#ffffff' }}>
                Tens 18 anys o més?
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%' }}>
                <button
                  type="button"
                  onClick={handleAgeVerified}
                  style={{
                    ...goldPrimaryButtonStyle,
                    width: '100%',
                    minHeight: '48px',
                    padding: '12px 20px',
                    fontSize: '14px',
                  }}
                >
                  Sí, tinc 18 anys o més
                </button>
                <button
                  type="button"
                  onClick={() => {
                    window.location.href = 'https://www.google.es';
                  }}
                  style={{
                    width: '100%',
                    minHeight: '44px',
                    backgroundColor: 'transparent',
                    color: '#bbbbbb',
                    border: '1px solid #444444',
                    padding: '10px 20px',
                    borderRadius: '100px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    fontSize: '13px',
                  }}
                >
                  No, sortir
                </button>
              </div>
              <div style={{ fontSize: '12px', color: '#9ca3af' }}>
                Recordarem la teva confirmació en aquest navegador.
              </div>
            </div>
          </div>
        )}

        {/* CONTENIDOR PRINCIPAL */}
        <div className="elcercle-shell">
          {/* CAPÇALERA COMPACTA */}
          <header
            style={{
              width: '100%',
              textAlign: 'center',
              marginBottom: isCompactHeader ? '12px' : '16px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: isCompactHeader ? '6px' : '10px',
              paddingTop: '4px',
            }}
          >
            <button
              type="button"
              onClick={() => goToStep(1)}
              aria-label="Tornar a l'inici d'El Cercle"
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                display: 'inline-flex',
              }}
            >
              <img
                src="/LOGO_NEGRE.png"
                alt="El Cercle"
                style={{
                  width: isCompactHeader
                    ? 'clamp(130px, 30vw, 190px)'
                    : 'clamp(165px, 38vw, 270px)',
                  height: 'auto',
                  objectFit: 'contain',
                  filter: 'drop-shadow(0 8px 18px rgba(255,255,255,0.14))',
                }}
              />
            </button>

            <p
              style={{
                fontSize: isCompactHeader ? '11px' : 'clamp(11px, 2.5vw, 13px)',
                letterSpacing: '2px',
                color: '#d4af37',
                textTransform: 'uppercase',
                margin: 0,
                fontWeight: 700,
              }}
            >
              DO Terra Alta · Tirades numerades de 500 ampolles
            </p>

            <nav className="elcercle-topnav" aria-label="Navegació principal">
              <Link href="/colleccio">Col·lecció (9 etiquetes)</Link>
              <Link href="/empreses">Empreses i esdeveniments</Link>
              <Link href="/preguntes">Preguntes freqüents</Link>
            </nav>
          </header>

          {/* INDICADOR DE PASSOS ETIQUETAT */}
          <div
            ref={navRef}
            style={{ width: '100%', display: 'flex', justifyContent: 'center', marginBottom: '16px' }}
          >
            <nav className="elcercle-stepper" aria-label="Progrés de la compra">
              {STEPS.map((step) => {
                const isActive = currentStep === step.id;
                const isComplete =
                  step.id < currentStep ||
                  (step.id === 3 && totalBottles > 0) ||
                  (step.id === 4 && totalBottles > 0 && orderValid);
                return (
                  <button
                    key={step.id}
                    type="button"
                    className="elcercle-step-btn"
                    aria-current={isActive ? 'step' : undefined}
                    aria-label={step.ariaLabel}
                    data-complete={isComplete ? 'true' : 'false'}
                    onClick={() => goToStep(step.id)}
                  >
                    <span className="elcercle-step-circle">{step.id}</span>
                    <span className="elcercle-step-label">{step.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {stepNotice && (
            <div
              role="alert"
              style={{
                width: '100%',
                marginBottom: '14px',
                padding: '12px 16px',
                borderRadius: '14px',
                backgroundColor: 'rgba(234, 179, 8, 0.16)',
                border: '1px solid rgba(234, 179, 8, 0.65)',
                color: '#fde68a',
                fontSize: '14px',
                textAlign: 'center',
              }}
            >
              {stepNotice}
            </div>
          )}

          {/* MAIN */}
          <main className="elcercle-main">
            {/* PAS 1: PORTADA I PROPOSTA DE VALOR */}
            {currentStep === 1 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <section
                  style={{
                    ...glassCardStyle,
                    padding: 'clamp(20px, 4vw, 34px) clamp(16px, 3.5vw, 32px)',
                    textAlign: 'center',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '16px',
                  }}
                >
                  <span
                    style={{
                      padding: '6px 14px',
                      backgroundColor: 'rgba(212,175,55,0.18)',
                      color: '#d4af37',
                      fontSize: '12px',
                      textTransform: 'uppercase',
                      letterSpacing: '1.8px',
                      borderRadius: '30px',
                      fontWeight: 700,
                      border: '1px solid rgba(212,175,55,0.45)',
                    }}
                  >
                    Edició de col·lecció · 7,50 € / ampolla
                  </span>

                  <h1
                    style={{
                      fontSize: 'clamp(24px, 5vw, 38px)',
                      fontFamily: 'serif',
                      color: '#ffffff',
                      margin: 0,
                      lineHeight: 1.2,
                      textTransform: 'uppercase',
                    }}
                  >
                    Vi exclusiu de la Terra Alta,<br />
                    l&apos;essència d&apos;un país
                  </h1>

                  <p
                    style={{
                      fontSize: 'clamp(15px, 2.2vw, 17px)',
                      color: '#dddddd',
                      lineHeight: 1.6,
                      maxWidth: '720px',
                      margin: 0,
                    }}
                  >
                    Tirades numerades de <strong>500 ampolles</strong> (<strong>7,50 € / ampolla</strong>, IVA inclòs + despeses d'enviament segons destinació) amb <strong>9 etiquetes artístiques de Catalunya</strong> en Garnatxa Blanca i Garnatxa Negra premiades.
                  </p>

                  {/* CTAs visibles sobre el plec */}
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '12px',
                      justifyContent: 'center',
                      width: '100%',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => goToStep(3)}
                      style={{
                        ...goldPrimaryButtonStyle,
                        padding: '15px 30px',
                        fontSize: '15px',
                        minHeight: '50px',
                      }}
                    >
                      Triar les meves ampolles →
                    </button>
                    <button
                      type="button"
                      onClick={() => goToStep(2)}
                      style={{
                        ...glassButtonStyle,
                        padding: '14px 24px',
                        fontSize: '14px',
                        minHeight: '50px',
                      }}
                    >
                      Notes de tast i premis
                    </button>
                  </div>

                  {/* Estoc real en temps real (sense valors fixos) */}
                  <div
                    style={{
                      display: 'inline-flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '4px',
                      fontFamily: 'monospace',
                      color: '#d4af37',
                      backgroundColor: 'rgba(0, 0, 0, 0.72)',
                      padding: '10px 22px',
                      borderRadius: '18px',
                      border: '1px solid rgba(212, 175, 55, 0.35)',
                      maxWidth: '100%',
                    }}
                  >
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
                      <span style={{ color: '#c0c0c0', fontSize: '12px', textTransform: 'uppercase' }}>
                        Disponibles ara:
                      </span>
                      <span style={{ color: '#ffffff', fontWeight: 700, fontSize: '18px' }}>
                        {stock ? `${stock.available} / ${stock.total}` : '— / 500'}
                      </span>
                    </div>
                    <span style={{ fontSize: '11.5px', color: '#a8a8a8' }}>
                      {stock
                        ? `Tirada ${stock.batch} · ${stock.totalSold} ${stock.totalSold === 1 ? 'ampolla venuda' : 'ampolles venudes'} en total`
                        : 'Carregant disponibilitat en directe...'}
                    </span>
                    {!salesOpen ? (
                      <span style={{ fontSize: '12px', color: '#f87171', fontWeight: 700 }}>
                        Vendes temporalment tancades
                      </span>
                    ) : null}
                    {stockStale ? (
                      <span style={{ fontSize: '11.5px', color: '#facc15' }}>
                        No hem pogut actualitzar l&apos;estoc. Es mostra el darrer valor conegut.
                      </span>
                    ) : null}
                  </div>

                  {/* Galeria de les 9 etiquetes directament a portada */}
                  <div style={{ width: '100%', paddingTop: '6px' }}>
                    <p style={{ margin: '0 0 10px 0', fontSize: '12px', color: '#d4af37', fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase' }}>
                      Descobreix les 9 etiquetes de col·lecció (clica per ampliar)
                    </p>
                    <div className="elcercle-hero-gallery">
                      {LABELS.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => openZoom(item.image, `${item.name} · ${item.location}`)}
                          title={`Ampliar ${item.name} (${item.location})`}
                          style={{
                            background: 'rgba(0,0,0,0.6)',
                            border: '1px solid rgba(255,255,255,0.16)',
                            borderRadius: '10px',
                            padding: '3px',
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '3px',
                          }}
                        >
                          <img
                            src={item.image}
                            alt={`Etiqueta ${item.name} (${item.location})`}
                            loading="lazy"
                            style={{
                              width: '100%',
                              aspectRatio: '3 / 4',
                              objectFit: 'cover',
                              borderRadius: '7px',
                              display: 'block',
                            }}
                          />
                          <span style={{ fontSize: '10px', color: '#e5e5e5', fontWeight: 600, lineHeight: 1.15, padding: '1px 2px' }}>
                            {item.name}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </section>

                {/* Comparativa clara: 1–5 ampolles vs 6+ ampolles */}
                <section
                  style={{
                    ...glassCardStyle,
                    padding: 'clamp(20px, 4vw, 30px) clamp(16px, 3.5vw, 28px)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '16px',
                  }}
                >
                  <h2 style={{ margin: 0, fontSize: 'clamp(19px, 3.5vw, 24px)', fontFamily: 'serif', textAlign: 'center', color: '#ffffff' }}>
                    Què inclou la teva comanda?
                  </h2>
                  <div className="elcercle-compare-grid">
                    <div
                      style={{
                        background: 'rgba(0,0,0,0.6)',
                        border: '1px solid #333333',
                        borderRadius: '18px',
                        padding: '18px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                      }}
                    >
                      <span style={{ fontSize: '12px', fontWeight: 700, color: '#cccccc', textTransform: 'uppercase', letterSpacing: '1px' }}>
                        De 1 a 5 ampolles
                      </span>
                      <strong style={{ fontSize: '20px', color: '#ffffff' }}>7,50 € / unitat</strong>
                      <ul style={{ margin: 0, paddingLeft: '18px', color: '#d4d4d4', fontSize: '14px', lineHeight: 1.6 }}>
                        <li>Vi DO Terra Alta premiat (Blanc o Negre).</li>
                        <li>Ampolla numerada dins de la tirada de 500.</li>
                        <li>Embalatge individual protector antirotura.</li>
                        <li>Tria transport a domicili o punt de recollida.</li>
                      </ul>
                    </div>
                    <div
                      style={{
                        background: 'rgba(212, 175, 55, 0.10)',
                        border: '1.5px solid #d4af37',
                        borderRadius: '18px',
                        padding: '18px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                      }}
                    >
                      <span style={{ fontSize: '12px', fontWeight: 800, color: '#d4af37', textTransform: 'uppercase', letterSpacing: '1px' }}>
                        ★ Recomanat · A partir de 6 ampolles
                      </span>
                      <strong style={{ fontSize: '20px', color: '#d4af37' }}>45,00 € la caixa de 6</strong>
                      <ul style={{ margin: 0, paddingLeft: '18px', color: '#f3f3f3', fontSize: '14px', lineHeight: 1.6 }}>
                        <li>Tot el que inclou la compra individual.</li>
                        <li><strong>Contraetiqueta personalitzada gratis</strong> amb el nom que vulguis.</li>
                        <li><strong>Certificat oficial de propietat en PDF</strong> que t'enviem per correu.</li>
                        <li><strong>Experiència de Realitat Augmentada (WebAR)</strong>: Imprimeix el certificat i escaneja el codi QR imprès.</li>
                      </ul>
                    </div>
                  </div>
                </section>

                {/* Confiança i Qui som */}
                <section
                  style={{
                    ...glassCardStyle,
                    padding: 'clamp(20px, 4vw, 28px) clamp(16px, 3.5vw, 28px)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '16px',
                  }}
                >
                  <div className="elcercle-trust-grid">
                    <div style={{ background: 'rgba(0,0,0,0.5)', border: '1px solid #2b2b2b', borderRadius: '14px', padding: '14px', textAlign: 'center' }}>
                      <div style={{ fontSize: '20px', marginBottom: '4px' }}>🏅</div>
                      <strong style={{ fontSize: '13px', color: '#d4af37', display: 'block' }}>DO Terra Alta premiat</strong>
                      <span style={{ fontSize: '12px', color: '#c4c4c4' }}>Grenaches du Monde i GIROVI</span>
                    </div>
                    <div style={{ background: 'rgba(0,0,0,0.5)', border: '1px solid #2b2b2b', borderRadius: '14px', padding: '14px', textAlign: 'center' }}>
                      <div style={{ fontSize: '20px', marginBottom: '4px' }}>🔒</div>
                      <strong style={{ fontSize: '13px', color: '#d4af37', display: 'block' }}>Pagament segur</strong>
                      <span style={{ fontSize: '12px', color: '#c4c4c4' }}>Targeta, Apple/Google Pay i Bizum</span>
                    </div>
                    <div style={{ background: 'rgba(0,0,0,0.5)', border: '1px solid #2b2b2b', borderRadius: '14px', padding: '14px', textAlign: 'center' }}>
                      <div style={{ fontSize: '20px', marginBottom: '4px' }}>📦</div>
                      <strong style={{ fontSize: '13px', color: '#d4af37', display: 'block' }}>Enviament protegit</strong>
                      <span style={{ fontSize: '12px', color: '#c4c4c4' }}>3–7 dies laborables · Península</span>
                    </div>
                    <div style={{ background: 'rgba(0,0,0,0.5)', border: '1px solid #2b2b2b', borderRadius: '14px', padding: '14px', textAlign: 'center' }}>
                      <div style={{ fontSize: '20px', marginBottom: '4px' }}>📞</div>
                      <strong style={{ fontSize: '13px', color: '#d4af37', display: 'block' }}>Atenció directa</strong>
                      <span style={{ fontSize: '12px', color: '#c4c4c4' }}>640 543 626 (tel. i WhatsApp)</span>
                    </div>
                  </div>
                  <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.65, color: '#cccccc', textAlign: 'center', maxWidth: '760px', alignSelf: 'center' }}>
                    <strong>Qui som:</strong> El Cercle és un projecte de <strong>Delifusion Food &amp; Drink S.L.</strong> amb selecció de vins elaborats a la <strong>DO Terra Alta</strong> i etiquetes d&apos;edició artística dedicades al territori català. Quan s&apos;esgota una tirada de 500 ampolles, s&apos;inicia una nova tirada numerada des de 001.
                  </p>
                  <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '12px' }}>
                    <Link
                      href="/empreses"
                      style={{ color: '#d4af37', textDecoration: 'underline', fontSize: '13.5px', fontWeight: 700 }}
                    >
                      Busques un detall per a empresa, boda o celebració? →
                    </Link>
                  </div>
                </section>

                {/* Captació de correu per a visitants indecisos */}
                <section
                  style={{
                    ...glassCardStyle,
                    padding: 'clamp(18px, 3.5vw, 24px) clamp(16px, 3.5vw, 28px)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '12px',
                    textAlign: 'center',
                  }}
                >
                  <h2 style={{ margin: 0, fontSize: '18px', fontFamily: 'serif', color: '#d4af37' }}>
                    Encara t&apos;ho estàs pensant?
                  </h2>
                  <p style={{ margin: 0, fontSize: '13.5px', color: '#cfcfcf', maxWidth: '600px' }}>
                    Deixa&apos;ns el teu correu i t&apos;avisarem quan obrim noves tirades numerades o edicions especials de temporada.
                  </p>
                  <form
                    onSubmit={handleLeadSubmit}
                    noValidate
                    style={{ width: '100%', maxWidth: '640px', display: 'flex', flexDirection: 'column', gap: '10px' }}
                  >
                    <input
                      type="text"
                      name="website"
                      value={leadWebsite}
                      onChange={(e) => setLeadWebsite(e.target.value)}
                      tabIndex={-1}
                      aria-hidden="true"
                      style={{ position: 'absolute', left: '-9999px', width: '1px', height: '1px' }}
                    />
                    <div className="elcercle-form-grid-2">
                      <input
                        type="text"
                        className="elcercle-input"
                        placeholder="El teu nom"
                        aria-label="El teu nom"
                        value={leadName}
                        onChange={(e) => setLeadName(e.target.value)}
                        autoComplete="name"
                      />
                      <input
                        type="email"
                        className="elcercle-input"
                        placeholder="El teu correu electrònic"
                        aria-label="El teu correu electrònic"
                        value={leadEmail}
                        onChange={(e) => setLeadEmail(e.target.value)}
                        autoComplete="email"
                      />
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '12.5px', color: '#bdbdbd', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={leadConsent}
                        onChange={(e) => setLeadConsent(e.target.checked)}
                        style={{ width: '18px', height: '18px', accentColor: '#d4af37', flexShrink: 0 }}
                      />
                      <span>
                        Accepto la <Link href="/privacidad" style={{ color: '#d4af37' }}>política de privacitat</Link> per rebre avisos d&apos;El Cercle.
                      </span>
                    </label>
                    {leadMessage && (
                      <p
                        role="status"
                        style={{
                          margin: 0,
                          fontSize: '13px',
                          color: leadStatus === 'success' ? '#4ade80' : '#f87171',
                          fontWeight: 600,
                        }}
                      >
                        {leadMessage}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={leadStatus === 'loading'}
                      style={{
                        ...glassButtonStyle,
                        alignSelf: 'center',
                        padding: '12px 28px',
                        fontSize: '13px',
                        minHeight: '46px',
                      }}
                    >
                      {leadStatus === 'loading' ? 'Guardant...' : 'Avisa’m de noves tirades'}
                    </button>
                  </form>
                </section>
              </div>
            )}

            {/* PAS 2: NOTES DE TAST */}
            {currentStep === 2 && (
              <section
                style={{
                  ...glassCardStyle,
                  padding: 'clamp(18px, 4vw, 36px) clamp(14px, 3vw, 30px)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '24px',
                }}
              >
                <div style={{ textAlign: 'center' }}>
                  <span style={{ fontSize: '12px', fontFamily: 'monospace', textTransform: 'uppercase', letterSpacing: '2.5px', color: '#d4af37', fontWeight: 700 }}>
                    Pas 2 de 5
                  </span>
                  <h2 style={{ fontSize: 'clamp(22px, 4.5vw, 34px)', fontFamily: 'serif', margin: '6px 0', color: '#ffffff', textTransform: 'uppercase' }}>
                    Notes de tast · DO Terra Alta
                  </h2>
                  <p style={{ fontSize: '15px', color: '#cccccc', margin: 0 }}>
                    Coneix els nostres dos vins de Garnatxa premiats — <strong>7,50 € / ampolla (IVA inclòs)</strong>.
                  </p>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '20px' }}>
                  {/* VI BLANC */}
                  <div style={{ backgroundColor: '#0a0a0a', border: '1px solid #333', borderRadius: '22px', padding: '22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderBottom: '1px solid #222', paddingBottom: '12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
                        <h3 style={{ fontSize: '28px', fontFamily: 'serif', color: '#d4af37', margin: 0 }}>Vi Blanc</h3>
                        <span style={{ fontSize: '16px', fontWeight: 800, color: '#ffffff' }}>7,50 €</span>
                      </div>
                      <span style={{ backgroundColor: 'rgba(212,175,55,0.2)', color: '#d4af37', padding: '5px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 700, width: 'fit-content' }}>
                        100% Garnatxa Blanca · 13% vol.
                      </span>
                    </div>
                    <div style={{ fontSize: '14.5px', color: '#dddddd', lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <p style={{ margin: 0 }}><strong>Color:</strong> Groc pàl·lid amb ribets verdosos.</p>
                      <p style={{ margin: 0 }}><strong>Aroma:</strong> Intens, fresc i net amb tocs de cítrics, fruita blanca (pera, poma, préssec blanc) i herba tallada. Fons tropical de pinya i plàtan.</p>
                      <p style={{ margin: 0 }}><strong>Gust:</strong> En boca, vibrant combinació de cítrics amb fruita blanca i un toc tropical. Fresc, equilibrat, bona acidesa i postgust llarg.</p>
                      <p style={{ margin: 0 }}><strong>Maridatge:</strong> Arrossos de peix, fideuà, marisc, amanides verdes, pasta marinera, peix blanc, formatges fosos i xocolata.</p>
                      <p style={{ margin: 0, fontSize: '13.5px', color: '#d4af37' }}>
                        <strong>Premis:</strong> Medalla d&apos;Argent (Grenaches du Monde 2026), Medalla d&apos;Or (2025, 2024, 2022, 2021), Gran Or GIROVI (2023, 2021).
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: '16px', alignItems: 'center', justifyContent: 'center', paddingTop: '12px', borderTop: '1px solid #222' }}>
                      <img src="/Girovins.jpg" alt="Premi GIROVI" style={{ height: '60px', width: 'auto', objectFit: 'contain', borderRadius: '8px' }} />
                      <img src="/Gernaches.png" alt="Premi Grenaches du Monde" style={{ height: '60px', width: 'auto', objectFit: 'contain', borderRadius: '8px' }} />
                    </div>
                  </div>

                  {/* VI NEGRE */}
                  <div style={{ backgroundColor: '#0a0a0a', border: '1px solid #333', borderRadius: '22px', padding: '22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderBottom: '1px solid #222', paddingBottom: '12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
                        <h3 style={{ fontSize: '28px', fontFamily: 'serif', color: '#e57373', margin: 0 }}>Vi Negre</h3>
                        <span style={{ fontSize: '16px', fontWeight: 800, color: '#ffffff' }}>7,50 €</span>
                      </div>
                      <span style={{ backgroundColor: 'rgba(229,115,115,0.2)', color: '#e57373', padding: '5px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 700, width: 'fit-content' }}>
                        100% Garnatxa Negra · 14,5% vol.
                      </span>
                    </div>
                    <div style={{ fontSize: '14.5px', color: '#dddddd', lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <p style={{ margin: 0 }}><strong>Color:</strong> Roig cirera madura amb ribets violetes.</p>
                      <p style={{ margin: 0 }}><strong>Aroma:</strong> Intens amb fruites vermelles (maduixes, cireres, fruits silvestres), fins matisos especiats i toc de regalèssia.</p>
                      <p style={{ margin: 0 }}><strong>Gust:</strong> Carnós i saborós, tanins dolços marcats, fons de fruita vermella madura i regalèssia. Bona acidesa i persistència.</p>
                      <p style={{ margin: 0 }}><strong>Maridatge:</strong> Carns blanques amb salsa, xai a la planxa o forn, estofats, carns vermelles a la graella, formatges d&apos;ovella i amanides amb fruits secs.</p>
                      <p style={{ margin: 0, fontSize: '13.5px', color: '#e57373' }}>
                        <strong>Premis:</strong> Medalla d&apos;Or (Grenaches du Monde 2026, 2024), Medalla Gran Or GIROVI (2025, 2024).
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: '16px', alignItems: 'center', justifyContent: 'center', paddingTop: '12px', borderTop: '1px solid #222' }}>
                      <img src="/Girovins.jpg" alt="Premi GIROVI" style={{ height: '60px', width: 'auto', objectFit: 'contain', borderRadius: '8px' }} />
                      <img src="/Gernaches.png" alt="Premi Grenaches du Monde" style={{ height: '60px', width: 'auto', objectFit: 'contain', borderRadius: '8px' }} />
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '12px', paddingTop: '6px' }}>
                  <button
                    type="button"
                    onClick={() => goToStep(1)}
                    style={{ ...glassButtonStyle, padding: '13px 26px', fontSize: '14px', minHeight: '48px' }}
                  >
                    ← Enrere
                  </button>
                  <button
                    type="button"
                    onClick={() => goToStep(3)}
                    style={{ ...goldPrimaryButtonStyle, padding: '14px 28px', fontSize: '14px', minHeight: '48px' }}
                  >
                    Següent: Etiquetes →
                  </button>
                </div>
              </section>
            )}

            {/* PAS 3: SELECCIÓ D'ETIQUETES */}
            {currentStep === 3 && (
              <section
                style={{
                  ...glassCardStyle,
                  padding: 'clamp(18px, 4vw, 36px) clamp(12px, 3vw, 28px)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '22px',
                }}
              >
                <div style={{ textAlign: 'center' }}>
                  <span style={{ fontSize: '12px', fontFamily: 'monospace', textTransform: 'uppercase', letterSpacing: '2.5px', color: '#d4af37', fontWeight: 700 }}>
                    Pas 3 de 5
                  </span>
                  <h2 style={{ fontSize: 'clamp(22px, 4.5vw, 34px)', fontFamily: 'serif', margin: '6px 0', color: '#ffffff', textTransform: 'uppercase' }}>
                    Selecciona les teves etiquetes
                  </h2>
                  <p style={{ fontSize: '15px', color: '#cccccc', margin: '0 auto', maxWidth: '720px', lineHeight: 1.5 }}>
                    Tria l&apos;etiqueta i el tipus de vi (Blanc o Negre) per a cada ampolla (<strong style={{ color: '#d4af37' }}>7,50 €</strong> / ampolla, IVA inclòs). Queden <strong style={{ color: '#ffffff' }}>{availableNow}</strong> ampolles en aquesta tirada.
                  </p>
                </div>

                {/* Barra de progrés cap a les 6 ampolles */}
                <div
                  style={{
                    padding: '14px 18px',
                    borderRadius: '18px',
                    textAlign: 'center',
                    backgroundColor: isPersonalizedUnlocked ? 'rgba(34, 197, 94, 0.18)' : 'rgba(234, 179, 8, 0.16)',
                    color: isPersonalizedUnlocked ? '#86efac' : '#fde68a',
                    border: isPersonalizedUnlocked ? '1.5px solid #22c55e' : '1.5px solid #eab308',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <span style={{ fontWeight: 700, fontSize: '14px' }}>
                    {isPersonalizedUnlocked
                      ? 'Enhorabona! Tens la personalització de la contraetiqueta i el certificat PDF amb QR totalment gratuïts.'
                      : `Et ${bottlesNeededForPersonalization === 1 ? 'falta 1 ampolla' : `falten ${bottlesNeededForPersonalization} ampolles`} per desbloquejar la contraetiqueta personalitzada i el certificat PDF amb QR (mínim 6).`}
                  </span>
                  <div style={{ width: '100%', height: '8px', backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: '999px', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${Math.min(100, (totalBottles / 6) * 100)}%`,
                        height: '100%',
                        backgroundColor: isPersonalizedUnlocked ? '#22c55e' : '#d4af37',
                        transition: 'width 0.25s ease',
                      }}
                    />
                  </div>
                </div>

                <div className="elcercle-label-grid">
                  {LABELS.map((item) => {
                    const qty = quantities[item.id] || 0;
                    const activeWine = wineTypes[item.id] || 'BLANC';
                    const isActiveCard = qty > 0;
                    return (
                      <article
                        key={item.id}
                        style={{
                          background: isActiveCard ? 'rgba(212, 175, 55, 0.08)' : 'rgba(8, 8, 8, 0.72)',
                          border: isActiveCard
                            ? `1.5px solid ${activeWine === 'NEGRE' ? '#e57373' : '#d4af37'}`
                            : '1px solid #2f2f2f',
                          borderRadius: '20px',
                          padding: '14px',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          textAlign: 'center',
                          gap: '10px',
                          minWidth: 0,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => openZoom(item.image, `${item.name} · ${item.location}`)}
                          title="Clica per ampliar la imatge"
                          style={{
                            width: '100%',
                            height: '240px',
                            overflow: 'hidden',
                            borderRadius: '14px',
                            cursor: 'pointer',
                            border: 'none',
                            background: 'transparent',
                            padding: 0,
                          }}
                        >
                          <img
                            src={item.image}
                            alt={`Etiqueta ${item.name} (${item.location})`}
                            loading="lazy"
                            decoding="async"
                            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                          />
                        </button>

                        <div>
                          <h3 style={{ fontSize: '18px', fontFamily: 'serif', margin: 0, color: '#ffffff' }}>
                            {item.name}
                          </h3>
                          <p style={{ fontSize: '12px', color: '#d4af37', letterSpacing: '1.2px', margin: '2px 0 0 0', fontWeight: 700, textTransform: 'uppercase' }}>
                            {item.location} · 7,50 €
                          </p>
                        </div>

                        <div style={{ display: 'flex', gap: '6px', width: '100%' }}>
                          <button
                            type="button"
                            onClick={() => handleWineTypeChange(item.id, 'BLANC')}
                            aria-pressed={activeWine === 'BLANC'}
                            style={{
                              flex: 1,
                              minHeight: '40px',
                              padding: '6px 8px',
                              borderRadius: '10px',
                              border: activeWine === 'BLANC' ? '2px solid #d4af37' : '1px solid #444',
                              backgroundColor: activeWine === 'BLANC' ? 'rgba(212,175,55,0.22)' : '#121212',
                              color: '#fff',
                              fontWeight: 700,
                              fontSize: '12px',
                              cursor: 'pointer',
                            }}
                          >
                            Blanc
                          </button>
                          <button
                            type="button"
                            onClick={() => handleWineTypeChange(item.id, 'NEGRE')}
                            aria-pressed={activeWine === 'NEGRE'}
                            style={{
                              flex: 1,
                              minHeight: '40px',
                              padding: '6px 8px',
                              borderRadius: '10px',
                              border: activeWine === 'NEGRE' ? '2px solid #e57373' : '1px solid #444',
                              backgroundColor: activeWine === 'NEGRE' ? 'rgba(229,115,115,0.22)' : '#121212',
                              color: '#fff',
                              fontWeight: 700,
                              fontSize: '12px',
                              cursor: 'pointer',
                            }}
                          >
                            Negre
                          </button>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '14px',
                            backgroundColor: 'rgba(0, 0, 0, 0.7)',
                            padding: '6px 12px',
                            borderRadius: '100px',
                            border: '1px solid rgba(255, 255, 255, 0.2)',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => handleQuantityChange(item.id, -1)}
                            aria-label={`Treure una ampolla de ${item.name}`}
                            style={{ ...glassCircleStyle, fontSize: '20px' }}
                          >
                            &minus;
                          </button>
                          <span
                            aria-live="polite"
                            style={{ fontFamily: 'monospace', fontSize: '20px', width: '28px', color: '#ffffff', fontWeight: 800, textAlign: 'center' }}
                          >
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleQuantityChange(item.id, 1)}
                            aria-label={`Afegir una ampolla de ${item.name}`}
                            style={{ ...glassCircleStyle, fontSize: '20px' }}
                          >
                            +
                          </button>
                        </div>

                        {qty > 0 && (
                          <p style={{ margin: 0, fontSize: '12px', color: activeWine === 'NEGRE' ? '#fca5a5' : '#fde68a' }}>
                            {qty} {qty === 1 ? 'ampolla' : 'ampolles'} en <strong>{activeWine === 'NEGRE' ? 'Vi Negre' : 'Vi Blanc'}</strong> ({formatEur(qty * bottlePrice)})
                          </p>
                        )}
                      </article>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '12px', paddingTop: '6px' }}>
                  <button
                    type="button"
                    onClick={() => goToStep(2)}
                    style={{ ...glassButtonStyle, padding: '13px 26px', fontSize: '14px', minHeight: '48px' }}
                  >
                    ← Enrere
                  </button>
                  <button
                    type="button"
                    onClick={() => goToStep(4)}
                    style={{
                      ...goldPrimaryButtonStyle,
                      padding: '14px 28px',
                      fontSize: '14px',
                      minHeight: '48px',
                      opacity: totalBottles === 0 || !salesOpen ? 0.6 : 1,
                    }}
                  >
                    Següent: Dades →
                  </button>
                </div>
              </section>
            )}

            {/* PAS 4: DADES DE CONTACTE, ENVIAMENT I FACTURACIÓ */}
            {currentStep === 4 && (
              <section
                style={{
                  ...glassCardStyle,
                  padding: 'clamp(18px, 4vw, 36px) clamp(14px, 3vw, 30px)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '22px',
                }}
              >
                <div style={{ textAlign: 'center' }}>
                  <span style={{ fontSize: '12px', fontFamily: 'monospace', textTransform: 'uppercase', letterSpacing: '2.5px', color: '#d4af37', fontWeight: 700 }}>
                    Pas 4 de 5
                  </span>
                  <h2 style={{ fontSize: 'clamp(22px, 4.5vw, 34px)', fontFamily: 'serif', margin: '6px 0', color: '#ffffff', textTransform: 'uppercase' }}>
                    Dades de contacte i enviament
                  </h2>
                  <p style={{ fontSize: '14px', color: '#c4c4c4', margin: 0 }}>
                    Portes <strong>{totalBottles} {totalBottles === 1 ? 'ampolla' : 'ampolles'}</strong> ({formatEur(subtotal)}). Enviament només a la Península.
                  </p>
                </div>

                <form
                  onSubmit={handleStep4Submit}
                  noValidate
                  style={{ display: 'flex', flexDirection: 'column', gap: '18px', width: '100%', minWidth: 0 }}
                >
                  {isPersonalizedUnlocked ? (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                        backgroundColor: 'rgba(212, 175, 55, 0.08)',
                        padding: '18px',
                        borderRadius: '18px',
                        border: '1.5px solid #d4af37',
                        width: '100%',
                      }}
                    >
                      <label htmlFor="customName" style={{ color: '#d4af37', fontWeight: 800, fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.6px' }}>
                        Contraetiqueta personalitzada gratuïta (6+ ampolles desbloquejat)
                      </label>
                      <span style={{ fontSize: '13px', color: '#dddddd' }}>
                        Escriu el nom o dedicatòria exacta que vols imprimir a la contraetiqueta:
                      </span>
                      <input
                        id="customName"
                        type="text"
                        name="customName"
                        className="elcercle-input"
                        value={formData.customName}
                        onChange={handleInputChange}
                        placeholder="Ex. Família Beltrán - Aniversari 2026"
                        style={{ borderColor: '#d4af37', fontWeight: 700 }}
                      />
                    </div>
                  ) : (
                    <div
                      style={{
                        backgroundColor: 'rgba(255,255,255,0.04)',
                        padding: '14px',
                        borderRadius: '14px',
                        border: '1px dashed #555555',
                        textAlign: 'center',
                        color: '#d4d4d4',
                        fontSize: '13.5px',
                      }}
                    >
                      Si afegeixes <strong>{bottlesNeededForPersonalization}</strong> {bottlesNeededForPersonalization === 1 ? 'ampolla més' : 'ampolles més'}, tindràs personalització i certificat PDF amb QR gratis.{' '}
                      <button
                        type="button"
                        onClick={() => goToStep(3)}
                        style={{ background: 'none', border: 'none', color: '#d4af37', fontWeight: 700, textDecoration: 'underline', cursor: 'pointer', padding: 0, font: 'inherit' }}
                      >
                        Afegir ampolles
                      </button>
                    </div>
                  )}

                  <div className="elcercle-form-grid-2">
                    <div className="elcercle-field">
                      <label htmlFor="fullName" className="elcercle-label">
                        Nom i cognoms <span style={{ color: '#d4af37' }}>*</span>
                      </label>
                      <input
                        id="fullName"
                        type="text"
                        name="fullName"
                        className="elcercle-input"
                        value={formData.fullName}
                        onChange={handleInputChange}
                        placeholder="Ex. Marc Vila Serra"
                        autoComplete="name"
                        required
                        aria-invalid={formError?.field === 'fullName' ? 'true' : undefined}
                      />
                    </div>
                    <div className="elcercle-field">
                      <label htmlFor="email" className="elcercle-label">
                        Correu electrònic <span style={{ color: '#d4af37' }}>*</span>
                      </label>
                      <input
                        id="email"
                        type="email"
                        name="email"
                        className="elcercle-input"
                        value={formData.email}
                        onChange={handleInputChange}
                        placeholder="nom@correu.cat"
                        autoComplete="email"
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        required
                        aria-invalid={formError?.field === 'email' ? 'true' : undefined}
                      />
                    </div>
                  </div>

                  <div className="elcercle-field">
                    <label htmlFor="address" className="elcercle-label">
                      Adreça d&apos;enviament (carrer i número) <span style={{ color: '#d4af37' }}>*</span>
                    </label>
                    <input
                      id="address"
                      type="text"
                      name="address"
                      className="elcercle-input"
                      value={formData.address}
                      onChange={handleInputChange}
                      placeholder="Ex. Carrer Major, 12, 2n 1a"
                      autoComplete="street-address"
                      required
                      aria-invalid={formError?.field === 'address' ? 'true' : undefined}
                    />
                  </div>

                  <div className="elcercle-form-grid-3">
                    <div className="elcercle-field">
                      <label htmlFor="city" className="elcercle-label">
                        Població <span style={{ color: '#d4af37' }}>*</span>
                      </label>
                      <input
                        id="city"
                        type="text"
                        name="city"
                        className="elcercle-input"
                        value={formData.city}
                        onChange={handleInputChange}
                        placeholder="Ex. Girona"
                        autoComplete="address-level2"
                        required
                        aria-invalid={formError?.field === 'city' ? 'true' : undefined}
                      />
                    </div>
                    <div className="elcercle-field">
                      <label htmlFor="postalCode" className="elcercle-label">
                        Codi postal <span style={{ color: '#d4af37' }}>*</span>
                      </label>
                      <input
                        id="postalCode"
                        type="text"
                        name="postalCode"
                        className="elcercle-input"
                        value={formData.postalCode}
                        onChange={handleInputChange}
                        placeholder="17001"
                        inputMode="numeric"
                        maxLength={5}
                        autoComplete="postal-code"
                        required
                        aria-invalid={formError?.field === 'postalCode' ? 'true' : undefined}
                      />
                    </div>
                    <div className="elcercle-field">
                      <label htmlFor="phone" className="elcercle-label">
                        Telèfon <span style={{ color: '#d4af37' }}>*</span>
                      </label>
                      <input
                        id="phone"
                        type="tel"
                        name="phone"
                        className="elcercle-input"
                        value={formData.phone}
                        onChange={handleInputChange}
                        placeholder="600 000 000"
                        autoComplete="tel"
                        required
                        aria-invalid={formError?.field === 'phone' ? 'true' : undefined}
                      />
                    </div>
                  </div>

                  {nonPeninsula && (
                    <div
                      role="alert"
                      style={{
                        padding: '12px 14px',
                        borderRadius: '12px',
                        backgroundColor: 'rgba(248, 113, 113, 0.14)',
                        border: '1px solid #f87171',
                        color: '#fecaca',
                        fontSize: '13.5px',
                      }}
                    >
                      Aquest codi postal pertany fora de la Península (Illes Balears, Canàries, Ceuta o Melilla). De moment només enviem a la Península. Per a enviaments especials, truca al <strong>640 543 626</strong>.
                    </div>
                  )}

                  {/* --- SELECCIÓ DE TRANSPORTISTA (tarifes reals de Packlink) --- */}
                  <div style={{ borderTop: '1px solid #333', paddingTop: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '14px', fontWeight: 700, color: '#d4af37', textTransform: 'uppercase' }}>
                        Tria com vols rebre la comanda
                      </span>
                      {shippingLoading && (
                        <span style={{ fontSize: '12.5px', color: '#cfcfcf' }}>Carregant tarifes…</span>
                      )}
                    </div>

                    {!/^\d{5}$/.test(formData.postalCode) && (
                      <p style={{ margin: 0, fontSize: '13px', color: '#b5b5b5' }}>
                        Introdueix un codi postal de 5 xifres (Península) per veure els transportistes i preus disponibles en directe (a domicili o en punt de recollida).
                      </p>
                    )}

                    {/^\d{5}$/.test(formData.postalCode) && totalBottles > 0 && !nonPeninsula && (
                      <>
                        {shippingFallback && (
                          <span style={{ fontSize: '13px', color: '#fde68a' }}>
                            Enviament estàndard. No hem pogut consultar les tarifes en aquest moment.
                          </span>
                        )}

                        {(['home', 'pickup'] as const).map((kind) => {
                          const options = shippingGroups?.[kind] ?? [];
                          if (options.length === 0) return null;
                          return (
                            <div key={kind} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                              <span style={{ fontSize: '12px', color: '#bdbdbd', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>
                                {kind === 'home' ? 'A DOMICILI' : 'RECOLLIDA EN PUNT'}
                              </span>
                              <div className="elcercle-form-grid-2">
                                {options.map((option) => {
                                  const checked = selectedShippingId === option.id;
                                  return (
                                    <label
                                      key={option.id}
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '10px',
                                        cursor: 'pointer',
                                        backgroundColor: checked ? 'rgba(212, 175, 55, 0.14)' : '#0a0a0a',
                                        border: checked ? '1.5px solid #d4af37' : '1px solid #333',
                                        borderRadius: '14px',
                                        padding: '12px',
                                        minHeight: '52px',
                                      }}
                                    >
                                      <input
                                        type="radio"
                                        name="shippingOption"
                                        checked={checked}
                                        onChange={() => setSelectedShippingId(option.id)}
                                        style={{ accentColor: '#d4af37', flexShrink: 0, width: '18px', height: '18px' }}
                                      />
                                      <span style={{ display: 'flex', flexDirection: 'column', gap: '2px', flex: 1, minWidth: 0 }}>
                                        <span style={{ fontSize: '14px', color: '#ffffff', fontWeight: 600 }}>
                                          {option.label}
                                        </span>
                                        <span style={{ fontSize: '12px', color: '#b5b5b5' }}>
                                          {option.transitHours ? `Trànsit orientatiu: ${option.transitHours} h` : 'Termini orientatiu: 3–7 dies laborables'}
                                        </span>
                                      </span>
                                      <span style={{ fontSize: '15px', fontWeight: 800, color: '#d4af37', whiteSpace: 'nowrap' }}>
                                        {formatEur(option.priceCents / 100)}
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </>
                    )}
                  </div>

                  {/* --- SECCIÓ DE DADES DE FACTURACIÓ --- */}
                  <div style={{ borderTop: '1px solid #333', paddingTop: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <label
                      htmlFor="needsInvoice"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        cursor: 'pointer',
                        fontSize: '14px',
                        fontWeight: 700,
                        color: '#d4af37',
                        backgroundColor: formData.needsInvoice ? 'rgba(212,175,55,0.12)' : 'rgba(255,255,255,0.03)',
                        border: formData.needsInvoice ? '1px solid #d4af37' : '1px solid #333',
                        borderRadius: '14px',
                        padding: '12px 14px',
                      }}
                    >
                      <input
                        id="needsInvoice"
                        type="checkbox"
                        name="needsInvoice"
                        checked={formData.needsInvoice}
                        aria-expanded={formData.needsInvoice}
                        aria-controls="invoice-fields-panel"
                        onChange={handleInputChange}
                        style={{ width: '20px', height: '20px', accentColor: '#d4af37', cursor: 'pointer', flexShrink: 0 }}
                      />
                      <span>Necessito factura amb dades fiscals (Empresa / Autònom)</span>
                    </label>

                    {formData.needsInvoice && (
                      <div
                        id="invoice-fields-panel"
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '14px',
                          backgroundColor: '#0a0a0a',
                          padding: '16px',
                          borderRadius: '16px',
                          border: '1px solid rgba(212,175,55,0.45)',
                        }}
                      >
                        <div className="elcercle-form-grid-2">
                          <div className="elcercle-field">
                            <label htmlFor="invoiceName" className="elcercle-label">
                              Raó social / Nom fiscal <span style={{ color: '#d4af37' }}>*</span>
                            </label>
                            <input
                              id="invoiceName"
                              type="text"
                              name="invoiceName"
                              className="elcercle-input"
                              value={formData.invoiceName}
                              onChange={handleInputChange}
                              placeholder="Ex. Restaurant Can Serra S.L."
                              aria-invalid={formError?.field === 'invoiceName' ? 'true' : undefined}
                            />
                          </div>
                          <div className="elcercle-field">
                            <label htmlFor="taxId" className="elcercle-label">
                              NIF / CIF <span style={{ color: '#d4af37' }}>*</span>
                            </label>
                            <input
                              id="taxId"
                              type="text"
                              name="taxId"
                              className="elcercle-input"
                              value={formData.taxId}
                              onChange={handleInputChange}
                              placeholder="Ex. B12345678"
                              aria-invalid={formError?.field === 'taxId' ? 'true' : undefined}
                            />
                          </div>
                        </div>
                        <div className="elcercle-field">
                          <label htmlFor="invoiceAddress" className="elcercle-label">
                            Adreça fiscal (si és diferent de la d&apos;enviament)
                          </label>
                          <input
                            id="invoiceAddress"
                            type="text"
                            name="invoiceAddress"
                            className="elcercle-input"
                            value={formData.invoiceAddress}
                            onChange={handleInputChange}
                            placeholder="Opcional"
                          />
                        </div>
                        <div className="elcercle-form-grid-2">
                          <div className="elcercle-field">
                            <label htmlFor="invoiceCity" className="elcercle-label">
                              Població fiscal
                            </label>
                            <input
                              id="invoiceCity"
                              type="text"
                              name="invoiceCity"
                              className="elcercle-input"
                              value={formData.invoiceCity}
                              onChange={handleInputChange}
                              placeholder="Opcional"
                            />
                          </div>
                          <div className="elcercle-field">
                            <label htmlFor="invoicePostalCode" className="elcercle-label">
                              Codi postal fiscal
                            </label>
                            <input
                              id="invoicePostalCode"
                              type="text"
                              name="invoicePostalCode"
                              className="elcercle-input"
                              value={formData.invoicePostalCode}
                              onChange={handleInputChange}
                              inputMode="numeric"
                              maxLength={5}
                              placeholder="Opcional"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {formError && (
                    <div
                      role="alert"
                      aria-live="assertive"
                      style={{
                        padding: '12px 16px',
                        borderRadius: '12px',
                        backgroundColor: 'rgba(248, 113, 113, 0.14)',
                        border: '1px solid #f87171',
                        color: '#fecaca',
                        fontSize: '14px',
                        fontWeight: 600,
                      }}
                    >
                      {formError.message}
                    </div>
                  )}

                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '12px', paddingTop: '6px' }}>
                    <button
                      type="button"
                      onClick={() => goToStep(3)}
                      style={{ ...glassButtonStyle, padding: '13px 26px', fontSize: '14px', minHeight: '48px' }}
                    >
                      ← Enrere
                    </button>
                    <button
                      type="submit"
                      style={{
                        ...goldPrimaryButtonStyle,
                        padding: '14px 28px',
                        fontSize: '14px',
                        minHeight: '48px',
                      }}
                    >
                      Següent: Resum →
                    </button>
                  </div>
                </form>
              </section>
            )}

            {/* PAS 5: RESUM COMPLET I PAGAMENT */}
            {currentStep === 5 && (
              <section
                style={{
                  ...glassCardStyle,
                  padding: 'clamp(18px, 4vw, 36px) clamp(14px, 3vw, 30px)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '20px',
                }}
              >
                <div style={{ textAlign: 'center' }}>
                  <span style={{ fontSize: '12px', fontFamily: 'monospace', textTransform: 'uppercase', letterSpacing: '2.5px', color: '#d4af37', fontWeight: 700 }}>
                    Pas 5 de 5
                  </span>
                  <h2 style={{ fontSize: 'clamp(22px, 4.5vw, 34px)', fontFamily: 'serif', margin: '6px 0', color: '#ffffff', textTransform: 'uppercase' }}>
                    Resum de la comanda
                  </h2>
                </div>

                {/* Desglosse detallat d'articles */}
                <div
                  style={{
                    backgroundColor: '#0a0a0a',
                    borderRadius: '20px',
                    padding: 'clamp(14px, 3vw, 24px)',
                    border: '1px solid #2c2c2c',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '14px',
                    fontSize: '15px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #222', paddingBottom: '8px' }}>
                    <strong style={{ color: '#d4af37', fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                      Ampolles seleccionades ({totalBottles})
                    </strong>
                    <button
                      type="button"
                      onClick={() => goToStep(3)}
                      style={{ background: 'none', border: 'none', color: '#d4af37', fontSize: '13px', textDecoration: 'underline', cursor: 'pointer', padding: 0 }}
                    >
                      Editar
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {selectedItems.map((item) => (
                      <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', fontSize: '14px' }}>
                        <span style={{ color: '#eaeaea' }}>
                          {item.quantity} × <strong>{item.name}</strong> ({item.wineType === 'NEGRE' ? 'Vi Negre' : 'Vi Blanc'})
                        </span>
                        <span style={{ fontWeight: 700, color: '#ffffff', whiteSpace: 'nowrap' }}>
                          {formatEur(item.quantity * bottlePrice)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {isPersonalizedUnlocked && (formData.customName || formData.fullName) && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', color: '#d4af37', fontSize: '14px', borderTop: '1px solid #222', paddingTop: '10px', flexWrap: 'wrap' }}>
                      <span>Contraetiqueta personalitzada:</span>
                      <span style={{ fontWeight: 700 }}>{formData.customName || formData.fullName}</span>
                    </div>
                  )}

                  {/* Dades d'enviament */}
                  <div style={{ borderTop: '1px solid #222', paddingTop: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap' }}>
                    <div style={{ fontSize: '13.5px', color: '#d0d0d0', lineHeight: 1.5 }}>
                      <strong style={{ color: '#d4af37', display: 'block', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: '2px' }}>
                        Dades d&apos;enviament
                      </strong>
                      <div>{formData.fullName}</div>
                      <div>{formData.address}</div>
                      <div>{formData.postalCode} {formData.city}</div>
                      <div>{formData.email} · {formData.phone}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => goToStep(4)}
                      style={{ background: 'none', border: 'none', color: '#d4af37', fontSize: '13px', textDecoration: 'underline', cursor: 'pointer', padding: 0 }}
                    >
                      Editar dades
                    </button>
                  </div>

                  {formData.needsInvoice && (
                    <div style={{ color: '#d4af37', fontSize: '13.5px', borderTop: '1px solid #222', paddingTop: '10px' }}>
                      <div>Factura a: <strong>{formData.invoiceName}</strong> (NIF/CIF: {formData.taxId})</div>
                      <div style={{ color: '#b5b5b5', fontSize: '12.5px' }}>
                        {formData.invoiceAddress || formData.address}, {formData.invoicePostalCode || formData.postalCode} {formData.invoiceCity || formData.city}
                      </div>
                    </div>
                  )}

                  {/* Imports */}
                  <div style={{ borderTop: '1px solid #222', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '15px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#d0d0d0' }}>Subtotal ampolles ({totalBottles}):</span>
                      <span style={{ fontWeight: 700, color: '#ffffff' }}>{formatEur(subtotal)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                      <span style={{ color: '#d0d0d0' }}>
                        Despeses d&apos;enviament
                        {selectedShipping ? ` (${selectedShipping.kind === 'pickup' ? 'Recollida en punt' : 'A domicili'} · ${selectedShipping.label})` : ' (Enviament estàndard)'}:
                      </span>
                      <span style={{ fontWeight: 700, color: '#ffffff', whiteSpace: 'nowrap' }}>{formatEur(shippingCost)}</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 'clamp(20px, 4.5vw, 26px)', fontWeight: 800, borderTop: '1px solid #3c3c3c', paddingTop: '14px' }}>
                    <span>Total a pagar:</span>
                    <span style={{ color: '#d4af37' }}>{formatEur(grandTotal)}</span>
                  </div>

                  <p style={{ margin: 0, fontSize: '12.5px', color: '#bdbdbd', textAlign: 'center', lineHeight: 1.5 }}>
                    <strong>IVA inclòs.</strong> Lliurament estimat: {selectedShipping?.transitHours ? `${selectedShipping.transitHours} h orientatives` : '3 a 7 dies laborables'} (només Península). Si alguna ampolla arriba trencada, te la substituïm o et retornem l&apos;import (14 dies per avisar).
                  </p>
                </div>

                {/* Condicions */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', backgroundColor: '#0a0a0a', border: '1px solid #2c2c2c', borderRadius: '18px', padding: '16px' }}>
                  <label style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', cursor: 'pointer', fontSize: '13.5px', color: '#e0e0e0', lineHeight: 1.55 }}>
                    <input
                      type="checkbox"
                      checked={acceptsTerms}
                      onChange={(event) => setAcceptsTerms(event.target.checked)}
                      style={{ width: '20px', height: '20px', accentColor: '#d4af37', marginTop: '2px', cursor: 'pointer', flexShrink: 0 }}
                    />
                    <span>
                      Accepto les{' '}
                      <a href="/condiciones" target="_blank" rel="noreferrer" style={{ color: '#d4af37' }}>condicions de compra</a>, la{' '}
                      <a href="/privacidad" target="_blank" rel="noreferrer" style={{ color: '#d4af37' }}>política de privacitat</a> i el{' '}
                      <a href="/desistimiento" target="_blank" rel="noreferrer" style={{ color: '#d4af37' }}>dret de desistiment</a>. Confirmo que sóc major de 18 anys.
                    </span>
                  </label>
                  <label style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', cursor: 'pointer', fontSize: '13.5px', color: '#b5b5b5', lineHeight: 1.55 }}>
                    <input
                      type="checkbox"
                      checked={marketingConsent}
                      onChange={(event) => setMarketingConsent(event.target.checked)}
                      style={{ width: '20px', height: '20px', accentColor: '#d4af37', marginTop: '2px', cursor: 'pointer', flexShrink: 0 }}
                    />
                    <span>Vull rebre novetats d&apos;El Cercle i properes edicions (opcional).</span>
                  </label>
                </div>

                {totalBottles > availableNow ? (
                  <p aria-live="polite" style={{ margin: 0, color: '#f87171', fontSize: '13.5px', textAlign: 'center', fontWeight: 600 }}>
                    Només queden {availableNow} ampolles. Redueix la quantitat abans de pagar.
                  </p>
                ) : null}

                {checkoutError ? (
                  <p
                    role="alert"
                    aria-live="assertive"
                    style={{
                      margin: 0,
                      padding: '12px 16px',
                      borderRadius: '12px',
                      backgroundColor: 'rgba(248, 113, 113, 0.14)',
                      border: '1px solid #f87171',
                      color: '#fecaca',
                      fontSize: '14px',
                      lineHeight: 1.5,
                      textAlign: 'center',
                    }}
                  >
                    {checkoutError}
                  </p>
                ) : null}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <button
                    type="button"
                    onClick={handleStripeCheckout}
                    disabled={loadingPayment || !acceptsTerms || !salesOpen || !orderValid}
                    style={{
                      ...goldPrimaryButtonStyle,
                      padding: '16px 20px',
                      fontSize: '15px',
                      minHeight: '54px',
                      opacity: loadingPayment || !acceptsTerms || !salesOpen || !orderValid ? 0.45 : 1,
                      cursor: loadingPayment || !acceptsTerms || !salesOpen || !orderValid ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {loadingPayment ? 'Obrint passarel·la segura...' : `Pagar ${formatEur(grandTotal)} amb targeta`}
                  </button>
                  <button
                    type="button"
                    onClick={handleStripeCheckout}
                    disabled={loadingPayment || !acceptsTerms || !salesOpen || !orderValid}
                    style={{
                      ...glassButtonStyle,
                      padding: '15px 20px',
                      fontSize: '14.5px',
                      minHeight: '50px',
                      opacity: loadingPayment || !acceptsTerms || !salesOpen || !orderValid ? 0.45 : 1,
                      cursor: loadingPayment || !acceptsTerms || !salesOpen || !orderValid ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {loadingPayment ? 'Obrint passarel·la...' : 'Apple Pay / Google Pay'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setManualError(null);
                      setBizumModal(true);
                    }}
                    disabled={!acceptsTerms || !salesOpen || !orderValid}
                    style={{
                      ...glassButtonStyle,
                      padding: '15px 20px',
                      fontSize: '14.5px',
                      minHeight: '50px',
                      backgroundColor: 'rgba(0, 168, 150, 0.25)',
                      border: '1.5px solid #00a896',
                      opacity: !acceptsTerms || !salesOpen || !orderValid ? 0.45 : 1,
                      cursor: !acceptsTerms || !salesOpen || !orderValid ? 'not-allowed' : 'pointer',
                    }}
                  >
                    Pagar amb Bizum
                  </button>
                  <p
                    style={{
                      margin: 0,
                      fontSize: '13px',
                      color: '#d6d6d6',
                      lineHeight: 1.55,
                      textAlign: 'center',
                      backgroundColor: 'rgba(255,255,255,0.05)',
                      border: '1px solid #333333',
                      borderRadius: '12px',
                      padding: '10px 14px',
                    }}
                  >
                    🔒 Si pagues amb targeta, el teu banc et pot demanar un codi de confirmació al mòbil (3D Secure). El càrrec es fa de forma segura via Stripe.
                  </p>
                  {!acceptsTerms ? (
                    <p style={{ margin: 0, color: '#a8a8a8', fontSize: '12.5px', textAlign: 'center' }}>
                      Marca la casella de condicions per activar el pagament.
                    </p>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={() => goToStep(4)}
                  style={{ ...glassButtonStyle, padding: '12px 28px', fontSize: '14px', alignSelf: 'center', minHeight: '46px' }}
                >
                  ← Enrere
                </button>
              </section>
            )}
          </main>

          <SiteFooter />
        </div>

        {/* BARRA FIXA DE CARRET AL PAS 3 */}
        {currentStep === 3 && totalBottles > 0 && (
          <div className="elcercle-sticky-cart" role="region" aria-label="Resum ràpid del carret">
            <div className="elcercle-sticky-cart-inner">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                <span style={{ fontSize: '15px', fontWeight: 800, color: '#ffffff' }}>
                  {totalBottles} {totalBottles === 1 ? 'ampolla' : 'ampolles'} · <span style={{ color: '#d4af37' }}>{formatEur(subtotal)}</span>
                </span>
                <span style={{ fontSize: '12px', color: isPersonalizedUnlocked ? '#86efac' : '#fde68a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {isPersonalizedUnlocked
                    ? 'Personalització i certificat PDF gratis'
                    : `Falten ${bottlesNeededForPersonalization} per personalitzar gratis`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => goToStep(4)}
                disabled={!salesOpen}
                style={{
                  ...goldPrimaryButtonStyle,
                  padding: '12px 20px',
                  fontSize: '13px',
                  minHeight: '46px',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  opacity: !salesOpen ? 0.5 : 1,
                }}
              >
                Continuar →
              </button>
            </div>
          </div>
        )}

        {/* MODAL DE BIZUM */}
        {bizumModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Pagament amb Bizum"
            onClick={(e) => {
              if (e.target === e.currentTarget && !manualLoading) setBizumModal(false);
            }}
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(0,0,0,0.92)',
              backdropFilter: 'blur(16px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 1000,
              padding: '20px',
            }}
          >
            <div style={{ ...glassCardStyle, padding: '28px 22px', maxWidth: '480px', width: '100%', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <span style={{ fontSize: '42px' }}>📲</span>
              <h3 style={{ fontSize: '24px', fontFamily: 'serif', margin: 0, color: manualOrder ? '#4ade80' : '#00a896', textTransform: 'uppercase' }}>
                {manualOrder ? 'Comanda reservada' : 'Pagament amb Bizum'}
              </h3>

              {manualOrder ? (
                <>
                  <p style={{ fontSize: '14.5px', color: '#dddddd', lineHeight: 1.6, margin: 0 }}>
                    Hem reservat les teves ampolles. Ara fes el Bizum de{' '}
                    <strong style={{ color: '#ffffff' }}>{formatEur(manualOrder.total / 100)}</strong> al número:
                  </p>
                  <div style={{ backgroundColor: '#000', border: '2px solid #00a896', padding: '12px', borderRadius: '14px', fontSize: '24px', fontWeight: 800, color: '#00a896', letterSpacing: '2px' }}>
                    640 543 624
                  </div>
                  <div style={{ backgroundColor: '#111111', border: '1px solid #333333', borderRadius: '12px', padding: '12px', textAlign: 'left', fontSize: '13.5px', color: '#cccccc', lineHeight: 1.7 }}>
                    <div><strong style={{ color: '#d4af37' }}>Concepte:</strong> {manualOrder.id}</div>
                    <div><strong style={{ color: '#d4af37' }}>Import:</strong> {formatEur(manualOrder.total / 100)}</div>
                    <div><strong style={{ color: '#d4af37' }}>Referència:</strong> {manualOrder.id}</div>
                  </div>
                  <p style={{ fontSize: '13px', color: '#facc15', lineHeight: 1.55, margin: 0 }}>
                    Quan verifiquem l&apos;arribada del Bizum, assignarem els números de sèrie i t&apos;enviarem la confirmació per correu. Si no el rebem en 48 h, la reserva caducarà.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setBizumModal(false);
                      setManualOrder(null);
                      setCurrentStep(1);
                      setQuantities(INITIAL_QUANTITIES);
                    }}
                    style={{ ...goldPrimaryButtonStyle, padding: '14px', fontSize: '14px', minHeight: '48px' }}
                  >
                    Entesos, tornar a l&apos;inici
                  </button>
                </>
              ) : (
                <>
                  <p style={{ fontSize: '15px', color: '#ffffff', lineHeight: 1.6, margin: 0 }}>
                    Per finalitzar la comanda de <strong>{formatEur(grandTotal)}</strong>, fes un Bizum (només pagaments) al número:
                  </p>
                  <div style={{ backgroundColor: '#000', border: '2px solid #00a896', padding: '12px', borderRadius: '14px', fontSize: '24px', fontWeight: 800, color: '#00a896', letterSpacing: '2px' }}>
                    640 543 624
                  </div>
                  <div style={{ backgroundColor: '#111111', border: '1px solid #333333', borderRadius: '12px', padding: '12px', textAlign: 'left', fontSize: '13.5px', color: '#cccccc', lineHeight: 1.7 }}>
                    <div><strong style={{ color: '#d4af37' }}>Import:</strong> {formatEur(grandTotal)}</div>
                    <div><strong style={{ color: '#d4af37' }}>Concepte:</strong> {formData.fullName || 'El teu nom i cognoms'}</div>
                  </div>
                  <p style={{ fontSize: '12.5px', color: '#fde68a', margin: 0, lineHeight: 1.55 }}>
                    Molt important: indica el teu nom i cognoms complets al concepte del Bizum. Verificarem el pagament i confirmarem la comanda per correu. Dubtes / WhatsApp: 640 543 626.
                  </p>
                  {manualError ? (
                    <p style={{ fontSize: '13px', color: '#f87171', margin: 0 }}>{manualError}</p>
                  ) : null}
                  <button
                    type="button"
                    onClick={handleManualOrder}
                    disabled={manualLoading}
                    style={{ ...goldPrimaryButtonStyle, padding: '14px', fontSize: '14px', minHeight: '48px', opacity: manualLoading ? 0.6 : 1 }}
                  >
                    {manualLoading ? 'Reservant comanda...' : 'He fet el Bizum · Reservar comanda'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBizumModal(false)}
                    style={{ background: 'transparent', border: '1px solid #555555', color: '#cccccc', padding: '10px', borderRadius: '100px', cursor: 'pointer', fontSize: '13px' }}
                  >
                    Enrere
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* MODAL DE ZOOM D'ETIQUETA */}
        {selectedImage && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={selectedImageAlt}
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedImage(null);
            }}
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(0,0,0,0.92)',
              backdropFilter: 'blur(16px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 1000,
              padding: '20px',
            }}
          >
            <div style={{ position: 'relative', maxWidth: '90vw', maxHeight: '88vh', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                aria-label="Tancar imatge ampliada"
                onClick={() => setSelectedImage(null)}
                style={{
                  position: 'absolute',
                  top: '-46px',
                  right: 0,
                  background: 'rgba(255,255,255,0.2)',
                  border: '2px solid rgba(255,255,255,0.85)',
                  color: '#fff',
                  width: '40px',
                  height: '40px',
                  borderRadius: '50%',
                  fontSize: '20px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                &times;
              </button>
              <img
                src={selectedImage}
                alt={selectedImageAlt}
                style={{ maxWidth: '100%', maxHeight: '78vh', objectFit: 'contain', borderRadius: '16px', border: '1px solid #444' }}
              />
              <span style={{ fontSize: '14px', color: '#d4af37', fontWeight: 700 }}>{selectedImageAlt}</span>
            </div>
          </div>
        )}

        {/* MODAL FINAL */}
        {orderComplete && (
          <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.95)', backdropFilter: 'blur(16px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px', zIndex: 1000 }}>
            <div style={{ ...glassCardStyle, padding: '36px 28px', maxWidth: '500px', width: '100%', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <span style={{ fontSize: '52px' }}>🍷</span>
              <h3 style={{ fontSize: '28px', fontFamily: 'serif', margin: 0, color: '#ffffff' }}>Moltes gràcies!</h3>
              <p style={{ fontSize: '15px', color: '#cccccc', lineHeight: 1.6, margin: 0 }}>
                La teva comanda d&apos;<strong>EL CERCLE</strong> ha estat confirmada. T'enviem el comprovant per correu electrònic. A partir de 6 ampolles o més, rebràs també el certificat oficial de propietat en PDF (amb el codi QR imprès de l&apos;experiència de Realitat Augmentada) i la contraetiqueta personalitzada.
              </p>
              <button
                type="button"
                onClick={() => {
                  setOrderComplete(false);
                  setCurrentStep(1);
                }}
                style={{ ...goldPrimaryButtonStyle, padding: '14px 28px', fontSize: '14px', minHeight: '48px' }}
              >
                Tancar i tornar a l&apos;inici
              </button>
            </div>
          </div>
        )}

        {/* BANNER DE COOKIES (només un cop verificada l'edat per no apilar dos avisos) */}
        {ageVerified && !cookiesChoice && (
          <div
            className="cookie-banner"
            style={{
              position: 'fixed',
              bottom: 0,
              left: 0,
              right: 0,
              backgroundColor: 'rgba(10, 10, 10, 0.97)',
              borderTop: '1px solid #333333',
              padding: '10px 16px calc(10px + env(safe-area-inset-bottom, 0px)) 16px',
              zIndex: 9000,
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px 16px',
              boxShadow: '0 -6px 18px rgba(0,0,0,0.85)',
            }}
          >
            <p style={{ fontSize: '12px', color: '#dddddd', margin: 0, maxWidth: '720px', lineHeight: 1.45, textAlign: 'center' }}>
              Usem cookies tècniques necessàries i, només si les acceptes, cookies d&apos;anàlisi (Google Analytics).
            </p>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => handleCookies('all')}
                style={{
                  backgroundColor: '#d4af37',
                  color: '#111111',
                  border: 'none',
                  padding: '8px 16px',
                  borderRadius: '18px',
                  fontWeight: 800,
                  fontSize: '12px',
                  cursor: 'pointer',
                  textTransform: 'uppercase',
                  minHeight: '36px',
                }}
              >
                Accepta
              </button>
              <button
                type="button"
                onClick={() => handleCookies('necessary')}
                style={{
                  backgroundColor: 'transparent',
                  color: '#ffffff',
                  border: '1px solid #777777',
                  padding: '8px 16px',
                  borderRadius: '18px',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: 'pointer',
                  textTransform: 'uppercase',
                  minHeight: '36px',
                }}
              >
                Només necessàries
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
