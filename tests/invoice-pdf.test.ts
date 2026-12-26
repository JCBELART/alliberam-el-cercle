import { describe, expect, it } from 'vitest';
import { generateInvoicePDF, type InvoiceDetails } from '../lib/generateInvoice';

const base: InvoiceDetails = {
  orderId: 'ALB-2026-TEST01',
  customerName: 'MARTA PUIG',
  customerEmail: 'marta@example.com',
  customerAddress: 'Carrer Major 1',
  customerCity: 'Girona',
  customerPostalCode: '17001',
  companyName: 'MARTA PUIG SL',
  companyNif: 'B16449233',
  companyAddress: 'Carrer Major 1',
  companyCity: 'Girona',
  companyPostalCode: '17001',
  amount: 15.5,
  subtotal: 15,
  shipping: 0.5,
  paymentMethod: 'stripe',
  date: '2026-11-11T10:00:00.000Z',
  items: [
    { serial: 1, labelName: 'Montserrat', wineType: 'BLANC', quantity: 1, amount: 7.5 },
    { serial: 2, labelName: 'Costa Brava', wineType: 'BLANC', quantity: 1, amount: 7.5 },
  ],
};

function assertPdf(bytes: Uint8Array): void {
  const buffer = Buffer.from(bytes);
  expect(buffer.length).toBeGreaterThan(1000);
  expect(buffer.subarray(0, 5).toString()).toBe('%PDF-');
}

describe('generateInvoicePDF', () => {
  it('genera una factura completa válida', async () => {
    assertPdf(
      await generateInvoicePDF({
        ...base,
        invoiceNumber: 'A-2026-000001',
      })
    );
  });

  it('genera una factura simplificada válida', async () => {
    assertPdf(
      await generateInvoicePDF({
        ...base,
        invoiceNumber: 'A-2026-000002',
        companyName: undefined,
        companyNif: undefined,
      })
    );
  });

  it('genera una factura rectificativa con importe negativo', async () => {
    assertPdf(
      await generateInvoicePDF({
        ...base,
        invoiceNumber: 'R-2026-000001',
        isCreditNote: true,
        rectifiesInvoiceNumber: 'A-2026-000001',
        amount: -7.5,
        subtotal: -7.5,
        shipping: 0,
        date: '2026-11-12T10:00:00.000Z',
      })
    );
  });
});
