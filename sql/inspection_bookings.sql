-- =============================================================================
-- nxcar.in Book Inspection — database + inspection_bookings
-- =============================================================================
-- Run this whole file once in MySQL Workbench (lightning icon) or:
--   mysql -u root -p < sql/inspection_bookings.sql
--
-- IMPORTANT:
-- • The name in CREATE DATABASE / USE must match DB_NAME in your .env file.
-- • Default below is `test_inspection`. To use another schema (e.g. `world`),
--   change BOTH lines, then set DB_NAME the same in .env.
-- • Avoid the sample `world` DB for production; use a dedicated schema.
-- =============================================================================

CREATE DATABASE IF NOT EXISTS `test_inspection`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `test_inspection`;

CREATE TABLE IF NOT EXISTS inspection_bookings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_ref VARCHAR(30) NOT NULL,
  user_id BIGINT NULL,
  seller_name VARCHAR(100) NULL,
  seller_phone VARCHAR(20) NULL,
  seller_email VARCHAR(100) NULL,

  vehicle_number VARCHAR(30) NULL,
  make VARCHAR(100) NULL,
  make_id INT NULL,
  model VARCHAR(100) NULL,
  model_id INT NULL,
  variant VARCHAR(200) NULL,
  variant_id INT NULL,
  year VARCHAR(10) NULL,
  fuel_type VARCHAR(50) NULL,
  transmission VARCHAR(50) NULL,
  mileage VARCHAR(30) NULL,
  ownership VARCHAR(10) NULL,
  color VARCHAR(100) NULL,

  address TEXT NULL,
  city VARCHAR(20) NULL,
  pincode VARCHAR(10) NULL,

  inspection_date DATETIME NULL,
  time_slot VARCHAR(50) NULL,

  amount DECIMAL(10, 2) NOT NULL DEFAULT 399.00,

  payment_status VARCHAR(30) NOT NULL DEFAULT 'INITIATED',
  booking_status VARCHAR(30) NOT NULL DEFAULT 'INITIATED',

  razorpay_order_id VARCHAR(100) NULL,
  razorpay_payment_id VARCHAR(100) NULL,
  razorpay_signature VARCHAR(255) NULL,

  raw_payload JSON NULL,

  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE KEY uq_booking_ref (booking_ref),
  KEY idx_razorpay_order_id (razorpay_order_id),
  KEY idx_payment_status (payment_status),
  KEY idx_booking_status (booking_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
