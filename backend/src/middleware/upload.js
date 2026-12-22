'use strict';

const multer = require('multer');

const config = require('../config');
const { createAppError } = require('../utils/appError');
const { ALLOWED_MIME_TYPES } = require('../utils/imageSignature');

const BYTES_PER_MB = 1024 * 1024;
const MAX_FILE_BYTES = config.maxFileMb * BYTES_PER_MB;
const MAX_FIELD_BYTES = BYTES_PER_MB;
const MAX_NON_FILE_FIELDS = 10;

const upload = multer({
  // Security rule: keep uploaded images strictly in memory; never write to disk.
  storage: multer.memoryStorage(),
  limits: {
    files: config.maxPages,
    fileSize: MAX_FILE_BYTES,
    fieldSize: MAX_FIELD_BYTES,
    fields: MAX_NON_FILE_FIELDS,
  },
  fileFilter(_req, file, callback) {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      callback(
        createAppError(
          415,
          'UNSUPPORTED_MEDIA_TYPE',
          'Only JPG and PNG images are supported.',
        ),
      );
      return;
    }

    callback(null, true);
  },
});

const parsePagesArray = upload.array('pages', config.maxPages);

/**
 * Translates Multer errors into consistent 4xx API errors with clear codes.
 */
function mapMulterError(err) {
  switch (err.code) {
    case 'LIMIT_FILE_SIZE':
      return createAppError(
        413,
        'FILE_TOO_LARGE',
        `Each image must be ${config.maxFileMb} MB or smaller.`,
      );
    case 'LIMIT_FILE_COUNT':
      return createAppError(
        400,
        'TOO_MANY_PAGES',
        `You can upload at most ${config.maxPages} pages.`,
      );
    case 'LIMIT_UNEXPECTED_FILE':
      if (err.field === 'pages') {
        return createAppError(
          400,
          'TOO_MANY_PAGES',
          `You can upload at most ${config.maxPages} pages.`,
        );
      }
      return createAppError(
        400,
        'UNEXPECTED_FILE_FIELD',
        'Unexpected file field. Upload images using the "pages" field.',
      );
    case 'LIMIT_FIELD_VALUE':
      return createAppError(413, 'FIELD_TOO_LARGE', 'A form field exceeds the allowed size.');
    case 'LIMIT_FIELD_COUNT':
      return createAppError(400, 'TOO_MANY_FIELDS', 'Too many form fields in upload.');
    default:
      return createAppError(400, 'INVALID_UPLOAD', 'Invalid multipart upload request.');
  }
}

/**
 * Parses `multipart/form-data` with up to `MAX_PAGES` image files under `pages`
 * stored purely in memory.
 */
function uploadPages(req, res, next) {
  parsePagesArray(req, res, (err) => {
    if (!err) {
      next();
      return;
    }

    if (err instanceof multer.MulterError) {
      next(mapMulterError(err));
      return;
    }

    next(err);
  });
}

module.exports = {
  uploadPages,
  MAX_FILE_BYTES,
};
