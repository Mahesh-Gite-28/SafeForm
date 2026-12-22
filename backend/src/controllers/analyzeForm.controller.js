'use strict';

/**
 * Returns a fixed sample FormAnalysis payload matching `app/src/types/form.ts`.
 * No Gemini call is made in Step 2, and no response payload is logged.
 */
function buildSampleAnalysis({ language, pageCount, allowedVaultKeys }) {
  const allowedSet = new Set(allowedVaultKeys);
  const pickKey = (key) => (allowedSet.has(key) ? key : null);

  return {
    form_title: 'Sample Form (Stub Response)',
    language,
    page_count: pageCount,
    sections: [
      {
        section_id: 'section_a',
        section_title: 'A. APPLICANT DETAILS',
        section_order: 1,
        fields: [
          {
            field_id: 'field_001',
            label: 'Full Name of Applicant',
            field_order: 1,
            page_number: 1,
            field_type: 'text',
            vault_key: pickKey('full_name'),
            explanation: 'Enter your full name as it appears on your official identity document.',
            required: true,
            office_use_only: false,
            leave_blank: false,
            checkbox_options: [],
            format_hint: 'Block letters recommended',
            confidence: 0.95,
            source_evidence: 'Sample stub field (no Gemini analysis performed)',
          },
          {
            field_id: 'field_002',
            label: 'Date of Birth',
            field_order: 2,
            page_number: 1,
            field_type: 'date',
            vault_key: pickKey('dob'),
            explanation: 'Write your date of birth in DD/MM/YYYY format.',
            required: true,
            office_use_only: false,
            leave_blank: false,
            checkbox_options: [],
            format_hint: 'DD/MM/YYYY',
            confidence: 0.95,
            source_evidence: 'Sample stub field (no Gemini analysis performed)',
          },
          {
            field_id: 'field_003',
            label: 'For Office Use Only',
            field_order: 3,
            page_number: 1,
            field_type: 'text',
            vault_key: null,
            explanation: 'Leave this field blank. It will be filled by the concerned office.',
            required: false,
            office_use_only: true,
            leave_blank: true,
            checkbox_options: [],
            format_hint: null,
            confidence: 0.99,
            source_evidence: 'Sample stub field (no Gemini analysis performed)',
          },
        ],
      },
    ],
    supporting_documents: [
      {
        document_id: 'doc_001',
        document_name: 'Sample Supporting Document',
        status: 'not_specified',
        reason: 'Stub response only. Real document requirements will be extracted in Step 4.',
        submission_type: null,
        source_page: 1,
      },
    ],
    warnings: [
      'This is a fixed sample response from Step 2. Gemini analysis is not enabled yet.',
    ],
  };
}

/**
 * POST /api/analyze-form — validates upload and returns a fixed sample response.
 */
function analyzeForm(req, res) {
  const data = buildSampleAnalysis(req.validated);
  res.status(200).json({ success: true, data });
}

module.exports = { analyzeForm, buildSampleAnalysis };
