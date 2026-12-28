import { AppError } from '../utils/appError.js';
import { sendError } from '../utils/apiResponse.js';
import { logger } from '../utils/logger.js';

/**
 * Handles unmatched routes with a standardized 404 JSON envelope.
 */
export function notFoundHandler(req, res) {
  return sendError(res, 404, 'ROUTE_NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`);
}

/**
 * Centralized Express error-handling middleware.
 */
export function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err?.name === 'MulterError') {
    return sendError(res, 400, 'UPLOAD_ERROR', err.message);
  }

  logger.error('Unhandled request error', {
    requestId: res.locals.requestId,
    method: req.method,
    path: req.originalUrl,
    message: err?.message,
    stack: err?.stack,
  });

  return sendError(res, 500, 'INTERNAL_ERROR', 'An unexpected error occurred');
}
