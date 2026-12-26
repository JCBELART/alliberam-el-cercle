/**
 * Format dels números fiscals (purs, sense dependències de servidor).
 *
 * Es manté separat de la resta perquè es pugui provar amb tests unitaris.
 *
 * Numeració: sèrie + any + correlatiu de 6 dígits, per exemple `A-2026-000001`.
 * Les factures antigues (`FC-2026-XXXXXX`, basades en l'ID del pedido) NO es
 * renumeren: la sèrie `A` s'obre nova per no repetir ni saltar números dins
 * d'una mateixa sèrie.
 */

export type FiscalDocumentKind = 'invoice' | 'creditNote';

/** Sèrie utilitzada per a cada tipus de document. */
export const FISCAL_SERIES: Record<FiscalDocumentKind, string> = {
  invoice: 'A',
  creditNote: 'R',
};

/** Nombre de dígits del correlatiu dins de la sèrie. */
export const FISCAL_SEQUENCE_DIGITS = 6;

export function fiscalCounterKey(kind: FiscalDocumentKind, year: number): string {
  return `${FISCAL_SERIES[kind]}-${year}`;
}

export function formatFiscalNumber(
  kind: FiscalDocumentKind,
  year: number,
  sequence: number
): string {
  if (!Number.isInteger(year) || year < 2000 || year > 2999) {
    throw new Error(`Any fiscal no vàlid: ${year}`);
  }
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new Error(`Correlatiu no vàlid: ${sequence}`);
  }
  const series = FISCAL_SERIES[kind];
  const padded = String(sequence).padStart(FISCAL_SEQUENCE_DIGITS, '0');
  return `${series}-${year}-${padded}`;
}

export interface ParsedFiscalNumber {
  kind: FiscalDocumentKind;
  year: number;
  sequence: number;
}

/** Retorna les parts d'un número fiscal, o `null` si no és d'aquest format. */
export function parseFiscalNumber(value: string): ParsedFiscalNumber | null {
  const match = /^([AR])-(\d{4})-(\d{6,})$/.exec(value);
  if (!match) return null;
  const kind: FiscalDocumentKind = match[1] === 'R' ? 'creditNote' : 'invoice';
  return {
    kind,
    year: Number(match[2]),
    sequence: Number(match[3]),
  };
}
