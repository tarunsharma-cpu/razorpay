import { BOOKING_AMOUNT_INR, BOOKING_AMOUNT_PAISE, getRazorpayCredentials } from '../config/razorpay.js';
import {
  verifyPaymentSignature,
  verifyWebhookBodySignature,
  logPaymentSuccess,
  logPaymentFailure,
} from '../services/paymentService.js';
import {
  findBookingByRef,
  findBookingByRazorpayOrderId,
  confirmPaymentSuccess,
  markPaymentFailed,
  markPaymentFailedByOrderId,
  confirmPaymentSuccessByOrderId,
  retryPaymentOrder,
} from '../services/bookingService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../middlewares/errorHandler.js';
import { logger } from '../utils/logger.js';

export const verifyPayment = asyncHandler(async (req, res) => {
  const { booking_ref, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

  const booking = await findBookingByRef(booking_ref);
  if (!booking) {
    throw new AppError('Booking not found', 404, true);
  }

  if (booking.razorpay_order_id && booking.razorpay_order_id !== razorpay_order_id) {
    throw new AppError('razorpay_order_id does not match this booking', 400, true);
  }

  if (booking.payment_status === 'SUCCESS' && booking.booking_status === 'CONFIRMED') {
    return res.json({
      success: true,
      message: 'Payment successful. Booking confirmed.',
      booking_ref,
      razorpay_payment_id: razorpay_payment_id || booking.razorpay_payment_id,
      razorpay_signature: razorpay_signature || booking.razorpay_signature,
      signature_verified: true,
    });
  }

  const valid = verifyPaymentSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature);
  if (!valid) {
    await markPaymentFailed(booking_ref);
    logPaymentFailure(booking_ref, 'invalid_signature');
    return res.status(400).json({
      success: false,
      message: 'Invalid payment signature',
    });
  }

  await confirmPaymentSuccess(booking_ref, razorpay_payment_id, razorpay_signature);
  logPaymentSuccess(booking_ref, razorpay_payment_id);

  res.json({
    success: true,
    message: 'Payment successful. Booking confirmed.',
    booking_ref,
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    signature_verified: true,
  });
});

export const handleWebhook = asyncHandler(async (req, res) => {
  const signature = req.get('x-razorpay-signature');
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));

  if (!verifyWebhookBodySignature(rawBody, signature)) {
    logger.warn('Webhook rejected: invalid signature');
    return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
  }

  let payload;
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return res.status(400).json({ success: false, message: 'Invalid JSON body' });
  }

  const event = payload.event;
  logger.info('Razorpay webhook received', { event });

  if (event === 'payment.captured') {
    const entity = payload.payload?.payment?.entity;
    const orderId = entity?.order_id;
    const paymentId = entity?.id;
    if (!orderId || !paymentId) {
      return res.status(200).json({ success: true, message: 'Ignored: missing order or payment id' });
    }

    const booking = await findBookingByRazorpayOrderId(orderId);
    if (!booking) {
      logger.warn('Webhook payment.captured: unknown order', { orderId });
      return res.status(200).json({ success: true, message: 'No matching booking' });
    }

    if (booking.payment_status === 'SUCCESS') {
      return res.status(200).json({ success: true, message: 'Already processed' });
    }

    await confirmPaymentSuccessByOrderId(orderId, paymentId, null);
    logPaymentSuccess(booking.booking_ref, paymentId);
    return res.status(200).json({ success: true, message: 'Booking confirmed' });
  }

  if (event === 'payment.failed') {
    const entity = payload.payload?.payment?.entity;
    const orderId = entity?.order_id;
    if (!orderId) {
      return res.status(200).json({ success: true, message: 'Ignored: missing order id' });
    }

    const booking = await findBookingByRazorpayOrderId(orderId);
    if (!booking) {
      logger.warn('Webhook payment.failed: unknown order', { orderId });
      return res.status(200).json({ success: true, message: 'No matching booking' });
    }

    if (booking.payment_status === 'SUCCESS') {
      return res.status(200).json({ success: true, message: 'Already successful; skip failed' });
    }

    await markPaymentFailedByOrderId(orderId);
    logPaymentFailure(booking.booking_ref, 'payment.failed webhook');
    return res.status(200).json({ success: true, message: 'Payment marked failed' });
  }

  return res.status(200).json({ success: true, message: 'Event ignored' });
});

export const retryPayment = asyncHandler(async (req, res) => {
  const { booking_ref } = req.body;

  let data;
  try {
    data = await retryPaymentOrder(booking_ref);
  } catch (e) {
    if (e.statusCode) throw new AppError(e.message, e.statusCode, true);
    throw e;
  }

  const { keyId } = getRazorpayCredentials();

  res.json({
    success: true,
    message: 'New payment order created.',
    booking_ref: data.booking.booking_ref,
    amount: BOOKING_AMOUNT_INR,
    currency: 'INR',
    razorpay: {
      key: keyId,
      order_id: data.order.id,
      amount: BOOKING_AMOUNT_PAISE,
    },
  });
});
