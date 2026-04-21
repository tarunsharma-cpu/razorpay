import { body, param, validationResult } from 'express-validator';

function formatDateIST(d) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export function handleValidationErrors(req, res, next) {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    const errors = result.array({ onlyFirstError: true });
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.map((e) => ({ field: e.path, msg: e.msg })),
    });
  }
  next();
}

const IN_PINCODE = /^\d{6}$/;
const IN_MOBILE = /^[6-9]\d{9}$/;

export const createBookingRules = [
  body('address')
    .exists({ checkFalsy: true })
    .withMessage('address is required')
    .isString()
    .trim()
    .isLength({ min: 5, max: 2000 })
    .withMessage('address must be 5–2000 characters'),
  body('city').exists().withMessage('city is required').isString().trim().isLength({ min: 1, max: 20 }),
  body('pincode')
    .exists()
    .withMessage('pincode is required')
    .matches(IN_PINCODE)
    .withMessage('pincode must be 6 digits'),
  body('inspection_date')
    .exists()
    .withMessage('inspection_date is required')
    .isISO8601()
    .withMessage('inspection_date must be a valid ISO 8601 date')
    .custom((value) => {
      const inst = new Date(value);
      if (Number.isNaN(inst.getTime())) throw new Error('Invalid inspection_date');
      const today = formatDateIST(new Date());
      const day = formatDateIST(inst);
      if (day < today) throw new Error('inspection_date cannot be in the past');
      return true;
    }),
  body('time').exists({ checkFalsy: true }).withMessage('time is required').isString().trim().isLength({ max: 50 }),
  body('sell_data').isObject().withMessage('sell_data must be an object'),
  body('sell_data.seller_name')
    .optional({ values: 'falsy' })
    .isString()
    .trim()
    .isLength({ max: 100 }),
  body('sell_data.seller_phone')
    .exists({ checkFalsy: true })
    .withMessage('seller_phone is required')
    .matches(IN_MOBILE)
    .withMessage('seller_phone must be a valid 10-digit Indian mobile number'),
  body('sell_data.seller_email')
    .optional()
    .custom((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim()))
    .withMessage('seller_email must be empty or a valid email'),
  body('sell_data.vehicle_number')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 30 }),
  body('sell_data.vehicle_no')
    .optional()
    .isString()
    .trim()
    .isLength({ max: 30 }),
  body('sell_data').custom((sell, { req }) => {
    const s = sell || {};
    const vn = s.vehicle_number || s.vehicle_no;
    if (!vn || String(vn).trim().length === 0) {
      throw new Error('vehicle_number or vehicle_no is required');
    }
    return true;
  }),
];

export const verifyPaymentRules = [
  body('booking_ref').exists({ checkFalsy: true }).withMessage('booking_ref is required').isString().trim(),
  body('razorpay_order_id').exists({ checkFalsy: true }).withMessage('razorpay_order_id is required').isString().trim(),
  body('razorpay_payment_id').exists({ checkFalsy: true }).withMessage('razorpay_payment_id is required').isString().trim(),
  body('razorpay_signature').exists({ checkFalsy: true }).withMessage('razorpay_signature is required').isString().trim(),
];

export const retryPaymentRules = [
  body('booking_ref').exists({ checkFalsy: true }).withMessage('booking_ref is required').isString().trim(),
];

export const bookingRefParamRules = [
  param('booking_ref')
    .exists()
    .withMessage('booking_ref is required')
    .isString()
    .trim()
    .matches(/^NXI\d{12}$/)
    .withMessage('Invalid booking_ref format'),
];
