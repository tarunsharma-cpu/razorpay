/**
 * Razorpay REST API base URL and booking fee (paise).
 * Orders are created via axios in paymentService.
 */
export const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

export const BOOKING_AMOUNT_INR = 399;
export const BOOKING_AMOUNT_PAISE = 39900;

function trimEnv(v) {
  if (v === undefined || v === null) return undefined;
  const s = String(v).trim();
  return s === '' ? undefined : s;
}

/**
 * Trims values — stray spaces/quotes in .env often cause "Authentication failed".
 */
export function getRazorpayCredentials() {
  return {
    keyId: trimEnv(process.env.RAZORPAY_KEY_ID),
    keySecret: trimEnv(process.env.RAZORPAY_KEY_SECRET),
    webhookSecret: trimEnv(process.env.RAZORPAY_WEBHOOK_SECRET),
  };
}

/** True if key id looks like a real Razorpay key id (filters obvious placeholders). */
export function razorpayKeyIdLooksValid(keyId) {
  if (!keyId) return false;
  const ok =
    (keyId.startsWith('rzp_test_') || keyId.startsWith('rzp_live_')) &&
    /^rzp_(test|live)_[a-zA-Z0-9]+$/.test(keyId);
  return ok && keyId.length >= 20;
}
