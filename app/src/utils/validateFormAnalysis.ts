import type {
  Field,
  FormAnalysis,
  Section,
  SupportingDocument,
  SupportingDocumentStatus,
} from '@/types';

const VALID_DOCUMENT_STATUSES = new Set<SupportingDocumentStatus>([
  'required',
  'conditional',
  'not_specified',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isValidField(value: unknown): value is Field {
  if (!isRecord(value)) {
    return false;
  }

  const requiredValid = value.required === null || typeof value.required === 'boolean';
  const vaultKeyValid = value.vault_key === null || typeof value.vault_key === 'string';
  const formatHintValid = value.format_hint === null || typeof value.format_hint === 'string';
  const confidenceValid =
    value.confidence === null ||
    (typeof value.confidence === 'number' &&
      Number.isFinite(value.confidence) &&
      value.confidence >= 0 &&
      value.confidence <= 1);

  return (
    isNonEmptyString(value.field_id) &&
    isNonEmptyString(value.label) &&
    isPositiveInteger(value.field_order) &&
    isPositiveInteger(value.page_number) &&
    isNonEmptyString(value.field_type) &&
    vaultKeyValid &&
    typeof value.explanation === 'string' &&
    requiredValid &&
    typeof value.office_use_only === 'boolean' &&
    typeof value.leave_blank === 'boolean' &&
    isStringArray(value.checkbox_options) &&
    formatHintValid &&
    confidenceValid &&
    typeof value.source_evidence === 'string'
  );
}

function isValidSection(value: unknown): value is Section {
  if (!isRecord(value)) {
    return false;
  }

  return (
    isNonEmptyString(value.section_id) &&
    isNonEmptyString(value.section_title) &&
    isPositiveInteger(value.section_order) &&
    Array.isArray(value.fields) &&
    value.fields.every(isValidField)
  );
}

function isValidSupportingDocument(value: unknown): value is SupportingDocument {
  if (!isRecord(value)) {
    return false;
  }

  const submissionTypeValid =
    value.submission_type === null || typeof value.submission_type === 'string';
  const sourcePageValid =
    value.source_page === null || isPositiveInteger(value.source_page);

  return (
    isNonEmptyString(value.document_id) &&
    isNonEmptyString(value.document_name) &&
    typeof value.status === 'string' &&
    VALID_DOCUMENT_STATUSES.has(value.status as SupportingDocumentStatus) &&
    typeof value.reason === 'string' &&
    submissionTypeValid &&
    sourcePageValid
  );
}

/**
 * Runtime guard validating that a backend payload matches `FormAnalysis`
 * (`app/src/types/form.ts`) before returning it to the UI.
 */
export function isValidFormAnalysis(value: unknown): value is FormAnalysis {
  if (!isRecord(value)) {
    return false;
  }

  return (
    isNonEmptyString(value.form_title) &&
    isNonEmptyString(value.language) &&
    isPositiveInteger(value.page_count) &&
    Array.isArray(value.sections) &&
    value.sections.every(isValidSection) &&
    Array.isArray(value.supporting_documents) &&
    value.supporting_documents.every(isValidSupportingDocument) &&
    isStringArray(value.warnings)
  );
}
