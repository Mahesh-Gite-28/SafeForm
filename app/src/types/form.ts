/**
 * Form analysis types.
 * Property names follow AGENTS.MD Section 9 exactly (Gemini output contract).
 */

import type { VaultKey } from '@/types/vault';

/** A single field detected on a form. */
export type Field = {
  field_id: string;
  label: string;
  field_order: number;
  page_number: number;
  field_type: string;
  vault_key: VaultKey | null;
  explanation: string;
  required: boolean | null;
  office_use_only: boolean;
  leave_blank: boolean;
  checkbox_options: string[];
  format_hint: string | null;
  confidence: number | null;
  source_evidence: string;
};

/** A group of fields on the form (AGENTS.MD Section 9). */
export type Section = {
  section_id: string;
  section_title: string;
  section_order: number;
  fields: Field[];
};

/** Supporting document status (AGENTS.MD Section 11.8). */
export type SupportingDocumentStatus = 'required' | 'conditional' | 'not_specified';

/** A document the applicant must attach. */
export type SupportingDocument = {
  document_id: string;
  document_name: string;
  status: SupportingDocumentStatus;
  reason: string;
  submission_type: string | null;
  source_page: number | null;
};

/** Full analysis of an uploaded form. */
export type FormAnalysis = {
  form_title: string;
  language: string;
  page_count: number;
  sections: Section[];
  supporting_documents: SupportingDocument[];
  warnings: string[];
};

/** Where the prefilled value for a merged field came from (AGENTS.MD Section 10). */
export type MergeSource = 'vault' | 'manual' | 'office' | 'leave_blank';

/** A field after merging Vault data into it. */
export type MergedField = Field & {
  value: string | null;
  source: MergeSource;
  available: boolean;
};

/** A section whose fields have been merged with Vault data. */
export type MergedSection = Omit<Section, 'fields'> & {
  fields: MergedField[];
};

/** The complete merged guide shown on the Form Filling Guide screen. */
export type MergedFormGuide = {
  form_title: string;
  language: string;
  page_count: number;
  sections: MergedSection[];
  supporting_documents: SupportingDocument[];
  warnings: string[];
};
