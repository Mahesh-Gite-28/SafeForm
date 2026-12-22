'use strict';

const { GoogleGenAI, FinishReason } = require('@google/genai');

const config = require('../config');
const {
  FORM_ANALYSIS_SYSTEM_PROMPT,
  buildAnalysisContents,
} = require('../prompts/formAnalysis.prompt');
const {
  geminiFormAnalysisJsonSchema,
  normalizeFormAnalysis,
} = require('../schemas');
const { createAppError } = require('../utils/appError');

const DEFAULT_TIMEOUT_MS = 90 * 1000;
const DEFAULT_RETRY_DELAY_MS = 500;
const MAX_TEMP_ERROR_RETRIES = 1;
const MAX_INVALID_JSON_RETRIES = 1;

const TEMPORARY_HTTP_STATUSES = new Set([429, 500, 502, 503, 504]);
const TEMPORARY_ERROR_CODES = new Set([
  'ECONNRESET',
  'ETIMEDOUT',
  'EAI_AGAIN',
  'ENOTFOUND',
  'ECONNREFUSED',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_SOCKET',
]);

function sleep(ms) {
  if (ms <= 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTimeoutError(err) {
  if (!err) {
    return false;
  }
  return (
    err.name === 'AbortError' ||
    err.name === 'TimeoutError' ||
    err.code === 'AI_TIMEOUT'
  );
}

function isTemporaryError(err) {
  if (!err || isTimeoutError(err)) {
    return false;
  }
  if (typeof err.status === 'number' && TEMPORARY_HTTP_STATUSES.has(err.status)) {
    return true;
  }
  if (typeof err.code === 'string' && TEMPORARY_ERROR_CODES.has(err.code)) {
    return true;
  }
  if (err.cause && typeof err.cause.code === 'string' && TEMPORARY_ERROR_CODES.has(err.cause.code)) {
    return true;
  }
  return false;
}

function countTotalFields(analysis) {
  let count = 0;
  for (const section of analysis.sections) {
    count += section.fields.length;
  }
  return count;
}

/**
 * Calls `ai.models.generateContent` bounded by the remaining deadline.
 * Ensures the request aborts and never hangs past the 90s timeout even if the
 * underlying client ignores `abortSignal`.
 */
async function callWithTimeout(ai, request, remainingMs) {
  if (remainingMs <= 0) {
    throw createAppError(
      504,
      'AI_TIMEOUT',
      'Form analysis timed out. Please try again.',
    );
  }

  const controller = new AbortController();
  let timer;

  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(
        createAppError(
          504,
          'AI_TIMEOUT',
          'Form analysis timed out. Please try again.',
        ),
      );
    }, remainingMs);
  });

  try {
    const callPromise = ai.models.generateContent({
      ...request,
      config: {
        ...request.config,
        abortSignal: controller.signal,
      },
    });
    return await Promise.race([callPromise, timeoutPromise]);
  } catch (err) {
    if (isTimeoutError(err)) {
      throw createAppError(
        504,
        'AI_TIMEOUT',
        'Form analysis timed out. Please try again.',
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Parses and normalizes a Gemini response.
 * Throws:
 * - `AI_OUTPUT_TRUNCATED` (502) when `finishReason === MAX_TOKENS`
 * - `AI_SERVICE_ERROR` (502) for other non-STOP finish reasons
 * - `INVALID_JSON` sentinel error when text is missing, malformed JSON, or fails Zod validation
 */
function parseGeminiResponse(response, { language, pageCount, allowedVaultKeys }) {
  const candidate = response && Array.isArray(response.candidates)
    ? response.candidates[0]
    : undefined;
  const finishReason = candidate ? candidate.finishReason : undefined;

  if (finishReason === FinishReason.MAX_TOKENS) {
    throw createAppError(
      502,
      'AI_OUTPUT_TRUNCATED',
      'The form analysis output was cut off before finishing. Try uploading fewer pages at a time.',
    );
  }

  if (finishReason && finishReason !== FinishReason.STOP) {
    throw createAppError(
      502,
      'AI_SERVICE_ERROR',
      'The analysis service could not complete processing this form.',
    );
  }

  const rawText = response && typeof response.text === 'string' ? response.text.trim() : '';
  if (!rawText) {
    const err = new Error('Empty response text from Gemini');
    err.code = 'INVALID_JSON';
    throw err;
  }

  let parsedJson;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    const err = new Error('Malformed JSON returned by Gemini');
    err.code = 'INVALID_JSON';
    throw err;
  }

  try {
    return normalizeFormAnalysis(parsedJson, {
      language,
      pageCount,
      allowedVaultKeys,
    });
  } catch {
    const err = new Error('Gemini response failed schema validation');
    err.code = 'INVALID_JSON';
    throw err;
  }
}

/**
 * Creates a Gemini analysis service. Accepts injected `client`, `model`,
 * `timeoutMs`, and `retryDelayMs` for unit testing without real API calls.
 */
function createGeminiService(options = {}) {
  const model = options.model || config.geminiModel;
  const timeoutMs = options.timeoutMs !== undefined ? options.timeoutMs : DEFAULT_TIMEOUT_MS;
  const retryDelayMs =
    options.retryDelayMs !== undefined ? options.retryDelayMs : DEFAULT_RETRY_DELAY_MS;
  let clientInstance = options.client || null;

  function getClient() {
    if (!clientInstance) {
      clientInstance = new GoogleGenAI({ apiKey: config.geminiApiKey });
    }
    return clientInstance;
  }

  /**
   * Sends uploaded blank form images (in order with page numbers) to Gemini
   * using structured JSON output, retries once on temporary errors and once on
   * invalid JSON, rejects truncated output, and returns `422 UNREADABLE_FORM`
   * when no readable form fields are found.
   *
   * Never logs images, base64 data, API keys, prompts, or Gemini output.
   */
  async function analyzeFormPages({ pages, language, allowedVaultKeys, formHint }) {
    const ai = getClient();
    const request = {
      model,
      contents: buildAnalysisContents({ pages, language, allowedVaultKeys, formHint }),
      config: {
        systemInstruction: FORM_ANALYSIS_SYSTEM_PROMPT,
        responseMimeType: 'application/json',
        responseJsonSchema: geminiFormAnalysisJsonSchema,
      },
    };

    const deadline = Date.now() + timeoutMs;
    let tempRetriesLeft = MAX_TEMP_ERROR_RETRIES;
    let jsonRetriesLeft = MAX_INVALID_JSON_RETRIES;

    while (true) {
      const remainingMs = deadline - Date.now();
      let response;

      try {
        response = await callWithTimeout(ai, request, remainingMs);
      } catch (err) {
        if (err.code === 'AI_TIMEOUT') {
          throw err;
        }

        if (isTemporaryError(err) && tempRetriesLeft > 0) {
          tempRetriesLeft -= 1;
          const waitMs = Math.min(retryDelayMs, Math.max(0, deadline - Date.now()));
          await sleep(waitMs);
          continue;
        }

        throw createAppError(
          502,
          'AI_SERVICE_ERROR',
          'Failed to analyze the form with the AI service. Please try again.',
        );
      }

      let normalized;
      try {
        normalized = parseGeminiResponse(response, {
          language,
          pageCount: pages.length,
          allowedVaultKeys,
        });
      } catch (err) {
        if (err.code === 'INVALID_JSON') {
          if (jsonRetriesLeft > 0) {
            jsonRetriesLeft -= 1;
            continue;
          }
          throw createAppError(
            502,
            'AI_INVALID_RESPONSE',
            'The AI service returned an invalid response. Please try again.',
          );
        }

        // AI_OUTPUT_TRUNCATED or non-STOP AI_SERVICE_ERROR
        throw err;
      }

      if (normalized.sections.length === 0 || countTotalFields(normalized) === 0) {
        throw createAppError(
          422,
          'UNREADABLE_FORM',
          'The uploaded image(s) do not appear to contain a readable form. Please upload clear photos of a blank physical form.',
        );
      }

      return normalized;
    }
  }

  return { analyzeFormPages };
}

const defaultService = createGeminiService();

module.exports = {
  DEFAULT_TIMEOUT_MS,
  createGeminiService,
  analyzeFormPages: defaultService.analyzeFormPages,
};
