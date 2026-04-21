import { logger } from '../utils/logger.js';

export class AppError extends Error {
  /**
   * @param {string} message
   * @param {number} [statusCode=500]
   * @param {boolean} [exposeInProd=false]
   */
  constructor(message, statusCode = 500, exposeInProd = false) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.exposeInProd = exposeInProd;
  }
}

export function notFoundHandler(req, res, next) {
  res.status(404).json({ success: false, message: `Cannot ${req.method} ${req.originalUrl}` });
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  const status = err.statusCode && Number.isFinite(err.statusCode) ? err.statusCode : 500;
  const isDev = process.env.NODE_ENV !== 'production';

  if (status >= 500) {
    logger.error(err.message, isDev ? err.stack : undefined);
  } else {
    logger.warn(err.message);
  }

  const body = {
    success: false,
    message: err.message || 'Internal Server Error',
  };

  if (isDev && err.details) {
    body.details = err.details;
  }

  const exposeInProd =
    (err instanceof AppError && err.exposeInProd) || err.exposeInProd === true;
  if (status >= 500 && !isDev && !exposeInProd) {
    body.message = 'Internal Server Error';
  }

  res.status(status).json(body);
}
