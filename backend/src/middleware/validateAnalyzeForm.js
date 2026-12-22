'use strict';

const { z } = require('zod');

const config = require('../config');
const { filterAllowedVaultKeys } = require('../config/vaultKeys');
const { SUPPORTED_LANGUAGES } = require('../schemas');
const { createAppError } = require('../utils/appError');
const { detectImageMimeType } = require('../utils/imageSignature');
const { MAX_FILE_BYTES } = require('./upload');

const MAX_FORM_HINT_LENGTH = 100;

const languageSchema = z.enum(SUPPORTED_LANGUAGES);
const allowedVaultKeysSchema = z.array(z.string());
const formHintSchema = z.string().max(MAX_FORM_HINT_LENGTH);

/**
 * Validates multipart upload fields and verifies image magic bytes for
 * `POST /api/analyze-form`.
 *
 * Never logs request bodies, image buffers, base64 data, or Vault keys.
 */
function validateAnalyzeForm(req, _res, next) {
  const files = req.files;

  if (!Array.isArray(files) || files.length === 0) {
    next(createAppError(400, 'MISSING_PAGES', 'Upload at least 1 form page image.'));
    return;
  }

  if (files.length > config.maxPages) {
    next(
      createAppError(
        400,
        'TOO_MANY_PAGES',
        `You can upload at most ${config.maxPages} pages.`,
      ),
    );
    return;
  }

  for (const file of files) {
    if (!Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
      next(createAppError(400, 'EMPTY_FILE', 'Uploaded image files must not be empty.'));
      return;
    }

    if (file.buffer.length > MAX_FILE_BYTES) {
      next(
        createAppError(
          413,
          'FILE_TOO_LARGE',
          `Each image must be ${config.maxFileMb} MB or smaller.`,
        ),
      );
      return;
    }

    const detectedMime = detectImageMimeType(file.buffer);
    if (!detectedMime) {
      next(
        createAppError(
          415,
          'UNSUPPORTED_MEDIA_TYPE',
          'File signature does not match a valid JPG or PNG image.',
        ),
      );
      return;
    }

    if (detectedMime !== file.mimetype) {
      next(
        createAppError(
          415,
          'UNSUPPORTED_MEDIA_TYPE',
          'File content does not match the declared image MIME type.',
        ),
      );
      return;
    }
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};

  if (body.language === undefined) {
    next(createAppError(400, 'MISSING_LANGUAGE', 'The "language" field is required.'));
    return;
  }

  const languageResult = languageSchema.safeParse(body.language);
  if (!languageResult.success) {
    next(
      createAppError(
        400,
        'INVALID_LANGUAGE',
        'Language must be one of: en, hi, mr.',
      ),
    );
    return;
  }

  if (body.allowed_vault_keys === undefined) {
    next(
      createAppError(
        400,
        'MISSING_ALLOWED_VAULT_KEYS',
        'The "allowed_vault_keys" field is required.',
      ),
    );
    return;
  }

  if (typeof body.allowed_vault_keys !== 'string') {
    next(
      createAppError(
        400,
        'INVALID_ALLOWED_VAULT_KEYS',
        'allowed_vault_keys must be a JSON string array.',
      ),
    );
    return;
  }

  let parsedKeys;
  try {
    parsedKeys = JSON.parse(body.allowed_vault_keys);
  } catch {
    next(
      createAppError(
        400,
        'INVALID_ALLOWED_VAULT_KEYS',
        'allowed_vault_keys must be valid JSON representing an array of strings.',
      ),
    );
    return;
  }

  const keysResult = allowedVaultKeysSchema.safeParse(parsedKeys);
  if (!keysResult.success) {
    next(
      createAppError(
        400,
        'INVALID_ALLOWED_VAULT_KEYS',
        'allowed_vault_keys must be a JSON array of strings.',
      ),
    );
    return;
  }

  // Keep only keys present in both the client request and the server registry.
  const allowedVaultKeys = filterAllowedVaultKeys(keysResult.data);

  let formHint = null;
  if (body.form_hint !== undefined && body.form_hint !== '') {
    const hintResult = formHintSchema.safeParse(body.form_hint);
    if (!hintResult.success) {
      next(
        createAppError(
          400,
          'INVALID_FORM_HINT',
          `form_hint must be a string up to ${MAX_FORM_HINT_LENGTH} characters.`,
        ),
      );
      return;
    }
    formHint = hintResult.data;
  }

  req.validated = {
    pages: files.map((file, index) => ({
      pageNumber: index + 1,
      mimeType: file.mimetype,
      buffer: file.buffer,
    })),
    pageCount: files.length,
    language: languageResult.data,
    allowedVaultKeys,
    formHint,
  };

  next();
}

module.exports = {
  validateAnalyzeForm,
  SUPPORTED_LANGUAGES,
  MAX_FORM_HINT_LENGTH,
};
