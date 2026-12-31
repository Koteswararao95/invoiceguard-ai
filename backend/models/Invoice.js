const mongoose = require('mongoose');

const paymentHistorySchema = new mongoose.Schema({
  status: { type: String, enum: ['approved', 'payment_pending', 'paid', 'rejected'], required: true },
  paymentDate: { type: Date, default: null },
  transactionReference: { type: String, default: null, trim: true, maxlength: 120 },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  updatedAt: { type: Date, required: true }
}, { _id: false });

const paymentSchema = new mongoose.Schema({
  status: { type: String, enum: ['approved', 'payment_pending', 'paid', 'rejected'], default: null },
  paymentDate: { type: Date, default: null },
  transactionReference: { type: String, default: null, trim: true, maxlength: 120 },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  updatedAt: { type: Date, default: null },
  history: { type: [paymentHistorySchema], default: [] }
}, { _id: false });

const invoiceSchema = new mongoose.Schema({
  supplier: {
    name: { type: String, default: null, trim: true },
    address: { type: String, default: null, trim: true },
    taxId: { type: String, default: null, trim: true },
    normalizedName: { type: String, default: '', select: false }
  },
  invoice: {
    number: { type: String, default: null, trim: true },
    date: { type: Date, default: null },
    dueDate: { type: Date, default: null },
    purchaseOrderNumber: { type: String, default: null, trim: true },
    normalizedNumber: { type: String, default: '', select: false }
  },
  amounts: {
    subtotal: { type: Number, default: null, min: 0 },
    tax: { type: Number, default: null, min: 0 },
    additionalCharges: { type: Number, default: null, min: 0 },
    discounts: { type: Number, default: null, min: 0 },
    total: { type: Number, default: null, min: 0 },
    currency: { type: String, default: null, uppercase: true, trim: true }
  },
  extractedInformation: { type: mongoose.Schema.Types.Mixed, default: {} },
  extractedText: { type: String, default: '' },
  fieldsRequiringVerification: [{ type: String }],
  validation: {
    isValid: { type: Boolean, default: false },
    messages: [{ severity: String, code: String, message: String }]
  },
  duplicate: {
    isDuplicate: { type: Boolean, default: false },
    referenceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', default: null },
    requiresManualReview: { type: Boolean, default: false }
  },
  file: {
    originalName: String,
    storedName: String,
    mimeType: String,
    size: Number,
    path: String
  },
  processingStatus: {
    type: String,
    enum: ['uploaded', 'extracting', 'extracted', 'ocr_complete', 'failed'],
    default: 'uploaded'
  },
  reviewStatus: {
    type: String,
    enum: ['pending_review', 'approved', 'rejected'],
    default: 'pending_review'
  },
  payment: { type: paymentSchema, default: () => ({}) },
  humanReviewed: { type: Boolean, default: false },
  approvedBy: { type: String, default: null },
  approvedAt: { type: Date, default: null },
  rejectedBy: { type: String, default: null },
  rejectedAt: { type: Date, default: null },
  rejectionReason: { type: String, default: null },
  error: { type: String, default: null }
}, { timestamps: true });

invoiceSchema.index({ 'supplier.normalizedName': 1, 'invoice.normalizedNumber': 1 });
invoiceSchema.index({ 'invoice.number': 1 });
invoiceSchema.index({ reviewStatus: 1, createdAt: -1 });
invoiceSchema.index({ processingStatus: 1 });
invoiceSchema.index({ reviewStatus: 1, 'payment.status': 1, 'invoice.dueDate': 1 });

module.exports = mongoose.model('Invoice', invoiceSchema);

