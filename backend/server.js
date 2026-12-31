require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { connectDB } = require('./config/db');
const invoiceRoutes = require('./routes/invoices');
const dashboardRoutes = require('./routes/dashboard');
const authRoutes = require('./routes/auth');
const paymentRoutes = require('./routes/payments');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { authenticate } = require('./middleware/auth');
const mongoose = require('mongoose');

const app = express();
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '1mb' }));
const databaseConnected = () => mongoose.connection.readyState === 1;

app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'InvoiceGuard API is running. Open http://localhost:5173 for the web app.',
    database: databaseConnected() ? 'connected' : 'disconnected'
  });
});

app.get('/api/health', (req, res) => {
  const connected = databaseConnected();
  res.status(connected ? 200 : 503).json({
    success: connected,
    database: connected ? 'connected' : 'disconnected'
  });
});
app.use('/api', rateLimit({ windowMs: 60 * 1000, limit: 200, standardHeaders: 'draft-7', legacyHeaders: false }));
app.use('/api/auth', authRoutes);
app.use('/api/invoices', authenticate, invoiceRoutes);
app.use('/api/dashboard', authenticate, dashboardRoutes);
app.use('/api/payments', authenticate, paymentRoutes);
app.use(notFound);
app.use(errorHandler);

async function start() {
  require('./middleware/auth').getJwtSecret();
  await connectDB();
  const port = process.env.PORT || 5000;
  app.listen(port, () => console.log(`InvoiceGuard API listening on http://localhost:${port}`));
}

if (require.main === module) {
  start().catch((error) => {
    console.error(`Server startup failed: ${error.message}`);
    process.exit(1);
  });
}

module.exports = app;
