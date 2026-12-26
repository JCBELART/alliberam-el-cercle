import { describe, expect, it } from 'vitest';
import {
  BOTTLE_PRICE_CENTS,
  MAX_BOTTLES_PER_ORDER,
  SHIPPING_CENTS,
  calculateTotals,
  formatEuros,
} from '../lib/pricing';

describe('calculateTotals', () => {
  it('suma las botellas y los gastos de envío', () => {
    expect(calculateTotals(2)).toEqual({
      subtotalCents: 2 * BOTTLE_PRICE_CENTS,
      shippingCents: SHIPPING_CENTS,
      totalCents: 2 * BOTTLE_PRICE_CENTS + SHIPPING_CENTS,
    });
  });

  it('no cobra envío cuando no hay botellas', () => {
    expect(calculateTotals(0)).toEqual({
      subtotalCents: 0,
      shippingCents: 0,
      totalCents: 0,
    });
  });

  it('calcula el pedido máximo permitido', () => {
    const totals = calculateTotals(MAX_BOTTLES_PER_ORDER);
    expect(totals.subtotalCents).toBe(MAX_BOTTLES_PER_ORDER * BOTTLE_PRICE_CENTS);
    expect(totals.totalCents).toBe(totals.subtotalCents + SHIPPING_CENTS);
  });
});

describe('formatEuros', () => {
  it('usa coma decimal y el símbolo del euro', () => {
    expect(formatEuros(1550)).toBe('15,50 €');
    expect(formatEuros(0)).toBe('0,00 €');
  });
});
