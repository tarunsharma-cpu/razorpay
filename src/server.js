import { initDatabase } from './config/db.js';
import { getRazorpayCredentials, razorpayKeyIdLooksValid } from './config/razorpay.js';
import { logger } from './utils/logger.js';

try {
  await initDatabase();
} catch (err) {
  logger.error('Database initialization failed — fix DB_HOST / DB_USER / DB_PASS / DB_NAME in .env');
  logger.error(err.message || err);
  process.exit(1);
}

const { keyId, keySecret } = getRazorpayCredentials();
if (!razorpayKeyIdLooksValid(keyId) || !keySecret || keySecret.length < 10) {
  logger.warn(
    '[razorpay] Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET from https://dashboard.razorpay.com/app/keys (Test keys for dev). Placeholder values cause "Authentication failed".'
  );
}

const { default: app } = await import('./app.js');

const PORT = Number(process.env.PORT) || 5000;

const server = app.listen(PORT, () => {
  logger.info(`HTTP server listening on port ${PORT}`);
});

server.on('error', (err) => {
  logger.error('Server error', err);
  process.exit(1);
});
