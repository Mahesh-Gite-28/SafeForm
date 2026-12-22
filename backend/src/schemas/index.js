'use strict';

const formAnalysisSchema = require('./formAnalysis.schema');
const { geminiFormAnalysisJsonSchema } = require('./formAnalysis.jsonSchema');
const { normalizeFormAnalysis, formatId } = require('./normalizeFormAnalysis');

module.exports = {
  ...formAnalysisSchema,
  geminiFormAnalysisJsonSchema,
  normalizeFormAnalysis,
  formatId,
};
