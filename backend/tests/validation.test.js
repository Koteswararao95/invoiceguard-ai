const { normalizeSupplier, normalizeInvoiceNumber, validateInvoice } = require('../utils/validation');

test('normalizes supplier and invoice numbers', () => {
  expect(normalizeSupplier('  Acme   Supplies Ltd. ')).toBe('ACMESUPPLIESLTD');
  expect(normalizeInvoiceNumber(' inv- 2026 / 004 ')).toBe('INV2026004');
});

test('flags missing supplier and invoice number', () => {
  const result = validateInvoice({ supplier: {}, invoice: {}, amounts: {} });
  expect(result.isValid).toBe(false);
  expect(result.messages.map((m) => m.code)).toEqual(expect.arrayContaining(['MISSING_SUPPLIER', 'MISSING_INVOICE_NUMBER']));
});

test('flags invalid dates and negative amounts', () => {
  const result = validateInvoice({
    supplier: { name: 'Acme' },
    invoice: { number: 'INV-1', date: 'not-a-date' },
    amounts: { subtotal: 100, tax: 20, total: 120, discounts: -5 }
  });
  expect(result.messages.map((m) => m.code)).toEqual(expect.arrayContaining(['INVALID_DATE', 'INVALID_AMOUNT']));
});

test('flags incorrect totals', () => {
  const result = validateInvoice({
    supplier: { name: 'Acme' },
    invoice: { number: 'INV-1', date: '2026-01-01' },
    amounts: { subtotal: 100, tax: 20, total: 200, currency: 'USD' }
  });
  expect(result.messages.map((m) => m.code)).toContain('TOTAL_MISMATCH');
});
