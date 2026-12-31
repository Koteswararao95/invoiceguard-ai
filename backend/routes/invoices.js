const express = require('express');
const router = express.Router();
const { upload } = require('../middleware/upload');
const controller = require('../controllers/invoiceController');

router.post('/upload', upload.single('pdf'), controller.uploadInvoice);
router.post('/:id/extract', controller.extractInvoice);
router.get('/', controller.listInvoices);
router.get('/:id', controller.getInvoice);
router.put('/:id', controller.updateInvoice);
router.post('/:id/validate', controller.validateInvoice);
router.post('/:id/approve', controller.approveInvoice);
router.post('/:id/reject', controller.rejectInvoice);
router.get('/:id/pdf', controller.getInvoicePdf);

module.exports = router;

