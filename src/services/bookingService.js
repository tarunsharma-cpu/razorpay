import { getPool } from '../config/db.js';
import { BOOKING_AMOUNT_INR } from '../config/razorpay.js';
import { createRazorpayOrder } from './paymentService.js';
import { logger } from '../utils/logger.js';

/** @typedef {'INITIATED'|'PAYMENT_PENDING'|'CONFIRMED'|'CANCELLED'} BookingStatus */
/** @typedef {'INITIATED'|'PENDING'|'SUCCESS'|'FAILED'|'REFUNDED'} PaymentStatus */

/**
 * YYYYMMDD in Asia/Kolkata for booking_ref (e.g. NXI202604130001).
 */
export function getBookingDatePrefix() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}${m}${d}`;
}

async function generateBookingRef(connection) {
  const dateStr = getBookingDatePrefix();
  const prefix = `NXI${dateStr}`;
  const [rows] = await connection.execute(
    `SELECT COALESCE(MAX(CAST(SUBSTRING(booking_ref, 12) AS UNSIGNED)), 0) + 1 AS next_num
     FROM inspection_bookings
     WHERE booking_ref LIKE ?`,
    [`${prefix}%`]
  );
  const nextNum = Number(rows[0].next_num) || 1;
  const seq = String(nextNum).padStart(4, '0');
  return `${prefix}${seq}`;
}

function parseOptionalInt(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = parseInt(String(v), 10);
  return Number.isFinite(n) ? n : null;
}

function mapSellData(sell) {
  return {
    seller_name: sell.seller_name != null ? String(sell.seller_name).trim().slice(0, 100) : null,
    seller_phone: sell.seller_phone != null ? String(sell.seller_phone).trim().slice(0, 20) : null,
    seller_email: sell.seller_email != null ? String(sell.seller_email).trim().slice(0, 100) : null,
    vehicle_number:
      sell.vehicle_number != null
        ? String(sell.vehicle_number).trim().slice(0, 30)
        : sell.vehicle_no != null
          ? String(sell.vehicle_no).trim().slice(0, 30)
          : null,
    make: sell.make != null ? String(sell.make).trim().slice(0, 100) : null,
    make_id: parseOptionalInt(sell.make_id),
    model: sell.model != null ? String(sell.model).trim().slice(0, 100) : null,
    model_id: parseOptionalInt(sell.model_id),
    variant: sell.variant != null ? String(sell.variant).trim().slice(0, 200) : null,
    variant_id: parseOptionalInt(sell.variant_id),
    year: sell.year != null ? String(sell.year).trim().slice(0, 10) : null,
    fuel_type:
      sell.fule_type != null
        ? String(sell.fule_type).trim().slice(0, 50)
        : sell.fuel_type != null
          ? String(sell.fuel_type).trim().slice(0, 50)
          : null,
    transmission: sell.transmission != null ? String(sell.transmission).trim().slice(0, 50) : null,
    mileage: sell.mileage != null ? String(sell.mileage).trim().slice(0, 30) : null,
    ownership: sell.ownership != null ? String(sell.ownership).trim().slice(0, 10) : null,
    color: sell.color != null ? String(sell.color).trim().slice(0, 100) : null,
  };
}

/**
 * Create booking row + Razorpay order in one transaction.
 * @param {object} body - raw request body
 * @param {object} [meta] - optional { userId }
 */
export async function createBookingWithOrder(body, meta = {}) {
  const sell = body.sell_data || {};
  const mapped = mapSellData(sell);
  const rawPayload = JSON.stringify(body);

  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();

    const bookingRef = await generateBookingRef(connection);

    const inspectionDate = new Date(body.inspection_date);
    const amount = BOOKING_AMOUNT_INR;

    const [insertResult] = await connection.execute(
      `INSERT INTO inspection_bookings (
        booking_ref, user_id,
        seller_name, seller_phone, seller_email,
        vehicle_number, make, make_id, model, model_id, variant, variant_id,
        year, fuel_type, transmission, mileage, ownership, color,
        address, city, pincode,
        inspection_date, time_slot,
        amount, payment_status, booking_status,
        raw_payload
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
        'INITIATED', 'INITIATED',
        CAST(? AS JSON)
      )`,
      [
        bookingRef,
        meta.userId ?? null,
        mapped.seller_name,
        mapped.seller_phone,
        mapped.seller_email || null,
        mapped.vehicle_number,
        mapped.make,
        mapped.make_id,
        mapped.model,
        mapped.model_id,
        mapped.variant,
        mapped.variant_id,
        mapped.year,
        mapped.fuel_type,
        mapped.transmission,
        mapped.mileage,
        mapped.ownership,
        mapped.color,
        body.address != null ? String(body.address).trim() : null,
        body.city != null ? String(body.city).trim().slice(0, 20) : null,
        body.pincode != null ? String(body.pincode).trim().slice(0, 10) : null,
        inspectionDate,
        body.time != null ? String(body.time).trim().slice(0, 50) : null,
        amount,
        rawPayload,
      ]
    );

    const bookingId = insertResult.insertId;

    let order;
    try {
      order = await createRazorpayOrder({ receipt: bookingRef });
    } catch (e) {
      await connection.rollback();
      logger.error('Razorpay order creation failed', e?.message || e);
      throw e;
    }

    await connection.execute(
      `UPDATE inspection_bookings
       SET razorpay_order_id = ?, payment_status = 'PENDING', booking_status = 'PAYMENT_PENDING'
       WHERE id = ?`,
      [order.id, bookingId]
    );

    await connection.commit();

    logger.info('Booking created; Razorpay order attached', {
      booking_id: bookingId,
      booking_ref: bookingRef,
      razorpay_order_id: order.id,
    });

    return {
      bookingId,
      bookingRef,
      amount,
      order,
    };
  } catch (e) {
    await connection.rollback();
    throw e;
  } finally {
    connection.release();
  }
}

export async function findBookingByRef(bookingRef) {
  const ref = String(bookingRef || '').trim();
  const [rows] = await getPool().execute(
    `SELECT * FROM inspection_bookings WHERE booking_ref = ? LIMIT 1`,
    [ref]
  );
  return rows[0] || null;
}

export async function findBookingByRazorpayOrderId(orderId) {
  const [rows] = await getPool().execute(
    `SELECT * FROM inspection_bookings WHERE razorpay_order_id = ? LIMIT 1`,
    [orderId]
  );
  return rows[0] || null;
}

export async function confirmPaymentSuccess(bookingRef, paymentId, signature) {
  const ref = String(bookingRef).trim();
  await getPool().execute(
    `UPDATE inspection_bookings
     SET payment_status = 'SUCCESS',
         booking_status = 'CONFIRMED',
         razorpay_payment_id = ?,
         razorpay_signature = ?
     WHERE booking_ref = ?`,
    [paymentId, signature ?? null, ref]
  );
}

export async function markPaymentFailed(bookingRef) {
  const ref = String(bookingRef).trim();
  await getPool().execute(
    `UPDATE inspection_bookings SET payment_status = 'FAILED' WHERE booking_ref = ?`,
    [ref]
  );
}

export async function markPaymentFailedByOrderId(orderId) {
  await getPool().execute(
    `UPDATE inspection_bookings SET payment_status = 'FAILED' WHERE razorpay_order_id = ?`,
    [orderId]
  );
}

/**
 * Confirm by Razorpay order id (webhook / idempotency).
 */
export async function confirmPaymentSuccessByOrderId(orderId, paymentId, signature) {
  await getPool().execute(
    `UPDATE inspection_bookings
     SET payment_status = 'SUCCESS',
         booking_status = 'CONFIRMED',
         razorpay_payment_id = ?,
         razorpay_signature = ?
     WHERE razorpay_order_id = ?`,
    [paymentId, signature ?? null, orderId]
  );
}

export async function retryPaymentOrder(bookingRef) {
  const row = await findBookingByRef(bookingRef);
  if (!row) {
    const err = new Error('Booking not found');
    err.statusCode = 404;
    throw err;
  }
  if (row.payment_status === 'SUCCESS') {
    const err = new Error('Payment already successful; retry not allowed');
    err.statusCode = 400;
    throw err;
  }

  const order = await createRazorpayOrder({ receipt: row.booking_ref });

  await getPool().execute(
    `UPDATE inspection_bookings
     SET razorpay_order_id = ?, payment_status = 'PENDING', booking_status = 'PAYMENT_PENDING'
     WHERE booking_ref = ?`,
    [order.id, row.booking_ref]
  );

  logger.info('Payment retry: new Razorpay order', {
    booking_ref: row.booking_ref,
    razorpay_order_id: order.id,
  });

  return { booking: row, order };
}
