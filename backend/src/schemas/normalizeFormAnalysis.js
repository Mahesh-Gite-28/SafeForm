'use strict';

const { VAULT_KEY_SET } = require('../config/vaultKeys');
const {
  FormAnalysisSchema,
  GeminiFormAnalysisSchema,
} = require('./formAnalysis.schema');

function formatId(prefix, number) {
  return `${prefix}_${String(number).padStart(3, '0')}`;
}

/**
 * Validates raw Gemini structured output and enriches it with server-owned
 * fields (`language`, `page_count`, `section_id`, `section_order`, `field_id`,
 * `field_order`, and `document_id`) so IDs and ordering are always unique and
 * deterministic.
 *
 * Also clears `vault_key` when:
 * - the field is `office_use_only` or `leave_blank`,
 * - the key is not in the server's canonical Vault registry, or
 * - `allowedVaultKeys` is supplied and the key is not in it.
 */
function normalizeFormAnalysis(rawOutput, { language, pageCount, allowedVaultKeys } = {}) {
  const parsed = GeminiFormAnalysisSchema.parse(rawOutput);
  const allowedSet =
    allowedVaultKeys === undefined ? null : new Set(allowedVaultKeys);

  let nextFieldNumber = 1;

  const sections = parsed.sections.map((section, sectionIndex) => ({
    section_id: formatId('section', sectionIndex + 1),
    section_title: section.section_title,
    section_order: sectionIndex + 1,
    fields: section.fields.map((field, fieldIndex) => {
      const fieldId = formatId('field', nextFieldNumber);
      nextFieldNumber += 1;

      let vaultKey = null;
      if (
        !field.office_use_only &&
        !field.leave_blank &&
        field.vault_key !== null &&
        VAULT_KEY_SET.has(field.vault_key) &&
        (allowedSet === null || allowedSet.has(field.vault_key))
      ) {
        vaultKey = field.vault_key;
      }

      return {
        field_id: fieldId,
        label: field.label,
        field_order: fieldIndex + 1,
        page_number: field.page_number,
        field_type: field.field_type,
        vault_key: vaultKey,
        explanation: field.explanation,
        required: field.required,
        office_use_only: field.office_use_only,
        leave_blank: field.leave_blank,
        checkbox_options: [...field.checkbox_options],
        format_hint: field.format_hint,
        confidence: field.confidence,
        source_evidence: field.source_evidence,
      };
    }),
  }));

  const supporting_documents = parsed.supporting_documents.map((doc, docIndex) => ({
    document_id: formatId('doc', docIndex + 1),
    document_name: doc.document_name,
    status: doc.status,
    reason: doc.reason,
    submission_type: doc.submission_type,
    source_page: doc.source_page,
  }));

  const normalized = {
    form_title: parsed.form_title,
    language,
    page_count: pageCount,
    sections,
    supporting_documents,
    warnings: [...parsed.warnings],
  };

  return FormAnalysisSchema.parse(normalized);
}

module.exports = {
  normalizeFormAnalysis,
  formatId,
};
