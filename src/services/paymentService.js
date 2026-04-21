import axios from 'axios';
import crypto from 'crypto';
import { RAZORPAY_API_BASE, BOOKING_AMOUNT_PAISE, getRazorpayCredentials } from '../config/razorpay.js';
import { logger } from '../utils/logger.js';

/**
 * Create a Razorpay order (amount in paise).
 */
export async function createRazorpayOrder({ receipt }) {
  const { keyId, keySecret } = getRazorpayCredentials();
  if (!keyId || !keySecret) {
    throw new Error('Razorpay credentials are not configured');
  }

  try {
    const { data } = await axios.post(
      `${RAZORPAY_API_BASE}/orders`,
      {
        amount: BOOKING_AMOUNT_PAISE,
        currency: 'INR',
        receipt,
      },
      {
        auth: { username: keyId, password: keySecret },
        headers: { 'Content-Type': 'application/json' },
        timeout: 20000,
      }
    );
    return data;
  } catch (e) {
    const data = e.response?.data;
    const desc = data?.error?.description;
    const code = data?.error?.code;
    const httpStatus = e.response?.status;
    logger.error('Razorpay create order failed', desc || e.message, code || '', httpStatus || '');

    const authFailed =
      httpStatus === 401 ||
      code === 'BAD_REQUEST_ERROR' ||
      /authentication failed/i.test(String(desc || ''));

    const err = new Error(
      authFailed
        ? 'Razorpay rejected the API keys (Authentication failed). Copy Key Id and Key Secret from Razorpay Dashboard → Account & Settings → API Keys. Use Test mode keys for development; the secret must match the key id. Reload .env after editing.'
        : desc || 'Failed to create Razorpay order'
    );
    err.statusCode = authFailed ? 503 : httpStatus >= 400 && httpStatus < 500 ? 400 : 502;
    err.details = data;
    err.exposeInProd = true;
    throw err;
  }
}

export function verifyPaymentSignature(orderId, paymentId, signature) {
  const { keySecret } = getRazorpayCredentials();
  if (!keySecret || !signature) return false;
  const body = `${orderId}|${paymentId}`;
  const expected = crypto.createHmac('sha256', keySecret).update(body).digest('hex');
  try {
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(String(signature).trim(), 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function verifyWebhookBodySignature(rawBodyBuffer, razorpaySignatureHeader) {
  const { webhookSecret } = getRazorpayCredentials();
  if (!webhookSecret || !razorpaySignatureHeader) return false;
  const expected = crypto.createHmac('sha256', webhookSecret).update(rawBodyBuffer).digest('hex');
  try {
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(String(razorpaySignatureHeader).trim(), 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function logPaymentSuccess(bookingRef, paymentId) {
  logger.info('Payment verified successfully (HMAC checked; razorpay_signature not logged)', {
    booking_ref: bookingRef,
    razorpay_payment_id: paymentId,
  });
}

export function logPaymentFailure(bookingRef, reason) {
  logger.warn('Payment verification or webhook reported failure', { booking_ref: bookingRef, reason });
}
