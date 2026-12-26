'use client';

import React, { useState } from 'react';

const fieldStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  minHeight: '48px',
  padding: '12px 14px',
  borderRadius: '10px',
  border: '1px solid #3a3a3a',
  background: '#111111',
  color: '#ffffff',
  fontSize: '16px',
};

const labelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '6px',
  fontSize: '13px',
  color: '#c2c2c2',
  letterSpacing: '0.5px',
};

export default function ErasureRequestForm() {
  const [email, setEmail] = useState('');
  const [orderId, setOrderId] = useState('');
  const [name, setName] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ reference?: string; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch('/api/privacy/erasure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, orderId, name, reason }),
      });
      const data = await response.json();
      if (!response.ok || data?.success === false) {
        throw new Error(data?.error || 'No hem pogut registrar la sol·licitud.');
      }
      setResult({
        reference: data?.reference,
        message:
          data?.message ||
          'Hem rebut la teva sol·licitud. La farem efectiva en un termini màxim d’un mes.',
      });
      setEmail('');
      setOrderId('');
      setName('');
      setReason('');
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : 'No hem pogut registrar la sol·licitud.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <h2 style={{ fontSize: '18px', margin: 0, color: '#ffffff' }}>
          Sol·licitar la supressió de les meves dades
        </h2>
        <p style={{ margin: 0, color: '#c2c2c2', fontSize: '14.5px', lineHeight: 1.75 }}>
          Pots demanar que esborrem les teves dades personals (nom, correu, telèfon i adreça) en
          qualsevol moment. Conservarem únicament les factures que la normativa fiscal ens obliga a
          guardar. També pots escriure&apos;ns a{' '}
          <a href="mailto:joancarlesdisseny@hotmail.com" style={{ color: '#d4af37' }}>
            joancarlesdisseny@hotmail.com
          </a>
          .
        </p>
      </div>

      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <label style={labelStyle}>
          Correu electrònic de la comanda *
          <input
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            style={{ ...fieldStyle, textTransform: 'none' }}
          />
        </label>

        <label style={labelStyle}>
          Número de comanda (opcional)
          <input
            type="text"
            value={orderId}
            onChange={(event) => setOrderId(event.target.value)}
            placeholder="ALB-2026-XXXXXX"
            autoComplete="off"
            style={fieldStyle}
          />
        </label>

        <label style={labelStyle}>
          Nom que vas fer servir (opcional)
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="name"
            style={fieldStyle}
          />
        </label>

        <label style={labelStyle}>
          Motiu o comentari (opcional)
          <textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            style={{ ...fieldStyle, resize: 'vertical' }}
          />
        </label>

        <button
          type="submit"
          disabled={busy}
          style={{
            minHeight: '52px',
            padding: '16px 24px',
            borderRadius: '100px',
            border: '1px solid #d4af37',
            background: '#d4af37',
            color: '#111111',
            fontWeight: 700,
            fontSize: '15px',
            letterSpacing: '1px',
            cursor: busy ? 'not-allowed' : 'pointer',
            opacity: busy ? 0.6 : 1,
          }}
        >
          {busy ? 'ENVIANT...' : 'ENVIAR SOL·LICITUD'}
        </button>

        <p style={{ margin: 0, fontSize: '12px', color: '#9a9a9a' }}>
          * Camp obligatori. Et respondrem al mateix correu.
        </p>
      </form>

      {result ? (
        <div
          role="status"
          aria-live="polite"
          style={{
            padding: '14px 16px',
            borderRadius: '12px',
            border: '1px solid #2f6b45',
            background: 'rgba(74, 222, 128, 0.1)',
            color: '#bbf7d0',
            fontSize: '14px',
            lineHeight: 1.6,
          }}
        >
          <p style={{ margin: 0 }}>{result.message}</p>
          {result.reference ? (
            <p style={{ margin: '6px 0 0 0', fontSize: '13px' }}>
              Referència: <strong>{result.reference}</strong>
            </p>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p role="alert" aria-live="assertive" style={{ margin: 0, color: '#fca5a5', fontSize: '14px' }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
