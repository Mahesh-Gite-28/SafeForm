'use strict';

const { normalizeFormAnalysis } = require('../schemas');

const SAMPLE_GEMINI_OUTPUT = {
  form_title: 'Sample Form (Stub Response)',
  sections: [
    {
      section_title: 'A. APPLICANT DETAILS',
      fields: [
        {
          label: 'Full Name of Applicant',
          page_number: 1,
          field_type: 'text',
          vault_key: 'full_name',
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
          label: 'Date of Birth',
          page_number: 1,
          field_type: 'date',
          vault_key: 'dob',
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
          label: 'For Office Use Only',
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

/**
 * Returns a fixed sample FormAnalysis payload normalized through the Step 3
 * response contract. No Gemini call is made and no response payload is logged.
 */
function buildSampleAnalysis({ language, pageCount, allowedVaultKeys }) {
  return normalizeFormAnalysis(SAMPLE_GEMINI_OUTPUT, {
    language,
    pageCount,
    allowedVaultKeys,
  });
}

/**
 * POST /api/analyze-form — validates upload and returns a fixed sample response.
 */
function analyzeForm(req, res) {
  const data = buildSampleAnalysis(req.validated);
  res.status(200).json({ success: true, data });
}

module.exports = { analyzeForm, buildSampleAnalysis };
