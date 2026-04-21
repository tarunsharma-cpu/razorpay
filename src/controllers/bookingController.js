import { createBookingWithOrder, findBookingByRef } from '../services/bookingService.js';
import { BOOKING_AMOUNT_PAISE, getRazorpayCredentials } from '../config/razorpay.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { AppError } from '../middlewares/errorHandler.js';

function optionalUserId(req) {
  const auth = req.get('authorization');
  if (!auth || !auth.startsWith('Bearer ')) return undefined;
  // Reserved for future JWT / session parsing — user_id stays null until implemented.
  return undefined;
}

export const createBooking = asyncHandler(async (req, res) => {
  const meta = { userId: optionalUserId(req) };
  const result = await createBookingWithOrder(req.body, meta);

  const { keyId } = getRazorpayCredentials();

  res.status(201).json({
    success: true,
    message: 'Booking created. Proceed to payment.',
    booking_id: result.bookingId,
    booking_ref: result.bookingRef,
    amount: result.amount,
    currency: 'INR',
    razorpay: {
      key: keyId,
      order_id: result.order.id,
      amount: BOOKING_AMOUNT_PAISE,
    },
  });
});

export const getBookingStatus = asyncHandler(async (req, res) => {
  const row = await findBookingByRef(req.params.booking_ref);
  if (!row) {
    throw new AppError('Booking not found', 404, true);
  }

  res.json({
    booking_ref: row.booking_ref,
    booking_status: row.booking_status,
    payment_status: row.payment_status,
    seller_name: row.seller_name,
    seller_phone: row.seller_phone,
    vehicle_number: row.vehicle_number,
    date: row.inspection_date ? new Date(row.inspection_date).toISOString() : null,
    time_slot: row.time_slot,
  });
});
