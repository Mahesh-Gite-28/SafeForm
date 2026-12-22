'use strict';

const assert = require('node:assert/strict');
const { describe, it } = require('node:test');

const { detectImageMimeType } = require('../src/utils/imageSignature');

describe('detectImageMimeType', () => {
  it('detects JPEG signature', () => {
    const buf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    assert.equal(detectImageMimeType(buf), 'image/jpeg');
  });

  it('detects PNG signature', () => {
    const buf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    assert.equal(detectImageMimeType(buf), 'image/png');
  });

  it('rejects non-JPG/PNG signatures and invalid inputs', () => {
    assert.equal(detectImageMimeType(Buffer.from('GIF89a')), null);
    assert.equal(detectImageMimeType(Buffer.from('%PDF-1.7')), null);
    assert.equal(detectImageMimeType(Buffer.from('hello world')), null);
    assert.equal(detectImageMimeType(Buffer.from([0xff, 0xd8])), null);
    assert.equal(detectImageMimeType(Buffer.from([0x89, 0x50, 0x4e, 0x47])), null);
    assert.equal(detectImageMimeType(Buffer.alloc(0)), null);
    assert.equal(detectImageMimeType('not a buffer'), null);
    assert.equal(detectImageMimeType(null), null);
  });
});
