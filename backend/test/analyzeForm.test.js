'use strict';

const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const request = require('supertest');

const { FinishReason } = require('@google/genai');

const { createApp } = require('../server');
const { createGeminiService } = require('../src/services/geminiService');

function makeMockRawGeminiOutput() {
  return {
    form_title: 'Mocked Gemini Form',
    sections: [
      {
        section_title: 'A. APPLICANT DETAILS',
        fields: [
          {
            label: 'Full Name of Applicant',
            page_number: 1,
            field_type: 'text',
            vault_key: 'full_name',
            explanation: 'Enter your full name.',
            required: true,
            office_use_only: false,
            leave_blank: false,
            checkbox_options: [],
            format_hint: null,
            confidence: 0.95,
            source_evidence: 'Page 1',
          },
          {
            label: 'Date of Birth',
            page_number: 1,
            field_type: 'date',
            vault_key: 'dob',
            explanation: 'Write your date of birth.',
            required: true,
            office_use_only: false,
            leave_blank: false,
            checkbox_options: [],
            format_hint: 'DD/MM/YYYY',
            confidence: 0.95,
            source_evidence: 'Page 1',
          },
          {
            label: 'For Office Use Only',
            page_number: 1,
            field_type: 'text',
            vault_key: null,
            explanation: 'Leave blank.',
            required: false,
            office_use_only: true,
            leave_blank: true,
            checkbox_options: [],
            format_hint: null,
            confidence: 0.99,
            source_evidence: 'Page 1',
          },
        ],
      },
    ],
    supporting_documents: [
      {
        document_name: 'ID Proof',
        status: 'not_specified',
        reason: 'Mocked doc.',
        submission_type: null,
        source_page: 1,
      },
    ],
    warnings: [],
  };
}

function createTestApp(geminiImpl) {
  const client = {
    models: {
      generateContent: async (req) => {
        if (geminiImpl) {
          return geminiImpl(req);
        }
        return {
          text: JSON.stringify(makeMockRawGeminiOutput()),
          candidates: [{ finishReason: FinishReason.STOP }],
        };
      },
    },
  };
  const service = createGeminiService({ client, retryDelayMs: 0 });
  return createApp({ analyzeFormFn: service.analyzeFormPages });
}

// Minimal valid magic-byte buffers held purely in memory.
function makeJpegBuffer(extraBytes = 16) {
  const header = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
  return Buffer.concat([header, Buffer.alloc(extraBytes)]);
}

function makePngBuffer(extraBytes = 16) {
  const header = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([header, Buffer.alloc(extraBytes)]);
}

function assertErrorEnvelope(body, expectedCode) {
  assert.equal(body.success, false);
  assert.ok(body.error && typeof body.error === 'object');
  assert.equal(body.error.code, expectedCode);
  assert.equal(typeof body.error.message, 'string');
  assert.ok(body.error.message.length > 0);
}

describe('GET /health', () => {
  it('returns { success: true }', async () => {
    const res = await request(createApp()).get('/health');
    assert.equal(res.status, 200);
    assert.deepStrictEqual(res.body, { success: true });
  });
});

describe('POST /api/analyze-form', () => {
  it('accepts a valid single JPG upload and returns the FormAnalysis sample shape', async () => {
    const res = await request(createTestApp())
      .post('/api/analyze-form')
      .field('language', 'en')
      .field('allowed_vault_keys', JSON.stringify(['full_name', 'dob']))
      .attach('pages', makeJpegBuffer(), {
        filename: 'page1.jpg',
        contentType: 'image/jpeg',
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);

    const { data } = res.body;
    assert.deepStrictEqual(Object.keys(data).sort(), [
      'form_title',
      'language',
      'page_count',
      'sections',
      'supporting_documents',
      'warnings',
    ]);
    assert.equal(data.language, 'en');
    assert.equal(data.page_count, 1);
    assert.ok(Array.isArray(data.sections) && data.sections.length > 0);
    assert.ok(Array.isArray(data.supporting_documents));
    assert.ok(Array.isArray(data.warnings));

    const firstSection = data.sections[0];
    assert.deepStrictEqual(Object.keys(firstSection).sort(), [
      'fields',
      'section_id',
      'section_order',
      'section_title',
    ]);

    const firstField = firstSection.fields[0];
    assert.deepStrictEqual(Object.keys(firstField).sort(), [
      'checkbox_options',
      'confidence',
      'explanation',
      'field_id',
      'field_order',
      'field_type',
      'format_hint',
      'label',
      'leave_blank',
      'office_use_only',
      'page_number',
      'required',
      'source_evidence',
      'vault_key',
    ]);
    assert.equal(firstField.vault_key, 'full_name');
    assert.equal(firstSection.fields[1].vault_key, 'dob');
    assert.equal(firstSection.fields[2].vault_key, null);
  });

  it('accepts multiple mixed JPG/PNG pages with hi language and valid form_hint', async () => {
    const res = await request(createTestApp())
      .post('/api/analyze-form')
      .field('language', 'hi')
      .field('allowed_vault_keys', JSON.stringify(['full_name', 'unknown_key']))
      .field('form_hint', 'a'.repeat(100))
      .attach('pages', makeJpegBuffer(), { filename: 'p1.jpg', contentType: 'image/jpeg' })
      .attach('pages', makePngBuffer(), { filename: 'p2.png', contentType: 'image/png' })
      .attach('pages', makeJpegBuffer(), { filename: 'p3.jpeg', contentType: 'image/jpeg' });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.language, 'hi');
    assert.equal(res.body.data.page_count, 3);
    // full_name is in both lists; dob was not requested so must be null.
    const fields = res.body.data.sections[0].fields;
    assert.equal(fields[0].vault_key, 'full_name');
    assert.equal(fields[1].vault_key, null);
  });

  it('accepts mr language and empty allowed_vault_keys array', async () => {
    const res = await request(createTestApp())
      .post('/api/analyze-form')
      .field('language', 'mr')
      .field('allowed_vault_keys', '[]')
      .attach('pages', makePngBuffer(), { filename: 'p1.png', contentType: 'image/png' });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.language, 'mr');
    for (const field of res.body.data.sections[0].fields) {
      assert.equal(field.vault_key, null);
    }
  });

  it('accepts the maximum of 10 pages', async () => {
    const req = request(createTestApp())
      .post('/api/analyze-form')
      .field('language', 'en')
      .field('allowed_vault_keys', '["full_name"]');

    for (let i = 1; i <= 10; i += 1) {
      req.attach('pages', makeJpegBuffer(), {
        filename: `page${i}.jpg`,
        contentType: 'image/jpeg',
      });
    }

    const res = await req;
    assert.equal(res.status, 200);
    assert.equal(res.body.data.page_count, 10);
  });

  it('returns 400 when pages are missing', async () => {
    const res = await request(createApp())
      .post('/api/analyze-form')
      .field('language', 'en')
      .field('allowed_vault_keys', '[]');

    assert.equal(res.status, 400);
    assertErrorEnvelope(res.body, 'MISSING_PAGES');
  });

  it('returns 400 when more than 10 pages are uploaded', async () => {
    const req = request(createApp())
      .post('/api/analyze-form')
      .field('language', 'en')
      .field('allowed_vault_keys', '[]');

    for (let i = 1; i <= 11; i += 1) {
      req.attach('pages', makeJpegBuffer(), {
        filename: `page${i}.jpg`,
        contentType: 'image/jpeg',
      });
    }

    const res = await req;
    assert.equal(res.status, 400);
    assertErrorEnvelope(res.body, 'TOO_MANY_PAGES');
  });

  it('returns 400 for an unexpected file field name', async () => {
    const res = await request(createApp())
      .post('/api/analyze-form')
      .field('language', 'en')
      .field('allowed_vault_keys', '[]')
      .attach('images', makeJpegBuffer(), {
        filename: 'p1.jpg',
        contentType: 'image/jpeg',
      });

    assert.equal(res.status, 400);
    assertErrorEnvelope(res.body, 'UNEXPECTED_FILE_FIELD');
  });

  it('returns 400 for an empty image file', async () => {
    const res = await request(createApp())
      .post('/api/analyze-form')
      .field('language', 'en')
      .field('allowed_vault_keys', '[]')
      .attach('pages', Buffer.alloc(0), {
        filename: 'empty.jpg',
        contentType: 'image/jpeg',
      });

    assert.equal(res.status, 400);
    assertErrorEnvelope(res.body, 'EMPTY_FILE');
  });

  it('returns 400 when language is missing or invalid', async () => {
    const missing = await request(createApp())
      .post('/api/analyze-form')
      .field('allowed_vault_keys', '[]')
      .attach('pages', makeJpegBuffer(), { filename: 'p1.jpg', contentType: 'image/jpeg' });
    assert.equal(missing.status, 400);
    assertErrorEnvelope(missing.body, 'MISSING_LANGUAGE');

    const invalid = await request(createApp())
      .post('/api/analyze-form')
      .field('language', 'fr')
      .field('allowed_vault_keys', '[]')
      .attach('pages', makeJpegBuffer(), { filename: 'p1.jpg', contentType: 'image/jpeg' });
    assert.equal(invalid.status, 400);
    assertErrorEnvelope(invalid.body, 'INVALID_LANGUAGE');
  });

  it('returns 400 when allowed_vault_keys is missing or not a JSON string array', async () => {
    const missing = await request(createApp())
      .post('/api/analyze-form')
      .field('language', 'en')
      .attach('pages', makeJpegBuffer(), { filename: 'p1.jpg', contentType: 'image/jpeg' });
    assert.equal(missing.status, 400);
    assertErrorEnvelope(missing.body, 'MISSING_ALLOWED_VAULT_KEYS');

    const badJson = await request(createApp())
      .post('/api/analyze-form')
      .field('language', 'en')
      .field('allowed_vault_keys', '{not-json')
      .attach('pages', makeJpegBuffer(), { filename: 'p1.jpg', contentType: 'image/jpeg' });
    assert.equal(badJson.status, 400);
    assertErrorEnvelope(badJson.body, 'INVALID_ALLOWED_VAULT_KEYS');

    const notArray = await request(createApp())
      .post('/api/analyze-form')
      .field('language', 'en')
      .field('allowed_vault_keys', '{"full_name":true}')
      .attach('pages', makeJpegBuffer(), { filename: 'p1.jpg', contentType: 'image/jpeg' });
    assert.equal(notArray.status, 400);
    assertErrorEnvelope(notArray.body, 'INVALID_ALLOWED_VAULT_KEYS');

    const nonStringItem = await request(createApp())
      .post('/api/analyze-form')
      .field('language', 'en')
      .field('allowed_vault_keys', '["full_name", 42]')
      .attach('pages', makeJpegBuffer(), { filename: 'p1.jpg', contentType: 'image/jpeg' });
    assert.equal(nonStringItem.status, 400);
    assertErrorEnvelope(nonStringItem.body, 'INVALID_ALLOWED_VAULT_KEYS');
  });

  it('returns 400 when form_hint exceeds 100 characters', async () => {
    const res = await request(createApp())
      .post('/api/analyze-form')
      .field('language', 'en')
      .field('allowed_vault_keys', '[]')
      .field('form_hint', 'x'.repeat(101))
      .attach('pages', makeJpegBuffer(), { filename: 'p1.jpg', contentType: 'image/jpeg' });

    assert.equal(res.status, 400);
    assertErrorEnvelope(res.body, 'INVALID_FORM_HINT');
  });

  it('returns 413 when an uploaded file exceeds 8 MB', async () => {
    const oversized = makeJpegBuffer(8 * 1024 * 1024 + 1);
    const res = await request(createApp())
      .post('/api/analyze-form')
      .field('language', 'en')
      .field('allowed_vault_keys', '[]')
      .attach('pages', oversized, { filename: 'huge.jpg', contentType: 'image/jpeg' });

    assert.equal(res.status, 413);
    assertErrorEnvelope(res.body, 'FILE_TOO_LARGE');
  });

  it('returns 415 for disallowed MIME type', async () => {
    const res = await request(createApp())
      .post('/api/analyze-form')
      .field('language', 'en')
      .field('allowed_vault_keys', '[]')
      .attach('pages', Buffer.from('plain text'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      });

    assert.equal(res.status, 415);
    assertErrorEnvelope(res.body, 'UNSUPPORTED_MEDIA_TYPE');
  });

  it('returns 415 when magic bytes do not match JPEG or PNG', async () => {
    const res = await request(createApp())
      .post('/api/analyze-form')
      .field('language', 'en')
      .field('allowed_vault_keys', '[]')
      .attach('pages', Buffer.from('not really a jpeg image'), {
        filename: 'fake.jpg',
        contentType: 'image/jpeg',
      });

    assert.equal(res.status, 415);
    assertErrorEnvelope(res.body, 'UNSUPPORTED_MEDIA_TYPE');
  });

  it('returns 415 when magic bytes do not match the declared image MIME type', async () => {
    const res = await request(createApp())
      .post('/api/analyze-form')
      .field('language', 'en')
      .field('allowed_vault_keys', '[]')
      .attach('pages', makePngBuffer(), {
        filename: 'actually-png.jpg',
        contentType: 'image/jpeg',
      });

    assert.equal(res.status, 415);
    assertErrorEnvelope(res.body, 'UNSUPPORTED_MEDIA_TYPE');
  });

  it('rate limits POST /api/analyze-form to 5 requests per minute per IP (429)', async () => {
    const app = createTestApp();

    for (let i = 1; i <= 5; i += 1) {
      const ok = await request(app)
        .post('/api/analyze-form')
        .field('language', 'en')
        .field('allowed_vault_keys', '["full_name"]')
        .attach('pages', makeJpegBuffer(), { filename: 'p1.jpg', contentType: 'image/jpeg' });
      assert.equal(ok.status, 200, `Expected request ${i} to succeed`);
    }

    const limited = await request(app)
      .post('/api/analyze-form')
      .field('language', 'en')
      .field('allowed_vault_keys', '["full_name"]')
      .attach('pages', makeJpegBuffer(), { filename: 'p1.jpg', contentType: 'image/jpeg' });
    assert.equal(limited.status, 429);
    assertErrorEnvelope(limited.body, 'RATE_LIMIT_EXCEEDED');

    // Health endpoint remains available when analyze-form is rate limited.
    const health = await request(app).get('/health');
    assert.equal(health.status, 200);
    assert.deepStrictEqual(health.body, { success: true });
  });

  it('returns 422 UNREADABLE_FORM through HTTP when Gemini finds no readable fields', async () => {
    const app = createTestApp(() => ({
      text: JSON.stringify({
        form_title: 'Unreadable',
        sections: [],
        supporting_documents: [],
        warnings: ['Image is not a form.'],
      }),
      candidates: [{ finishReason: FinishReason.STOP }],
    }));

    const res = await request(app)
      .post('/api/analyze-form')
      .field('language', 'en')
      .field('allowed_vault_keys', '[]')
      .attach('pages', makeJpegBuffer(), { filename: 'p1.jpg', contentType: 'image/jpeg' });

    assert.equal(res.status, 422);
    assertErrorEnvelope(res.body, 'UNREADABLE_FORM');
  });

  it('returns 502 AI_OUTPUT_TRUNCATED through HTTP when Gemini hits MAX_TOKENS', async () => {
    const app = createTestApp(() => ({
      text: JSON.stringify(makeMockRawGeminiOutput()),
      candidates: [{ finishReason: FinishReason.MAX_TOKENS }],
    }));

    const res = await request(app)
      .post('/api/analyze-form')
      .field('language', 'en')
      .field('allowed_vault_keys', '[]')
      .attach('pages', makeJpegBuffer(), { filename: 'p1.jpg', contentType: 'image/jpeg' });

    assert.equal(res.status, 502);
    assertErrorEnvelope(res.body, 'AI_OUTPUT_TRUNCATED');
  });

  it('returns 504 AI_TIMEOUT through HTTP when Gemini times out', async () => {
    const timeoutService = createGeminiService({
      client: { models: { generateContent: () => new Promise(() => {}) } },
      timeoutMs: 25,
      retryDelayMs: 0,
    });
    const app = createApp({ analyzeFormFn: timeoutService.analyzeFormPages });

    const res = await request(app)
      .post('/api/analyze-form')
      .field('language', 'en')
      .field('allowed_vault_keys', '[]')
      .attach('pages', makeJpegBuffer(), { filename: 'p1.jpg', contentType: 'image/jpeg' });

    assert.equal(res.status, 504);
    assertErrorEnvelope(res.body, 'AI_TIMEOUT');
  });
});
