'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { describe, it } = require('node:test');

const {
  parseCliArgs,
  discoverFormFolders,
  summarizeFormAnalysis,
  runEvaluation,
} = require('../scripts/evaluate');

function makeJpeg(tag = '1') {
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(tag)]);
}

function makePng(tag = '1') {
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.from(tag),
  ]);
}

function makeTempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'safeform-eval-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

describe('evaluate.js helpers', () => {
  it('parses CLI arguments and rejects unsupported languages', () => {
    const parsed = parseCliArgs(['--lang', 'hi', '--dir', './custom-forms']);
    assert.equal(parsed.language, 'hi');
    assert.equal(parsed.reportDir, path.resolve('./custom-forms', '_reports'));

    assert.throws(() => parseCliArgs(['--lang', 'fr']));
    assert.throws(() => parseCliArgs(['--unknown']));
  });

  it('handles missing and empty test-forms directories gracefully', async (t) => {
    const base = makeTempDir(t);
    const missing = await runEvaluation({
      dir: path.join(base, 'does-not-exist'),
      printInstructions: false,
      printSummary: false,
    });
    assert.equal(missing.report, null);
    assert.equal(missing.reportPaths, null);

    const emptyDir = path.join(base, 'empty');
    fs.mkdirSync(emptyDir);
    const empty = await runEvaluation({
      dir: emptyDir,
      printInstructions: false,
      printSummary: false,
    });
    assert.equal(empty.report, null);
    assert.equal(empty.reportPaths, null);
  });

  it('discovers valid JPG/PNG pages in natural order and skips empty/invalid/ignored entries', (t) => {
    const dir = makeTempDir(t);

    // Ignored folders
    fs.mkdirSync(path.join(dir, '_reports'));
    fs.mkdirSync(path.join(dir, '.hidden'));

    // Empty/invalid-only folder -> skipped
    const emptyForm = path.join(dir, 'empty-form');
    fs.mkdirSync(emptyForm);
    fs.writeFileSync(path.join(emptyForm, 'notes.txt'), 'not an image');
    fs.writeFileSync(path.join(emptyForm, 'zero.jpg'), Buffer.alloc(0));
    fs.writeFileSync(path.join(emptyForm, 'spoofed.jpg'), 'not a real jpeg');

    // Valid form with page10 vs page2 ordering
    const validForm = path.join(dir, 'form-a');
    fs.mkdirSync(validForm);
    fs.writeFileSync(path.join(validForm, 'page10.png'), makePng('10'));
    fs.writeFileSync(path.join(validForm, 'page2.jpg'), makeJpeg('2'));
    fs.writeFileSync(path.join(validForm, 'page1.jpeg'), makeJpeg('1'));
    fs.writeFileSync(path.join(validForm, 'readme.md'), 'ignore');

    const discovered = discoverFormFolders(dir);
    assert.equal(discovered.exists, true);
    assert.deepStrictEqual(discovered.skipped, ['empty-form']);
    assert.equal(discovered.folders.length, 1);
    assert.equal(discovered.folders[0].name, 'form-a');
    assert.deepStrictEqual(
      discovered.folders[0].pages.map((p) => [p.fileName, p.pageNumber, p.mimeType]),
      [
        ['page1.jpeg', 1, 'image/jpeg'],
        ['page2.jpg', 2, 'image/jpeg'],
        ['page10.png', 3, 'image/png'],
      ],
    );
  });

  it('summarizes analysis metrics including low-confidence fields (< 0.7)', () => {
    const summary = summarizeFormAnalysis(
      'sample-form',
      {
        form_title: 'Sample',
        language: 'mr',
        page_count: 2,
        sections: [
          {
            section_id: 'section_001',
            section_title: 'A',
            section_order: 1,
            fields: [
              {
                field_id: 'field_001',
                label: 'Name',
                field_order: 1,
                page_number: 1,
                field_type: 'text',
                vault_key: 'full_name',
                explanation: 'e',
                required: true,
                office_use_only: false,
                leave_blank: false,
                checkbox_options: [],
                format_hint: null,
                confidence: 0.95,
                source_evidence: 'p1',
              },
              {
                field_id: 'field_002',
                label: 'Ambiguous Branch',
                field_order: 2,
                page_number: 2,
                field_type: 'text',
                vault_key: 'bank_branch_name',
                explanation: 'e',
                required: null,
                office_use_only: false,
                leave_blank: false,
                checkbox_options: [],
                format_hint: null,
                confidence: 0.55,
                source_evidence: 'p2',
              },
              {
                field_id: 'field_003',
                label: 'Boundary Field',
                field_order: 3,
                page_number: 2,
                field_type: 'text',
                vault_key: null,
                explanation: 'e',
                required: null,
                office_use_only: false,
                leave_blank: false,
                checkbox_options: [],
                format_hint: null,
                confidence: 0.7,
                source_evidence: 'p2',
              },
            ],
          },
        ],
        supporting_documents: [],
        warnings: ['Check reverse side.'],
      },
      123,
    );

    assert.equal(summary.section_count, 1);
    assert.equal(summary.field_count, 3);
    assert.equal(summary.mapped_key_count, 2);
    assert.deepStrictEqual(summary.mapped_keys, ['full_name', 'bank_branch_name']);
    assert.equal(summary.low_confidence_fields.length, 1);
    assert.equal(summary.low_confidence_fields[0].field_id, 'field_002');
    assert.deepStrictEqual(summary.warnings, ['Check reverse side.']);
    assert.equal(summary.duration_ms, 123);
  });

  it('writes JSON and Markdown reports, captures errors per form, and never leaks base64 data', async (t) => {
    const dir = makeTempDir(t);
    const formOk = path.join(dir, 'form-1-ok');
    const formErr = path.join(dir, 'form-2-err');
    fs.mkdirSync(formOk);
    fs.mkdirSync(formErr);
    const secretMarker = 'UNIQUE_IMAGE_BYTES_MARKER';
    fs.writeFileSync(path.join(formOk, 'p1.jpg'), makeJpeg(secretMarker));
    fs.writeFileSync(path.join(formErr, 'p1.png'), makePng('bad'));

    let callIndex = 0;
    const { report, reportPaths } = await runEvaluation({
      dir,
      language: 'en',
      printInstructions: false,
      printSummary: false,
      analyzeFormFn: async ({ pages, language }) => {
        callIndex += 1;
        if (callIndex === 2) {
          const err = new Error('Unreadable form');
          err.code = 'UNREADABLE_FORM';
          throw err;
        }
        return {
          form_title: 'Form 1',
          language,
          page_count: pages.length,
          sections: [
            {
              section_id: 'section_001',
              section_title: 'S1',
              section_order: 1,
              fields: [
                {
                  field_id: 'field_001',
                  label: 'Full Name',
                  field_order: 1,
                  page_number: 1,
                  field_type: 'text',
                  vault_key: 'full_name',
                  explanation: 'Raw explanation should not be dumped',
                  required: true,
                  office_use_only: false,
                  leave_blank: false,
                  checkbox_options: [],
                  format_hint: null,
                  confidence: 0.6,
                  source_evidence: 'p1',
                },
              ],
            },
          ],
          supporting_documents: [],
          warnings: ['Only 1 page uploaded.'],
        };
      },
    });

    assert.equal(report.totals.forms, 2);
    assert.equal(report.totals.succeeded, 1);
    assert.equal(report.totals.failed, 1);
    assert.equal(report.results[0].status, 'ok');
    assert.equal(report.results[1].status, 'error');
    assert.equal(report.results[1].error.code, 'UNREADABLE_FORM');

    const jsonText = fs.readFileSync(reportPaths.jsonPath, 'utf8');
    const mdText = fs.readFileSync(reportPaths.mdPath, 'utf8');

    assert.ok(jsonText.includes('form-1-ok'));
    assert.ok(jsonText.includes('UNREADABLE_FORM'));
    assert.ok(mdText.includes('# SafeForm Evaluation Report'));
    assert.ok(mdText.includes('low_confidence') === false);
    assert.ok(mdText.includes('Low-confidence fields (< 0.7)'));

    // Ensure no image bytes, base64, or raw explanation dumps appear in reports.
    const base64Marker = makeJpeg(secretMarker).toString('base64');
    assert.equal(jsonText.includes(secretMarker), false);
    assert.equal(jsonText.includes(base64Marker), false);
    assert.equal(jsonText.includes('Raw explanation should not be dumped'), false);
    assert.equal(mdText.includes(secretMarker), false);
    assert.equal(mdText.includes(base64Marker), false);
  });
});
