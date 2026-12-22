'use strict';

const geminiService = require('../services/geminiService');

/**
 * Creates the POST /api/analyze-form controller handler.
 * Accepts an optional `analyzeFormFn` override for tests without real API calls.
 * Never logs uploaded images, base64 data, request bodies, or Gemini output.
 */
function createAnalyzeFormController(options = {}) {
  const analyzeFormPages = options.analyzeFormFn || geminiService.analyzeFormPages;

  return async function analyzeForm(req, res, next) {
    try {
      const data = await analyzeFormPages({
        pages: req.validated.pages,
        language: req.validated.language,
        allowedVaultKeys: req.validated.allowedVaultKeys,
        formHint: req.validated.formHint,
      });

      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };
}

const analyzeForm = createAnalyzeFormController();

module.exports = {
  createAnalyzeFormController,
  analyzeForm,
};
