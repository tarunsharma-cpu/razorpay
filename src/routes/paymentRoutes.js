import express, { Router } from 'express';
import { verifyPayment, retryPayment, handleWebhook } from '../controllers/paymentController.js';
import { verifyPaymentRules, retryPaymentRules, handleValidationErrors } from '../middlewares/validate.js';

const router = Router();

router.post('/verify', verifyPaymentRules, handleValidationErrors, verifyPayment);
router.post('/retry', retryPaymentRules, handleValidationErrors, retryPayment);

/** Raw body required for Razorpay HMAC verification — mount before express.json() in app. */
export const webhookRouter = Router();
webhookRouter.post('/', express.raw({ type: 'application/json' }), handleWebhook);

export default router;
