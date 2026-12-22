'use strict';

/**
 * Creates an HTTP error compatible with the central error handler envelope:
 * `{ success: false, error: { code, message } }`.
 */
function createAppError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

module.exports = { createAppError };
