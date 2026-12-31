const Invoice = require('../models/Invoice');

const userSummary = (user) => user ? {
  id: user._id?.toString() || user.toString(),
  displayName: user.displayName || null,
  email: user.email || null
} : null;

const populatePaymentUsers = (query) => query.populate([
  { path: 'payment.updatedBy', select: 'displayName email' },
  { path: 'payment.history.updatedBy', select: 'displayName email' }
]);

function paymentSummary(invoice) {
  const payment = invoice.payment || {};
  const status = payment.status || (
    invoice.reviewStatus === 'rejected'
      ? 'rejected'
      : invoice.reviewStatus === 'approved' ? 'approved' : null
  );
  const dueDate = invoice.invoice?.dueDate || null;
  const today = new Date();
  const startOfTodayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const isOverdue = ['approved', 'payment_pending'].includes(status) && dueDate &&
    new Date(dueDate).getTime() < startOfTodayUtc;

  return {
    id: invoice._id.toString(),
    invoiceNumber: invoice.invoice?.number || '—',
    supplier: invoice.supplier?.name || '—',
    amount: invoice.amounts?.total ?? null,
    currency: invoice.amounts?.currency || null,
    dueDate,
    paymentStatus: status,
    paymentDate: payment.paymentDate || null,
    transactionReference: payment.transactionReference || null,
    updatedBy: userSummary(payment.updatedBy),
    updatedAt: payment.updatedAt || null,
    isOverdue: Boolean(isOverdue),
    history: (payment.history || []).map((entry) => ({
      status: entry.status,
      paymentDate: entry.paymentDate || null,
      transactionReference: entry.transactionReference || null,
      updatedBy: userSummary(entry.updatedBy),
      updatedAt: entry.updatedAt
    }))
  };
}

exports.listPayments = async (req, res, next) => {
  try {
    const invoices = await populatePaymentUsers(
      Invoice.find({ reviewStatus: { $in: ['approved', 'rejected'] } })
        .sort({ 'invoice.dueDate': 1, createdAt: 1 })
    );
    const records = invoices.map(paymentSummary);
    res.json({
      success: true,
      data: records,
      summary: {
        approved: records.filter((payment) => payment.paymentStatus === 'approved').length,
        paymentPending: records.filter((payment) => payment.paymentStatus === 'payment_pending').length,
        paid: records.filter((payment) => payment.paymentStatus === 'paid').length,
        rejected: records.filter((payment) => payment.paymentStatus === 'rejected').length,
        overdue: records.filter((payment) => payment.isOverdue).length
      }
    });
  } catch (error) {
    next(error);
  }
};

exports.getPaymentHistory = async (req, res, next) => {
  try {
    const invoice = await populatePaymentUsers(Invoice.findById(req.params.id));
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found.' });
    const payment = paymentSummary(invoice);
    res.json({
      success: true,
      data: {
        invoiceId: payment.id,
        invoiceNumber: payment.invoiceNumber,
        paymentStatus: payment.paymentStatus,
        history: payment.history
      }
    });
  } catch (error) {
    next(error);
  }
};

exports.updatePayment = async (req, res, next) => {
  try {
    const body = req.body || {};
    const { status } = body;
    if (!['payment_pending', 'paid'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Payment status must be payment_pending or paid.' });
    }

    let paymentDate = null;
    let transactionReference = null;
    if (status === 'paid') {
      if (typeof body.paymentDate !== 'string' ||
          !/^\d{4}-\d{2}-\d{2}$/.test(body.paymentDate) ||
          Number.isNaN(new Date(body.paymentDate).getTime()) ||
          new Date(body.paymentDate).toISOString().slice(0, 10) !== body.paymentDate) {
        return res.status(400).json({ success: false, message: 'A valid payment date is required.' });
      }
      if (typeof body.transactionReference !== 'string' ||
          !body.transactionReference.trim() ||
          body.transactionReference.trim().length > 120) {
        return res.status(400).json({ success: false, message: 'A transaction reference of 1 to 120 characters is required.' });
      }
      paymentDate = new Date(body.paymentDate);
      transactionReference = body.transactionReference.trim();
    }

    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found.' });
    if (invoice.reviewStatus !== 'approved') {
      return res.status(409).json({ success: false, message: 'Only approved invoices can be updated in payment tracking.' });
    }

    const currentStatus = invoice.payment?.status || 'approved';
    if (status === 'payment_pending' && currentStatus !== 'approved') {
      return res.status(409).json({ success: false, message: 'Only approved payments can be moved to payment pending.' });
    }
    if (status === 'paid' && !['approved', 'payment_pending'].includes(currentStatus)) {
      return res.status(409).json({ success: false, message: 'Only approved or payment-pending invoices can be marked paid.' });
    }

    const now = new Date();
    const updatedInvoice = await populatePaymentUsers(Invoice.findOneAndUpdate(
      {
        _id: req.params.id,
        reviewStatus: 'approved',
        'payment.status': status === 'payment_pending'
          ? { $in: [null, 'approved'] }
          : { $in: [null, 'approved', 'payment_pending'] }
      },
      {
        $set: {
          'payment.status': status,
          'payment.paymentDate': paymentDate,
          'payment.transactionReference': transactionReference,
          'payment.updatedBy': req.authUser._id,
          'payment.updatedAt': now
        },
        $push: {
          'payment.history': {
            status,
            paymentDate,
            transactionReference,
            updatedBy: req.authUser._id,
            updatedAt: now
          }
        }
      },
      { returnDocument: 'after', runValidators: true }
    ));

    if (!updatedInvoice) {
      return res.status(409).json({ success: false, message: 'Payment status changed. Reload the page and try again.' });
    }
    res.json({ success: true, message: 'Payment tracking updated.', data: paymentSummary(updatedInvoice) });
  } catch (error) {
    next(error);
  }
};
