'use strict';

const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png']);

/**
 * Inspects file magic bytes to detect whether a buffer starts with a valid
 * JPEG or PNG signature. Returns `'image/jpeg'`, `'image/png'`, or `null`.
 */
function detectImageMimeType(buffer) {
  if (!Buffer.isBuffer(buffer)) {
    return null;
  }

  if (buffer.length >= JPEG_SIGNATURE.length && buffer.subarray(0, 3).equals(JPEG_SIGNATURE)) {
    return 'image/jpeg';
  }

  if (buffer.length >= PNG_SIGNATURE.length && buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return 'image/png';
  }

  return null;
}

module.exports = {
  ALLOWED_MIME_TYPES,
  detectImageMimeType,
};
