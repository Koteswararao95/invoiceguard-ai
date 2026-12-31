const express = require('express');
const controller = require('../controllers/authController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.post('/login', controller.login);
router.get('/me', authenticate, controller.currentUser);
router.post('/logout', authenticate, controller.logout);
router.post('/users', authenticate, requireRole('admin'), controller.createUser);

module.exports = router;
