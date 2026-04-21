import { Router } from 'express';
import { createBooking, getBookingStatus } from '../controllers/bookingController.js';
import { bookingCreateLimiter } from '../middlewares/rateLimit.js';
import {
  createBookingRules,
  handleValidationErrors,
  bookingRefParamRules,
} from '../middlewares/validate.js';

const router = Router();

router.post('/', bookingCreateLimiter, createBookingRules, handleValidationErrors, createBooking);

router.get('/:booking_ref', bookingRefParamRules, handleValidationErrors, getBookingStatus);

export default router;
