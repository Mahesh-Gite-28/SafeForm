'use strict';

const assert = require('node:assert/strict');
const { describe, it } = require('node:test');

const {
  FIELD_TYPES,
  SUPPORTING_DOCUMENT_STATUSES,
  FieldSchema,
  SectionSchema,
  SupportingDocumentSchema,
  FormAnalysisSchema,
  GeminiFormAnalysisSchema,
  geminiFormAnalysisJsonSchema,
  normalizeFormAnalysis,
} = require('../src/schemas');

function makeValidGeminiField(overrides = {}) {
  return {
    label: 'Applicant Name',
    page_number: 1,
    field_type: 'text',
    vault_key: 'full_name',
    explanation: 'Write your full name.',
    required: true,
    office_use_only: false,
    leave_blank: false,
    checkbox_options: [],
    format_hint: null,
    confidence: 0.92,
    source_evidence: 'Top of page 1',
    ...overrides,
  };
}

function makeValidGeminiOutput(overrides = {}) {
  return {
    form_title: 'General Application Form',
    sections: [
      {
        section_title: 'Personal Details',
        fields: [
          makeValidGeminiField({ label: 'Full Name', vault_key: 'full_name' }),
          makeValidGeminiField({
            label: 'Date of Birth',
            field_type: 'date',
            vault_key: 'dob',
            required: null,
            confidence: null,
          }),
        ],
      },
      {
        section_title: 'Declaration',
        fields: [
          makeValidGeminiField({
            label: 'Signature',
            page_number: 2,
            field_type: 'signature',
            vault_key: null,
            required: false,
            confidence: 0,
          }),
          makeValidGeminiField({
            label: 'Office Ref No.',
            page_number: 2,
            field_type: 'text',
            vault_key: 'pan_number',
            office_use_only: true,
            leave_blank: true,
            confidence: 1,
          }),
        ],
      },
    ],
    supporting_documents: [
      {
        document_name: 'ID Proof',
        status: 'required',
        reason: 'Listed under documents to attach.',
        submission_type: 'photocopy',
        source_page: 2,
      },
      {
        document_name: 'Address Proof',
        status: 'conditional',
        reason: 'Only if address changed.',
        submission_type: null,
        source_page: null,
      },
    ],
    warnings: ['Verify reverse side instructions.'],
    ...overrides,
  };
}

describe('formAnalysis Zod schemas', () => {
  it('supports every required field_type and rejects unknown types', () => {
    const expectedTypes = [
      'text',
      'date',
      'number',
      'phone',
      'email',
      'checkbox',
      'radio',
      'signature',
      'photo',
      'thumb_impression',
      'table',
      'other',
    ];
    assert.deepStrictEqual([...FIELD_TYPES], expectedTypes);

    for (const fieldType of expectedTypes) {
      const result = FieldSchema.safeParse({
        field_id: 'field_001',
        label: `Field (${fieldType})`,
        field_order: 1,
        page_number: 1,
        field_type: fieldType,
        vault_key: null,
        explanation: 'Explanation',
        required: null,
        office_use_only: false,
        leave_blank: false,
        checkbox_options: [],
        format_hint: null,
        confidence: null,
        source_evidence: 'Page 1',
      });
      assert.equal(result.success, true, `Expected field_type "${fieldType}" to be valid`);
    }

    const invalidType = FieldSchema.safeParse({
      field_id: 'field_001',
      label: 'Bad Field',
      field_order: 1,
      page_number: 1,
      field_type: 'select',
      vault_key: null,
      explanation: 'Explanation',
      required: true,
      office_use_only: false,
      leave_blank: false,
      checkbox_options: [],
      format_hint: null,
      confidence: 0.5,
      source_evidence: 'Page 1',
    });
    assert.equal(invalidType.success, false);
  });

  it('validates required (true/false/null) and confidence (0..1 or null)', () => {
    const baseField = {
      field_id: 'field_001',
      label: 'Name',
      field_order: 1,
      page_number: 1,
      field_type: 'text',
      vault_key: null,
      explanation: '',
      office_use_only: false,
      leave_blank: false,
      checkbox_options: [],
      format_hint: null,
      source_evidence: '',
    };

    for (const required of [true, false, null]) {
      for (const confidence of [0, 0.5, 1, null]) {
        const res = FieldSchema.safeParse({ ...baseField, required, confidence });
        assert.equal(res.success, true);
      }
    }

    assert.equal(
      FieldSchema.safeParse({ ...baseField, required: 'yes', confidence: 0.5 }).success,
      false,
    );
    assert.equal(
      FieldSchema.safeParse({ ...baseField, required: true, confidence: -0.01 }).success,
      false,
    );
    assert.equal(
      FieldSchema.safeParse({ ...baseField, required: true, confidence: 1.01 }).success,
      false,
    );
    assert.equal(
      FieldSchema.safeParse({ ...baseField, required: true, confidence: Number.NaN }).success,
      false,
    );
    assert.equal(
      FieldSchema.safeParse({ ...baseField, required: true, confidence: '0.8' }).success,
      false,
    );
  });

  it('validates Section and SupportingDocument schemas and rejects renamed/extra keys', () => {
    const validDoc = {
      document_id: 'doc_001',
      document_name: 'PAN Copy',
      status: 'conditional',
      reason: 'Required if income exceeds threshold.',
      submission_type: 'self-attested photocopy',
      source_page: 2,
    };
    assert.equal(SupportingDocumentSchema.safeParse(validDoc).success, true);
    assert.deepStrictEqual([...SUPPORTING_DOCUMENT_STATUSES], [
      'required',
      'conditional',
      'not_specified',
    ]);

    // Invalid status
    assert.equal(
      SupportingDocumentSchema.safeParse({ ...validDoc, status: 'optional' }).success,
      false,
    );
    // Extra / renamed property rejected
    assert.equal(
      SupportingDocumentSchema.safeParse({ ...validDoc, name: 'PAN Copy' }).success,
      false,
    );

    const validSection = {
      section_id: 'section_001',
      section_title: 'Untitled section',
      section_order: 1,
      fields: [],
    };
    assert.equal(SectionSchema.safeParse(validSection).success, true);
    assert.equal(
      SectionSchema.safeParse({ ...validSection, title: 'Wrong key' }).success,
      false,
    );
  });

  it('validates a full FormAnalysis and rejects invalid page refs, duplicate IDs, and unknown vault_key', () => {
    const valid = normalizeFormAnalysis(makeValidGeminiOutput(), {
      language: 'hi',
      pageCount: 2,
    });
    assert.equal(FormAnalysisSchema.safeParse(valid).success, true);

    // Invalid language
    assert.equal(FormAnalysisSchema.safeParse({ ...valid, language: 'fr' }).success, false);

    // page_number > page_count
    assert.equal(FormAnalysisSchema.safeParse({ ...valid, page_count: 1 }).success, false);

    // source_page > page_count
    const badSourcePage = structuredClone(valid);
    badSourcePage.supporting_documents[0].source_page = 3;
    assert.equal(FormAnalysisSchema.safeParse(badSourcePage).success, false);

    // Duplicate field_id across sections
    const dupFieldId = structuredClone(valid);
    dupFieldId.sections[1].fields[0].field_id = dupFieldId.sections[0].fields[0].field_id;
    assert.equal(FormAnalysisSchema.safeParse(dupFieldId).success, false);

    // Duplicate section_id
    const dupSectionId = structuredClone(valid);
    dupSectionId.sections[1].section_id = dupSectionId.sections[0].section_id;
    assert.equal(FormAnalysisSchema.safeParse(dupSectionId).success, false);

    // Duplicate document_id
    const dupDocId = structuredClone(valid);
    dupDocId.supporting_documents[1].document_id = dupDocId.supporting_documents[0].document_id;
    assert.equal(FormAnalysisSchema.safeParse(dupDocId).success, false);

    // Unknown vault_key rejected in final response contract
    const badVaultKey = structuredClone(valid);
    badVaultKey.sections[0].fields[0].vault_key = 'invented_key';
    assert.equal(FormAnalysisSchema.safeParse(badVaultKey).success, false);
  });
});

describe('Gemini schema and server normalization', () => {
  it('omits server-owned fields from both Gemini Zod schema and JSON Schema', () => {
    const json = geminiFormAnalysisJsonSchema;
    assert.equal(json.type, 'object');
    assert.equal(json.additionalProperties, false);

    // Top-level omits language and page_count
    assert.equal('language' in json.properties, false);
    assert.equal('page_count' in json.properties, false);

    // Section omits section_id and section_order
    const sectionProps = json.properties.sections.items.properties;
    assert.equal('section_id' in sectionProps, false);
    assert.equal('section_order' in sectionProps, false);

    // Field omits field_id and field_order, and keeps exact 12 field_type values
    const fieldProps = sectionProps.fields.items.properties;
    assert.equal('field_id' in fieldProps, false);
    assert.equal('field_order' in fieldProps, false);
    assert.deepStrictEqual(fieldProps.field_type.enum, [...FIELD_TYPES]);
    assert.deepStrictEqual(fieldProps.required.type, ['boolean', 'null']);
    assert.deepStrictEqual(fieldProps.confidence.anyOf, [
      { type: 'number', minimum: 0, maximum: 1 },
      { type: 'null' },
    ]);

    // SupportingDocument omits document_id
    const docProps = json.properties.supporting_documents.items.properties;
    assert.equal('document_id' in docProps, false);

    // GeminiFormAnalysisSchema rejects attempts to supply server-owned fields
    assert.equal(
      GeminiFormAnalysisSchema.safeParse({ ...makeValidGeminiOutput(), language: 'en' }).success,
      false,
    );
    assert.equal(
      GeminiFormAnalysisSchema.safeParse({ ...makeValidGeminiOutput(), page_count: 5 }).success,
      false,
    );
    const withSectionId = makeValidGeminiOutput();
    withSectionId.sections[0].section_id = 'spoofed';
    assert.equal(GeminiFormAnalysisSchema.safeParse(withSectionId).success, false);
    const withFieldId = makeValidGeminiOutput();
    withFieldId.sections[0].fields[0].field_id = 'spoofed';
    assert.equal(GeminiFormAnalysisSchema.safeParse(withFieldId).success, false);
  });

  it('assigns unique, stable server-owned IDs and orders and clears disallowed vault_keys', () => {
    const raw = makeValidGeminiOutput();
    raw.sections[0].fields[0].vault_key = 'full_name';
    raw.sections[0].fields[1].vault_key = 'unknown_key_from_ai';

    const result = normalizeFormAnalysis(raw, {
      language: 'mr',
      pageCount: 2,
      allowedVaultKeys: ['full_name'],
    });

    assert.equal(result.language, 'mr');
    assert.equal(result.page_count, 2);

    assert.equal(result.sections[0].section_id, 'section_001');
    assert.equal(result.sections[0].section_order, 1);
    assert.equal(result.sections[1].section_id, 'section_002');
    assert.equal(result.sections[1].section_order, 2);

    // field_id is globally unique; field_order resets per section
    assert.equal(result.sections[0].fields[0].field_id, 'field_001');
    assert.equal(result.sections[0].fields[0].field_order, 1);
    assert.equal(result.sections[0].fields[1].field_id, 'field_002');
    assert.equal(result.sections[0].fields[1].field_order, 2);
    assert.equal(result.sections[1].fields[0].field_id, 'field_003');
    assert.equal(result.sections[1].fields[0].field_order, 1);
    assert.equal(result.sections[1].fields[1].field_id, 'field_004');
    assert.equal(result.sections[1].fields[1].field_order, 2);

    // document_id is assigned sequentially
    assert.equal(result.supporting_documents[0].document_id, 'doc_001');
    assert.equal(result.supporting_documents[1].document_id, 'doc_002');

    // Vault key safety rules
    assert.equal(result.sections[0].fields[0].vault_key, 'full_name');
    assert.equal(result.sections[0].fields[1].vault_key, null); // unknown key cleared
    assert.equal(result.sections[1].fields[1].vault_key, null); // office_use_only / leave_blank cleared

    // Re-running with the same input produces byte-identical output
    const secondRun = normalizeFormAnalysis(raw, {
      language: 'mr',
      pageCount: 2,
      allowedVaultKeys: ['full_name'],
    });
    assert.deepStrictEqual(result, secondRun);
  });

  it('throws when server pageCount is smaller than a returned page_number', () => {
    assert.throws(() => {
      normalizeFormAnalysis(makeValidGeminiOutput(), {
        language: 'en',
        pageCount: 1,
      });
    });
  });

  it('clears valid registry key if not in client allowedVaultKeys', () => {
    const raw = makeValidGeminiOutput();
    const result = normalizeFormAnalysis(raw, {
      language: 'en',
      pageCount: 2,
      allowedVaultKeys: ['dob'],
    });

    assert.equal(result.sections[0].fields[0].vault_key, null); // full_name not allowed
    assert.equal(result.sections[0].fields[1].vault_key, 'dob');
  });
});
