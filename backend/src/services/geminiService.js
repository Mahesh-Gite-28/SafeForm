'use strict';

const { GoogleGenAI, FinishReason } = require('@google/genai');

const config = require('../config');
const {
  FORM_ANALYSIS_SYSTEM_PROMPT,
  buildAnalysisContents,
} = require('../prompts/formAnalysis.prompt');
const {
  GeminiFormAnalysisSchema,
  geminiFormAnalysisJsonSchema,
} = require('../schemas');
const { createAppError } = require('../utils/appError');
const {
  MAX_PAGES_PER_CHUNK,
  DEFAULT_CHUNK_CONCURRENCY,
  chunkPages,
  runWithConcurrency,
  remapBatchRelativePages,
  mergeFormAnalyses,
} = require('./mergeFormAnalysis');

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

/**
 * Detects a per-day (daily) quota exhaustion specifically. Unlike per-minute
 * rate limits, a daily quota only resets on a daily boundary, so retrying
 * within the same request can never succeed and must fail fast with
 * `429 AI_QUOTA_EXCEEDED` instead of being retried and masked as a 502.
 *
 * Detection uses only the error status and message body. The message is never
 * logged.
 */
function isDailyQuotaError(err) {
  return err?.status === 429 && /PerDay|per day/i.test(err?.message ?? '');
}

function countTotalFields(analysis) {
  let count = 0;
  for (const section of analysis.sections) {
    count += section.fields.length;
  }
  return count;
}

function hasOutOfRangePage(rawChunk, totalPages) {
  for (const section of rawChunk.sections) {
    for (const field of section.fields) {
      if (field.page_number > totalPages) {
        return true;
      }
    }
  }
  for (const doc of rawChunk.supporting_documents) {
    if (doc.source_page !== null && doc.source_page > totalPages) {
      return true;
    }
  }
  return false;
}

/**
 * Calls `ai.models.generateContent` bounded by the remaining deadline and an
 * optional sibling-cancellation `parentSignal`.
 */
async function callWithTimeout(ai, request, remainingMs, parentSignal) {
  if (parentSignal && parentSignal.aborted) {
    const aborted = new Error('Batch cancelled because another chunk failed');
    aborted.code = 'BATCH_CANCELLED';
    throw aborted;
  }

  if (remainingMs <= 0) {
    throw createAppError(
      504,
      'AI_TIMEOUT',
      'Form analysis timed out. Please try again.',
    );
  }

  const controller = new AbortController();
  let timer;
  let onParentAbort;

  const cancelPromise = new Promise((_, reject) => {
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

    if (parentSignal) {
      onParentAbort = () => {
        controller.abort();
        const aborted = new Error('Batch cancelled because another chunk failed');
        aborted.code = 'BATCH_CANCELLED';
        reject(aborted);
      };
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  });

  try {
    const callPromise = ai.models.generateContent({
      ...request,
      config: {
        ...request.config,
        abortSignal: controller.signal,
      },
    });
    return await Promise.race([callPromise, cancelPromise]);
  } catch (err) {
    if (err && err.code === 'BATCH_CANCELLED') {
      throw err;
    }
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
    if (parentSignal && onParentAbort) {
      parentSignal.removeEventListener('abort', onParentAbort);
    }
  }
}

/**
 * Parses and validates a single chunk's Gemini response against
 * `GeminiFormAnalysisSchema`.
 * Throws:
 * - `AI_OUTPUT_TRUNCATED` (502) when `finishReason === MAX_TOKENS`
 * - `AI_SERVICE_ERROR` (502) for other non-STOP finish reasons
 * - `INVALID_JSON` sentinel error when text is missing, malformed JSON, fails
 *   schema validation, or references page numbers beyond `totalPages`
 */
function parseChunkResponse(response, { chunkPagesList, totalPages }) {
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

  const parsedResult = GeminiFormAnalysisSchema.safeParse(parsedJson);
  if (!parsedResult.success) {
    const err = new Error('Gemini response failed schema validation');
    err.code = 'INVALID_JSON';
    throw err;
  }

  const remapped = remapBatchRelativePages(parsedResult.data, chunkPagesList);
  if (hasOutOfRangePage(remapped, totalPages)) {
    const err = new Error('Gemini response referenced an out-of-range page number');
    err.code = 'INVALID_JSON';
    throw err;
  }

  return remapped;
}

/**
 * Creates a Gemini analysis service. Accepts injected `client`, `model`,
 * `timeoutMs`, `retryDelayMs`, and `concurrency` for unit testing without real
 * API calls.
 */
function createGeminiService(options = {}) {
  const model = options.model || config.geminiModel;
  const timeoutMs = options.timeoutMs !== undefined ? options.timeoutMs : DEFAULT_TIMEOUT_MS;
  const retryDelayMs =
    options.retryDelayMs !== undefined ? options.retryDelayMs : DEFAULT_RETRY_DELAY_MS;
  const concurrency =
    options.concurrency !== undefined ? options.concurrency : DEFAULT_CHUNK_CONCURRENCY;
  let clientInstance = options.client || null;

  function getClient() {
    if (!clientInstance) {
      clientInstance = new GoogleGenAI({ apiKey: config.geminiApiKey });
    }
    return clientInstance;
  }

  async function analyzeSingleChunk({
    ai,
    chunkPagesList,
    totalPages,
    language,
    allowedVaultKeys,
    formHint,
    deadline,
    parentSignal,
  }) {
    const request = {
      model,
      contents: buildAnalysisContents({
        pages: chunkPagesList,
        totalPages,
        language,
        allowedVaultKeys,
        formHint,
      }),
      config: {
        systemInstruction: FORM_ANALYSIS_SYSTEM_PROMPT,
        responseMimeType: 'application/json',
        responseJsonSchema: geminiFormAnalysisJsonSchema,
      },
    };

    let tempRetriesLeft = MAX_TEMP_ERROR_RETRIES;
    let jsonRetriesLeft = MAX_INVALID_JSON_RETRIES;

    while (true) {
      const remainingMs = deadline - Date.now();
      let response;

      try {
        response = await callWithTimeout(ai, request, remainingMs, parentSignal);
      } catch (err) {
        if (err.code === 'AI_TIMEOUT' || err.code === 'BATCH_CANCELLED') {
          throw err;
        }

        // A daily quota resets only on a daily boundary, so retrying here cannot
        // succeed. Fail fast with an explicit 429 instead of retrying and then
        // masking the failure as a generic 502 AI_SERVICE_ERROR.
        if (isDailyQuotaError(err)) {
          throw createAppError(
            429,
            'AI_QUOTA_EXCEEDED',
            'The daily AI analysis limit has been reached. Please try again later.',
          );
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

      try {
        return parseChunkResponse(response, {
          chunkPagesList,
          totalPages,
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
    }
  }

  /**
   * Sends uploaded blank form images to Gemini using structured JSON output.
   * Forms with more than 3 pages are analyzed in ordered groups of up to 3
   * pages with limited concurrency and merged into one validated response.
   * If any group fails, the entire request fails (never returns a partial guide).
   *
   * Never logs images, base64 data, API keys, prompts, or Gemini output.
   */
  async function analyzeFormPages({ pages, language, allowedVaultKeys, formHint }) {
    const ai = getClient();
    const totalPages = pages.length;
    const chunks = chunkPages(pages, MAX_PAGES_PER_CHUNK);
    const deadline = Date.now() + timeoutMs;

    let chunkResults;
    if (chunks.length === 1) {
      const single = await analyzeSingleChunk({
        ai,
        chunkPagesList: chunks[0],
        totalPages,
        language,
        allowedVaultKeys,
        formHint,
        deadline,
      });
      chunkResults = [single];
    } else {
      const groupController = new AbortController();
      chunkResults = await runWithConcurrency(
        chunks,
        concurrency,
        (chunkPagesList) =>
          analyzeSingleChunk({
            ai,
            chunkPagesList,
            totalPages,
            language,
            allowedVaultKeys,
            formHint,
            deadline,
            parentSignal: groupController.signal,
          }),
        () => groupController.abort(),
      );
    }

    const merged = mergeFormAnalyses(chunkResults, {
      language,
      pageCount: totalPages,
      allowedVaultKeys,
    });

    if (merged.sections.length === 0 || countTotalFields(merged) === 0) {
      throw createAppError(
        422,
        'UNREADABLE_FORM',
        'The uploaded image(s) do not appear to contain a readable form. Please upload clear photos of a blank physical form.',
      );
    }

    return merged;
  }

  return { analyzeFormPages };
}

const defaultService = createGeminiService();

module.exports = {
  DEFAULT_TIMEOUT_MS,
  createGeminiService,
  analyzeFormPages: defaultService.analyzeFormPages,
};
