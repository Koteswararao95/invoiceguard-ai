const { normalizeSupplier, normalizeInvoiceNumber } = require('../utils/validation');

test('same supplier and invoice number is duplicate', ()=>{
  expect(normalizeSupplier('  Acme   Supplies  ') === normalizeSupplier('ACME SUPPLIES')).toBe(true);
  expect(normalizeInvoiceNumber(' INV-100 ') === normalizeInvoiceNumber('inv100')).toBe(true);
});

test('same number from different suppliers is not duplicate', ()=>{
  expect(normalizeSupplier('Acme')).not.toBe(normalizeSupplier('Globex'));
  expect(normalizeInvoiceNumber('INV-100')).toBe(normalizeInvoiceNumber('inv100'));
});

test('different invoice numbers are not duplicate', ()=>{
  expect(normalizeInvoiceNumber('INV-100')).not.toBe(normalizeInvoiceNumber('INV-101'));
});

test('missing identifiers require manual review', ()=>{
  expect(normalizeSupplier('')).toBe('');
  expect(normalizeInvoiceNumber('')).toBe('');
});
