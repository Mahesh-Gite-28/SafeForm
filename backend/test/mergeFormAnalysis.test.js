'use strict';

const assert = require('node:assert/strict');
const { describe, it } = require('node:test');

const {
  MAX_PAGES_PER_CHUNK,
  DEFAULT_CHUNK_CONCURRENCY,
  chunkPages,
  remapBatchRelativePages,
  mergeFormAnalyses,
} = require('../src/services/mergeFormAnalysis');

function makeField(label, pageNumber, overrides = {}) {
  return {
    label,
    page_number: pageNumber,
    field_type: 'text',
    vault_key: null,
    explanation: `Fill ${label}.`,
    required: null,
    office_use_only: false,
    leave_blank: false,
    checkbox_options: [],
    format_hint: null,
    confidence: 0.9,
    source_evidence: `Page ${pageNumber}`,
    ...overrides,
  };
}

describe('chunkPages', () => {
  it('uses chunk size 3 and default concurrency 2', () => {
    assert.equal(MAX_PAGES_PER_CHUNK, 3);
    assert.equal(DEFAULT_CHUNK_CONCURRENCY, 2);
  });

  it('keeps up to 3 pages in one chunk and splits longer forms preserving page numbers', () => {
    const pages3 = [1, 2, 3].map((n) => ({ mimeType: 'image/jpeg', buffer: Buffer.from(`p${n}`) }));
    const chunks3 = chunkPages(pages3);
    assert.equal(chunks3.length, 1);
    assert.deepStrictEqual(
      chunks3[0].map((p) => p.pageNumber),
      [1, 2, 3],
    );

    const pages5 = [1, 2, 3, 4, 5].map((n) => ({
      mimeType: 'image/jpeg',
      buffer: Buffer.from(`p${n}`),
    }));
    const chunks5 = chunkPages(pages5);
    assert.equal(chunks5.length, 2);
    assert.deepStrictEqual(
      chunks5.map((c) => c.map((p) => p.pageNumber)),
      [
        [1, 2, 3],
        [4, 5],
      ],
    );

    const pages10 = Array.from({ length: 10 }, (_, i) => ({
      pageNumber: i + 1,
      mimeType: 'image/png',
      buffer: Buffer.from(`p${i + 1}`),
    }));
    const chunks10 = chunkPages(pages10);
    assert.deepStrictEqual(
      chunks10.map((c) => c.map((p) => p.pageNumber)),
      [[1, 2, 3], [4, 5, 6], [7, 8, 9], [10]],
    );
  });
});

describe('remapBatchRelativePages', () => {
  it('remaps batch-relative page numbers on non-first chunks', () => {
    const rawChunk = {
      form_title: 'Long Form',
      sections: [
        {
          section_title: 'Section B',
          fields: [makeField('City', 1), makeField('State', 2)],
        },
      ],
      supporting_documents: [
        {
          document_name: 'ID Proof',
          status: 'required',
          reason: 'On page 2 of batch',
          submission_type: 'photocopy',
          source_page: 2,
        },
      ],
      warnings: [],
    };

    const remapped = remapBatchRelativePages(rawChunk, [{ pageNumber: 4 }, { pageNumber: 5 }]);
    assert.deepStrictEqual(
      remapped.sections[0].fields.map((f) => f.page_number),
      [4, 5],
    );
    assert.equal(remapped.supporting_documents[0].source_page, 5);
  });

  it('leaves already-global page numbers untouched', () => {
    const rawChunk = {
      form_title: 'Long Form',
      sections: [{ section_title: 'S', fields: [makeField('City', 4), makeField('State', 5)] }],
      supporting_documents: [],
      warnings: [],
    };
    const untouched = remapBatchRelativePages(rawChunk, [{ pageNumber: 4 }, { pageNumber: 5 }]);
    assert.deepStrictEqual(
      untouched.sections[0].fields.map((f) => f.page_number),
      [4, 5],
    );
  });
});

describe('mergeFormAnalyses', () => {
  it('joins continued sections (same title or cont. suffix), keeps page order, and re-assigns unique IDs', () => {
    const chunk1 = {
      form_title: 'General Application Form',
      sections: [
        {
          section_title: 'A. PERSONAL DETAILS',
          fields: [makeField('Full Name', 1, { vault_key: 'full_name' })],
        },
        {
          section_title: 'B. ADDRESS DETAILS',
          fields: [makeField('Address Line 1', 2), makeField('City', 3)],
        },
      ],
      supporting_documents: [
        {
          document_name: 'Proof of Identity',
          status: 'not_specified',
          reason: 'Mentioned in header.',
          submission_type: null,
          source_page: 1,
        },
      ],
      warnings: ['Check spelling carefully.'],
    };

    const chunk2 = {
      form_title: 'Untitled form',
      sections: [
        {
          section_title: 'b. address details (continued)',
          fields: [makeField('State', 4, { vault_key: 'state' }), makeField('PIN Code', 5)],
        },
        {
          section_title: 'C. DECLARATION',
          fields: [makeField('Signature', 6, { field_type: 'signature' })],
        },
      ],
      supporting_documents: [
        {
          document_name: 'proof of identity.',
          status: 'required',
          reason: 'Mandatory self-attested copy required per page 5 instructions.',
          submission_type: 'self-attested photocopy',
          source_page: 5,
        },
        {
          document_name: 'Income Certificate',
          status: 'conditional',
          reason: 'Only if applying for fee waiver.',
          submission_type: 'photocopy',
          source_page: 6,
        },
      ],
      warnings: ['  check spelling carefully.  ', 'Verify dates.'],
    };

    const merged = mergeFormAnalyses([chunk1, chunk2], {
      language: 'hi',
      pageCount: 6,
      allowedVaultKeys: ['full_name', 'state'],
    });

    assert.equal(merged.form_title, 'General Application Form');
    assert.equal(merged.language, 'hi');
    assert.equal(merged.page_count, 6);

    // 3 sections total (B joined across chunk boundary, C stayed separate)
    assert.equal(merged.sections.length, 3);
    assert.deepStrictEqual(
      merged.sections.map((s) => s.section_id),
      ['section_001', 'section_002', 'section_003'],
    );
    assert.deepStrictEqual(
      merged.sections.map((s) => s.section_order),
      [1, 2, 3],
    );
    assert.equal(merged.sections[1].section_title, 'B. ADDRESS DETAILS');
    assert.deepStrictEqual(
      merged.sections[1].fields.map((f) => f.label),
      ['Address Line 1', 'City', 'State', 'PIN Code'],
    );
    assert.deepStrictEqual(
      merged.sections[1].fields.map((f) => f.field_order),
      [1, 2, 3, 4],
    );
    assert.deepStrictEqual(
      merged.sections.flatMap((s) => s.fields.map((f) => f.field_id)),
      ['field_001', 'field_002', 'field_003', 'field_004', 'field_005', 'field_006'],
    );
    assert.equal(merged.sections[0].fields[0].vault_key, 'full_name');
    assert.equal(merged.sections[1].fields[2].vault_key, 'state');

    // Supporting documents deduplicated with stronger status & richer fields kept
    assert.equal(merged.supporting_documents.length, 2);
    assert.deepStrictEqual(
      merged.supporting_documents.map((d) => d.document_id),
      ['doc_001', 'doc_002'],
    );
    assert.equal(merged.supporting_documents[0].status, 'required');
    assert.equal(merged.supporting_documents[0].submission_type, 'self-attested photocopy');
    assert.match(merged.supporting_documents[0].reason, /self-attested copy/);

    // Warnings deduplicated; no unclear-page or missing-back-page warning on clean 6-page form
    assert.deepStrictEqual(merged.warnings, ['Check spelling carefully.', 'Verify dates.']);
  });

  it('joins contiguous "Untitled section" into the previous section across a chunk boundary', () => {
    const chunk1 = {
      form_title: 'Form',
      sections: [
        {
          section_title: 'Education Table',
          fields: [makeField('10th School', 3)],
        },
      ],
      supporting_documents: [],
      warnings: [],
    };
    const chunk2 = {
      form_title: 'Form',
      sections: [
        {
          section_title: 'Untitled section',
          fields: [makeField('12th School', 4)],
        },
      ],
      supporting_documents: [],
      warnings: [],
    };

    const merged = mergeFormAnalyses([chunk1, chunk2], { language: 'en', pageCount: 4 });
    assert.equal(merged.sections.length, 1);
    assert.equal(merged.sections[0].section_title, 'Education Table');
    assert.deepStrictEqual(
      merged.sections[0].fields.map((f) => f.label),
      ['10th School', '12th School'],
    );
  });

  it('adds warnings for unclear pages with no detected fields and for likely missing back page', () => {
    const chunk1 = {
      form_title: 'Notice Form',
      sections: [
        {
          section_title: 'Main',
          fields: [
            makeField('Applicant Name', 1),
            makeField('Declaration', 2, { explanation: 'See instructions overleaf (P.T.O.).' }),
          ],
        },
      ],
      supporting_documents: [],
      warnings: [],
    };
    const chunk2 = {
      form_title: 'Notice Form',
      sections: [],
      supporting_documents: [],
      warnings: [],
    };

    const merged = mergeFormAnalyses([chunk1, chunk2], { language: 'en', pageCount: 5 });
    assert.ok(merged.warnings.some((w) => /Page 3 appears unclear/i.test(w)));
    assert.ok(merged.warnings.some((w) => /Page 4 appears unclear/i.test(w)));
    assert.ok(merged.warnings.some((w) => /Page 5 appears unclear/i.test(w)));
    assert.ok(merged.warnings.some((w) => /missing back page/i.test(w)));
  });

  it('adds a missing back page hint when only 1 page is uploaded', () => {
    const merged = mergeFormAnalyses(
      [
        {
          form_title: 'Single Sheet',
          sections: [{ section_title: 'Main', fields: [makeField('Name', 1)] }],
          supporting_documents: [],
          warnings: [],
        },
      ],
      { language: 'en', pageCount: 1 },
    );

    assert.ok(merged.warnings.some((w) => /back page/i.test(w)));
  });

  it('preserves page order if chunks return fields out of order', () => {
    const merged = mergeFormAnalyses(
      [
        {
          form_title: 'Reordered',
          sections: [
            { section_title: 'Late Section', fields: [makeField('Field P3', 3)] },
            { section_title: 'Early Section', fields: [makeField('Field P1', 1)] },
          ],
          supporting_documents: [],
          warnings: [],
        },
      ],
      { language: 'en', pageCount: 3 },
    );

    assert.deepStrictEqual(
      merged.sections.map((s) => s.section_title),
      ['Early Section', 'Late Section'],
    );
    assert.deepStrictEqual(
      merged.sections.map((s) => s.section_order),
      [1, 2],
    );
  });
});
