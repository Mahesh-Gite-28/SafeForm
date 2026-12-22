'use strict';

const { rateLimit } = require('express-rate-limit');

const ANALYZE_FORM_WINDOW_MS = 60 * 1000;
const ANALYZE_FORM_MAX_REQUESTS = 5;

/**
 * Creates a per-IP rate limiter for `POST /api/analyze-form`:
 * 5 requests per minute. Returns the standard error envelope with HTTP 429.
 */
function createAnalyzeFormRateLimiter() {
  return rateLimit({
    windowMs: ANALYZE_FORM_WINDOW_MS,
    limit: ANALYZE_FORM_MAX_REQUESTS,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler(_req, res) {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests. Please wait a minute and try again.',
        },
      });
    },
  });
}

module.exports = {
  ANALYZE_FORM_WINDOW_MS,
  ANALYZE_FORM_MAX_REQUESTS,
  createAnalyzeFormRateLimiter,
};
