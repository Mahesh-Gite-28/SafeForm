'use strict';

const config = require('../config');

/** Handles requests that match no route. */
function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: { code: 'NOT_FOUND', message: 'The requested resource was not found.' },
  });
}

/**
 * Central error handler. Always answers with the shared error envelope and
 * never leaks stack traces or internal details to the client.
 *
 * Express identifies error handlers by their four arguments, so `next` must
 * stay in the signature even though it is unused.
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const status = Number.isInteger(err.status) && err.status >= 400 ? err.status : 500;
  const code = typeof err.code === 'string' && err.code ? err.code : 'INTERNAL_ERROR';
  const message =
    status === 500 ? 'Something went wrong. Please try again.' : err.message || 'Request failed.';

  // Server-side log only. Never log request bodies, images, base64 data,
  // API keys or Gemini output.
  const detail = config.nodeEnv === 'production' ? '' : ` ${err.name || 'Error'}`;
  console.error(`[error] ${req.method} ${req.path} -> ${status} ${code}${detail}`);

  res.status(status).json({ success: false, error: { code, message } });
}

module.exports = { notFoundHandler, errorHandler };
