import './config/env.js';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import bookingRoutes from './routes/bookingRoutes.js';
import paymentRoutes, { webhookRouter } from './routes/paymentRoutes.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

if (process.env.TRUST_PROXY === '1') {
  app.set('trust proxy', 1);
}

const corsOrigin = process.env.CORS_ORIGIN;
app.use(
  cors({
    origin:
      corsOrigin === '*' || !corsOrigin
        ? true
        : corsOrigin.split(',').map((s) => s.trim()),
    credentials: true,
  })
);

// Razorpay Checkout uses scripts/iframes from razorpay.com — default Helmet CSP blocks the modal.
app.use(helmet({ contentSecurityPolicy: false }));
app.use(
  morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev', {
    skip: (req) => req.path === '/health',
  })
);

app.get('/health', (req, res) => {
  res.json({ ok: true, service: 'nxcar-book-inspection' });
});

app.use('/api/payment/webhook', webhookRouter);

app.use(express.json({ limit: '1mb' }));

app.use('/api/book-inspection', bookingRoutes);
app.use('/api/payment', paymentRoutes);

app.use(express.static(path.join(__dirname, '..', 'public')));

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
