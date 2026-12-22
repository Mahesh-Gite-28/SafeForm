'use strict';

const { Router } = require('express');

const { analyzeForm } = require('../controllers/analyzeForm.controller');
const { createAnalyzeFormRateLimiter } = require('../middleware/rateLimit');
const { uploadPages } = require('../middleware/upload');
const { validateAnalyzeForm } = require('../middleware/validateAnalyzeForm');

/**
 * Builds the analyze-form router with its own per-IP rate limiter instance.
 */
function createAnalyzeFormRoutes() {
  const router = Router();
  const rateLimiter = createAnalyzeFormRateLimiter();

  router.post(
    '/analyze-form',
    rateLimiter,
    uploadPages,
    validateAnalyzeForm,
    analyzeForm,
  );

  return router;
}

module.exports = { createAnalyzeFormRoutes };
