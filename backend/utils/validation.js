const normalizeSupplier = (value) => {
  if (!value) return '';
  return value.toString().toUpperCase().replace(/[^A-Z0-9]/g, '');
};

const normalizeInvoiceNumber = (value) => {
  if (!value) return '';
  return value.toString().toUpperCase().replace(/\s+/g, '').replace(/[-_/]/g, '');
};

const isValidCurrency = (value) => typeof value === 'string' && /^[A-Z]{3}$/.test(value);

function validateInvoice(invoice) {
  const messages = [];
  const supplier = invoice.supplier?.name?.trim();
  const number = invoice.invoice?.number?.trim();
  const currency = invoice.amounts?.currency;
  if (!supplier) messages.push({ severity: 'critical', code: 'MISSING_SUPPLIER', message: 'Supplier name is required.' });
  if (!number) messages.push({ severity: 'critical', code: 'MISSING_INVOICE_NUMBER', message: 'Invoice number is required.' });

  const dates = [['Invoice date', invoice.invoice?.date], ['Due date', invoice.invoice?.dueDate]];
  for (const [label, value] of dates) {
    if (value !== null && value !== undefined && value !== '' && Number.isNaN(new Date(value).getTime())) {
      messages.push({ severity: 'critical', code: 'INVALID_DATE', message: `${label} is invalid.` });
    }
  }
  if (currency && !isValidCurrency(currency.toUpperCase())) {
    messages.push({ severity: 'critical', code: 'INVALID_CURRENCY', message: 'Currency must be a three-letter ISO code.' });
  }

  const amountNames = [['subtotal', 'Subtotal'], ['tax', 'Tax'], ['additionalCharges', 'Additional charges'], ['discounts', 'Discount'], ['total', 'Total']];
  for (const [key, label] of amountNames) {
    const value = invoice.amounts?.[key];
    if (value !== null && value !== undefined && value !== '' && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
      messages.push({ severity: 'critical', code: 'INVALID_AMOUNT', message: `${label} must be numeric and non-negative.` });
    }
  }

  const subtotal = Number(invoice.amounts?.subtotal);
  const tax = Number(invoice.amounts?.tax || 0);
  const charges = Number(invoice.amounts?.additionalCharges || 0);
  const discounts = Number(invoice.amounts?.discounts || 0);
  const total = Number(invoice.amounts?.total);
  if (Number.isFinite(subtotal) && Number.isFinite(total)) {
    const expected = subtotal + tax + charges - discounts;
    if (Math.abs(expected - total) > 0.01) {
      messages.push({ severity: 'warning', code: 'TOTAL_MISMATCH', message: `Total does not match subtotal, tax, charges and discounts. Expected ${expected.toFixed(2)}.` });
    }
  }

  return { isValid: messages.every((item) => item.severity !== 'critical'), messages };
}

module.exports = { normalizeSupplier, normalizeInvoiceNumber, isValidCurrency, validateInvoice };

