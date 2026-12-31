const mockInvoiceModel = {
  find: jest.fn(),
  findById: jest.fn(),
  findOneAndUpdate: jest.fn()
};

jest.doMock('../models/Invoice', () => mockInvoiceModel);

const controller = require('../controllers/paymentController');

function makeQuery(result) {
  const query = {
    populate: jest.fn(function populate() { return this; }),
    sort: jest.fn(function sort() { return this; }),
    then(resolve, reject) {
      return Promise.resolve(result).then(resolve, reject);
    }
  };
  return query;
}

function makeResponse() {
  return {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis()
  };
}

beforeEach(() => {
  jest.clearAllMocks();
});

test('prevents payment updates before invoice approval', async () => {
  mockInvoiceModel.findById.mockResolvedValue({ reviewStatus: 'pending_review' });
  const req = {
    params: { id: 'invoice-id' },
    body: { status: 'paid', paymentDate: '2026-12-01', transactionReference: 'BANK-123' },
    authUser: { _id: 'clerk-id' }
  };
  const res = makeResponse();
  const next = jest.fn();

  await controller.updatePayment(req, res, next);

  expect(res.status).toHaveBeenCalledWith(409);
  expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
    message: 'Only approved invoices can be updated in payment tracking.'
  }));
  expect(mockInvoiceModel.findOneAndUpdate).not.toHaveBeenCalled();
  expect(next).not.toHaveBeenCalled();
});

test('records payment date, reference, clerk, and history when marking paid', async () => {
  const updatedBy = { _id: 'clerk-id', displayName: 'Accounts Clerk', email: 'clerk@example.test' };
  const updatedInvoice = {
    _id: 'invoice-id',
    reviewStatus: 'approved',
    invoice: { number: 'INV-42', dueDate: new Date('2027-01-01') },
    supplier: { name: 'Example Supplier' },
    amounts: { total: 120, currency: 'USD' },
    payment: {
      status: 'paid',
      paymentDate: new Date('2026-12-01'),
      transactionReference: 'BANK-123',
      updatedBy,
      updatedAt: new Date('2026-12-02'),
      history: [{
        status: 'paid',
        paymentDate: new Date('2026-12-01'),
        transactionReference: 'BANK-123',
        updatedBy,
        updatedAt: new Date('2026-12-02')
      }]
    }
  };
  mockInvoiceModel.findById.mockResolvedValue({
    reviewStatus: 'approved',
    payment: { status: 'payment_pending' }
  });
  mockInvoiceModel.findOneAndUpdate.mockReturnValue(makeQuery(updatedInvoice));

  const req = {
    params: { id: 'invoice-id' },
    body: { status: 'paid', paymentDate: '2026-12-01', transactionReference: ' BANK-123 ' },
    authUser: { _id: 'clerk-id' }
  };
  const res = makeResponse();
  const next = jest.fn();

  await controller.updatePayment(req, res, next);

  expect(mockInvoiceModel.findOneAndUpdate).toHaveBeenCalledWith(
    expect.objectContaining({
      _id: 'invoice-id',
      reviewStatus: 'approved',
      'payment.status': { $in: [null, 'approved', 'payment_pending'] }
    }),
    expect.objectContaining({
      $set: expect.objectContaining({
        'payment.status': 'paid',
        'payment.transactionReference': 'BANK-123',
        'payment.updatedBy': 'clerk-id'
      }),
      $push: {
        'payment.history': expect.objectContaining({
          status: 'paid',
          transactionReference: 'BANK-123',
          updatedBy: 'clerk-id'
        })
      }
    }),
    { returnDocument: 'after', runValidators: true }
  );
  expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
    success: true,
    data: expect.objectContaining({
      paymentStatus: 'paid',
      transactionReference: 'BANK-123',
      updatedBy: expect.objectContaining({ displayName: 'Accounts Clerk' }),
      isOverdue: false
    })
  }));
  expect(next).not.toHaveBeenCalled();
});

test('lists overdue payments with status and clerk history', async () => {
  const updatedBy = { _id: 'clerk-id', displayName: 'Accounts Clerk', email: 'clerk@example.test' };
  mockInvoiceModel.find.mockReturnValue(makeQuery([{
    _id: 'invoice-id',
    reviewStatus: 'approved',
    invoice: { number: 'INV-OVERDUE', dueDate: new Date('2020-01-01') },
    supplier: { name: 'Late Supplier' },
    amounts: { total: 50, currency: 'USD' },
    payment: {
      status: 'payment_pending',
      history: [{ status: 'payment_pending', updatedBy, updatedAt: new Date('2020-01-02') }]
    }
  }]));
  const req = {};
  const res = makeResponse();
  const next = jest.fn();

  await controller.listPayments(req, res, next);

  expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
    success: true,
    data: [expect.objectContaining({
      invoiceNumber: 'INV-OVERDUE',
      supplier: 'Late Supplier',
      paymentStatus: 'payment_pending',
      isOverdue: true,
      history: [expect.objectContaining({
        status: 'payment_pending',
        updatedBy: expect.objectContaining({ displayName: 'Accounts Clerk' })
      })]
    })],
    summary: expect.objectContaining({ paymentPending: 1, overdue: 1 })
  }));
  expect(next).not.toHaveBeenCalled();
});
