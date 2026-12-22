'use strict';

const { Router } = require('express');

const { createAnalyzeFormController } = require('../controllers/analyzeForm.controller');
const { createAnalyzeFormRateLimiter } = require('../middleware/rateLimit');
const { uploadPages } = require('../middleware/upload');
const { validateAnalyzeForm } = require('../middleware/validateAnalyzeForm');

/**
 * Builds the analyze-form router with its own per-IP rate limiter instance.
 */
function createAnalyzeFormRoutes(options = {}) {
  const router = Router();
  const rateLimiter = createAnalyzeFormRateLimiter();
  const analyzeForm = createAnalyzeFormController(options);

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
