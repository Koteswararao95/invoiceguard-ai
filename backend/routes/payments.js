const express = require('express');
const controller = require('../controllers/paymentController');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(requireRole('admin', 'clerk'));
router.get('/', controller.listPayments);
router.get('/:id/history', controller.getPaymentHistory);
router.patch('/:id', controller.updatePayment);

module.exports = router;
