/**
 * Sends a standardized success response envelope.
 * @param {import('express').Response} res
 * @param {number} statusCode
 * @param {unknown} data
 * @param {Record<string, unknown>} [meta]
 */
export function sendSuccess(res, statusCode, data, meta = {}) {
  return res.status(statusCode).json({
    success: true,
    data,
    meta: {
      requestId: res.locals.requestId ?? null,
      ...meta,
    },
  });
}

/**
 * Sends a standardized error response envelope.
 * @param {import('express').Response} res
 * @param {number} statusCode
 * @param {string} code
 * @param {string} message
 * @param {unknown} [details]
 */
export function sendError(res, statusCode, code, message, details = undefined) {
  const error = { code, message };
  if (details !== undefined) {
    error.details = details;
  }
  return res.status(statusCode).json({
    success: false,
    error,
    meta: {
      requestId: res.locals.requestId ?? null,
    },
  });
}
