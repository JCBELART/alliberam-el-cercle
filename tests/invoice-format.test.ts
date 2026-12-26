import { describe, expect, it } from 'vitest';
import {
  FISCAL_SEQUENCE_DIGITS,
  formatFiscalNumber,
  parseFiscalNumber,
} from '../lib/invoice-format';

describe('formatFiscalNumber', () => {
  it('genera la serie A con correlativo de 6 dígitos', () => {
    expect(formatFiscalNumber('invoice', 2026, 1)).toBe('A-2026-000001');
    expect(formatFiscalNumber('invoice', 2026, 42)).toBe('A-2026-000042');
  });

  it('usa la serie R para rectificativas', () => {
    expect(formatFiscalNumber('creditNote', 2026, 7)).toBe('R-2026-000007');
  });

  it(`rellena con ${FISCAL_SEQUENCE_DIGITS} dígitos`, () => {
    expect(formatFiscalNumber('invoice', 2030, 999999)).toBe('A-2030-999999');
  });

  it('rechaza correlativos inválidos', () => {
    expect(() => formatFiscalNumber('invoice', 2026, 0)).toThrow();
    expect(() => formatFiscalNumber('invoice', 2026, 1.5)).toThrow();
    expect(() => formatFiscalNumber('invoice', 1999, 1)).toThrow();
  });
});

describe('parseFiscalNumber', () => {
  it('descompone un número válido', () => {
    expect(parseFiscalNumber('A-2026-000123')).toEqual({
      kind: 'invoice',
      year: 2026,
      sequence: 123,
    });
    expect(parseFiscalNumber('R-2026-000001')).toEqual({
      kind: 'creditNote',
      year: 2026,
      sequence: 1,
    });
  });

  it('devuelve null para formatos antiguos o inválidos', () => {
    expect(parseFiscalNumber('FC-2026-ABC123')).toBeNull();
    expect(parseFiscalNumber('A-2026-1')).toBeNull();
    expect(parseFiscalNumber('')).toBeNull();
  });

  it('ida y vuelta estable', () => {
    const number = formatFiscalNumber('invoice', 2027, 1234);
    expect(parseFiscalNumber(number)).toEqual({
      kind: 'invoice',
      year: 2027,
      sequence: 1234,
    });
  });
});
