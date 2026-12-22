'use strict';

require('dotenv').config();

/**
 * Reads a positive integer environment variable, falling back to the provided
 * default when it is missing or empty. Throws when the value is not a valid
 * positive integer so that bad configuration fails fast at startup.
 */
function readInt(name, fallback) {
  const raw = process.env[name];

  if (raw === undefined || raw === '') {
    return fallback;
  }

  const parsed = Number.parseInt(raw, 10);

  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Environment variable ${name} must be a positive integer.`);
  }

  return parsed;
}

const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: readInt('PORT', 3000),
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  // Verified against the official model list:
  // https://ai.google.dev/gemini-api/docs/models
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.8-flash',
  maxPages: readInt('MAX_PAGES', 10),
  maxFileMb: readInt('MAX_FILE_MB', 8),
};

// Fail fast: the server must never start without a Gemini API key.
if (!config.geminiApiKey) {
  throw new Error(
    'GEMINI_API_KEY is missing. Add it to backend/.env (see backend/.env.example) before starting SafeForm.',
  );
}

module.exports = config;
