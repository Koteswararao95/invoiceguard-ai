const path = require('path');
const fs = require('fs');
const Invoice = require('../models/Invoice');
const { uploadDir } = require('../middleware/upload');
const { extractPdf } = require('../services/pdfService');
const { extractInvoiceText } = require('../services/aiService');
const { normalizeSupplier, normalizeInvoiceNumber, validateInvoice } = require('../utils/validation');

const publicInvoice = (invoice) => {
  const obj = invoice.toObject ? invoice.toObject() : invoice;
  delete obj.supplier?.normalizedName;
  delete obj.invoice?.normalizedNumber;
  return obj;
};

async function setDuplicateStatus(invoice) {
  const supplier = normalizeSupplier(invoice.supplier?.name);
  const number = normalizeInvoiceNumber(invoice.invoice?.number);
  invoice.supplier.normalizedName = supplier;
  invoice.invoice.normalizedNumber = number;
  if (!supplier || !number) {
    invoice.duplicate = {
      isDuplicate: false,
      referenceId: null,
      requiresManualReview: !supplier || !number
    };
    return;
  }
  const original = await Invoice.findOne({
    _id: { $ne: invoice._id },
    'supplier.normalizedName': supplier,
    'invoice.normalizedNumber': number
  }).sort({ createdAt: 1 });
  invoice.duplicate = {
    isDuplicate: Boolean(original),
    referenceId: original?._id || null,
    requiresManualReview: false
  };
}

exports.uploadInvoice = async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'A PDF file is required.' });
    const header = fs.readFileSync(req.file.path).subarray(0, 5).toString();
    if (header !== '%PDF-') {
      fs.rmSync(req.file.path, { force: true });
      return res.status(400).json({ success: false, message: 'The uploaded file is not a valid PDF.' });
    }
    const invoice = await Invoice.create({
      file: {
        originalName: req.file.originalname,
        storedName: req.file.filename,
        mimeType: req.file.mimetype,
        size: req.file.size,
        path: req.file.path
      },
      processingStatus: 'uploaded'
    });
    res.status(201).json({ success: true, message: 'PDF uploaded successfully.', data: publicInvoice(invoice) });
  } catch (error) {
    next(error);
  }
};

exports.extractInvoice = async (req, res, next) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found.' });
    if (!invoice.file?.path || !fs.existsSync(invoice.file.path)) {
      return res.status(404).json({ success: false, message: 'Uploaded PDF file is missing.' });
    }
    invoice.processingStatus = 'extracting';
    await invoice.save();

    const extracted = await extractPdf(invoice.file.path);
    invoice.extractedText = extracted.text;
    if (!extracted.text) {
      invoice.processingStatus = 'failed';
      invoice.error = extracted.error || 'PDF text extraction failure.';
      await invoice.save();
      return res.status(422).json({ success: false, message: 'PDF text extraction failed.', data: publicInvoice(invoice) });
    }

    try {
      const ai = await extractInvoiceText(extracted.text);
      invoice.supplier = { ...ai.supplier, normalizedName: normalizeSupplier(ai.supplier.name) };
      invoice.invoice = {
        ...ai.invoice,
        date: ai.invoice.date ? new Date(ai.invoice.date) : null,
        dueDate: ai.invoice.dueDate ? new Date(ai.invoice.dueDate) : null,
        normalizedNumber: normalizeInvoiceNumber(ai.invoice.number)
      };
      invoice.amounts = ai.amounts;
      invoice.extractedInformation = ai;
      invoice.processingStatus = extracted.method === 'ocr' ? 'ocr_complete' : 'extracted';
      invoice.error = null;
      invoice.fieldsRequiringVerification = Object.entries({
        supplier: ai.supplier.name,
        invoiceNumber: ai.invoice.number,
        invoiceDate: ai.invoice.date,
        total: ai.amounts.total
      }).filter(([, value]) => value === null).map(([key]) => key);
      const validation = validateInvoice(invoice);
      invoice.validation = validation;
      await setDuplicateStatus(invoice);
      await invoice.save();
      res.json({ success: true, message: 'Invoice extracted successfully.', data: publicInvoice(invoice) });
    } catch (error) {
      invoice.processingStatus = 'failed';
      invoice.error = error.message;
      await invoice.save();
      res.status(502).json({ success: false, message: error.message, data: publicInvoice(invoice) });
    }
  } catch (error) {
    next(error);
  }
};

exports.listInvoices = async (req, res, next) => {
  try {
    const { search = '', status = '', sort = '-createdAt', page = 1, limit = 20 } = req.query;
    const filter = {};
    if (status) filter.reviewStatus = status;
    if (search) {
      filter.$or = [
        { 'supplier.name': { $regex: search, $options: 'i' } },
        { 'invoice.number': { $regex: search, $options: 'i' } }
      ];
    }
    const safeLimit = Math.min(Math.max(Number(limit), 1), 100);
    const currentPage = Math.max(Number(page), 1);
    const [items, total] = await Promise.all([
      Invoice.find(filter).sort(sort).skip((currentPage - 1) * safeLimit).limit(safeLimit),
      Invoice.countDocuments(filter)
    ]);
    res.json({ success: true, data: items.map(publicInvoice), pagination: { page: currentPage, limit: safeLimit, total, pages: Math.ceil(total / safeLimit) } });
  } catch (error) {
    next(error);
  }
};

exports.getInvoice = async (req, res, next) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found.' });
    res.json({ success: true, data: publicInvoice(invoice) });
  } catch (error) { next(error); }
};

exports.updateInvoice = async (req, res, next) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found.' });
    if (req.body.supplier) invoice.supplier = { ...invoice.supplier.toObject(), ...req.body.supplier };
    if (req.body.invoice) invoice.invoice = { ...invoice.invoice.toObject(), ...req.body.invoice };
    if (req.body.amounts) invoice.amounts = { ...invoice.amounts.toObject(), ...req.body.amounts };
    invoice.humanReviewed = true;
    await setDuplicateStatus(invoice);
    invoice.validation = validateInvoice(invoice);
    await invoice.save();
    res.json({ success: true, message: 'Corrections saved and validation run.', data: publicInvoice(invoice) });
  } catch (error) { next(error); }
};

exports.validateInvoice = async (req, res, next) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found.' });
    await setDuplicateStatus(invoice);
    invoice.validation = validateInvoice(invoice);
    await invoice.save();
    res.json({ success: true, data: { validation: invoice.validation, duplicate: invoice.duplicate } });
  } catch (error) { next(error); }
};

exports.approveInvoice = async (req, res, next) => {
  try {
    const body = req.body || {};
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found.' });
    if (invoice.reviewStatus === 'approved') return res.status(409).json({ success: false, message: 'Invoice is already approved.' });
    await setDuplicateStatus(invoice);
    invoice.validation = validateInvoice(invoice);
    if (!invoice.humanReviewed) return res.status(409).json({ success: false, message: 'The invoice requires human review before approval.' });
    if (!invoice.validation.isValid) return res.status(409).json({ success: false, message: 'Critical validation issues prevent approval.', data: invoice.validation });
    if (invoice.duplicate.isDuplicate) return res.status(409).json({ success: false, message: 'Duplicate invoice cannot be approved automatically.', data: invoice.duplicate });
    if (invoice.payment.status === 'paid') return res.status(409).json({ success: false, message: 'A paid invoice cannot be approved again.' });
    invoice.reviewStatus = 'approved';
    invoice.approvedAt = new Date();
    invoice.approvedBy = req.authUser.displayName || body.approvedBy?.trim() || 'Accounts clerk';
    const paymentUpdatedAt = new Date();
    invoice.payment.status = 'approved';
    invoice.payment.paymentDate = null;
    invoice.payment.transactionReference = null;
    invoice.payment.updatedBy = req.authUser._id;
    invoice.payment.updatedAt = paymentUpdatedAt;
    invoice.payment.history.push({
      status: 'approved',
      updatedBy: req.authUser._id,
      updatedAt: paymentUpdatedAt
    });
    await invoice.save();
    res.json({ success: true, message: 'Invoice approved for review; no payment was made.', data: publicInvoice(invoice) });
  } catch (error) { next(error); }
};

exports.rejectInvoice = async (req, res, next) => {
  try {
    const body = req.body || {};
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found.' });
    if (invoice.payment.status === 'paid') return res.status(409).json({ success: false, message: 'A paid invoice cannot be rejected.' });
    invoice.reviewStatus = 'rejected';
    invoice.rejectionReason = body.reason?.trim() || null;
    invoice.rejectedAt = new Date();
    invoice.rejectedBy = req.authUser.displayName || body.rejectedBy?.trim() || 'Accounts clerk';
    const paymentUpdatedAt = new Date();
    invoice.payment.status = 'rejected';
    invoice.payment.paymentDate = null;
    invoice.payment.transactionReference = null;
    invoice.payment.updatedBy = req.authUser._id;
    invoice.payment.updatedAt = paymentUpdatedAt;
    invoice.payment.history.push({
      status: 'rejected',
      updatedBy: req.authUser._id,
      updatedAt: paymentUpdatedAt
    });
    await invoice.save();
    res.json({ success: true, message: 'Invoice rejected.', data: publicInvoice(invoice) });
  } catch (error) { next(error); }
};

exports.getInvoicePdf = async (req, res, next) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found.' });
    const resolvedPath = path.resolve(invoice.file?.path || '');
    const resolvedDir = path.resolve(uploadDir);
    if (!resolvedPath.startsWith(resolvedDir + path.sep) || !fs.existsSync(resolvedPath)) {
      return res.status(404).json({ success: false, message: 'Uploaded PDF file is missing.' });
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(resolvedPath);
  } catch (error) { next(error); }
};

