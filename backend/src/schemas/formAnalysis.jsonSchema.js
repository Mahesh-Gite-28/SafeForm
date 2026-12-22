'use strict';

const { z } = require('zod');

const { GeminiFormAnalysisSchema } = require('./formAnalysis.schema');

/**
 * JSON Schema derived directly from `GeminiFormAnalysisSchema` for use with
 * `@google/genai` `config.responseJsonSchema`.
 *
 * Deriving it from the Zod schema keeps both definitions in strict sync.
 */
const geminiFormAnalysisJsonSchema = z.toJSONSchema(GeminiFormAnalysisSchema, {
  target: 'draft-2020-12',
});

module.exports = {
  geminiFormAnalysisJsonSchema,
};
