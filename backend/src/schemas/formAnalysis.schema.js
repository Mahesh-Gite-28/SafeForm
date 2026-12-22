'use strict';

const { z } = require('zod');

const { VAULT_KEYS } = require('../config/vaultKeys');

const SUPPORTED_LANGUAGES = Object.freeze(['en', 'hi', 'mr']);

const FIELD_TYPES = Object.freeze([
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
]);

const SUPPORTING_DOCUMENT_STATUSES = Object.freeze([
  'required',
  'conditional',
  'not_specified',
]);

const FieldTypeSchema = z.enum(FIELD_TYPES);
const SupportingDocumentStatusSchema = z.enum(SUPPORTING_DOCUMENT_STATUSES);
const LanguageSchema = z.enum(SUPPORTED_LANGUAGES);
const VaultKeySchema = z.enum(VAULT_KEYS);

/**
 * Final server response schemas matching `app/src/types/form.ts` property-for-property.
 * `.strict()` rejects any renamed or unexpected property.
 */
const FieldSchema = z
  .object({
    field_id: z.string().min(1),
    label: z.string().min(1),
    field_order: z.number().int().min(1),
    page_number: z.number().int().min(1),
    field_type: FieldTypeSchema,
    vault_key: VaultKeySchema.nullable(),
    explanation: z.string(),
    required: z.boolean().nullable(),
    office_use_only: z.boolean(),
    leave_blank: z.boolean(),
    checkbox_options: z.array(z.string()),
    format_hint: z.string().nullable(),
    confidence: z.number().min(0).max(1).nullable(),
    source_evidence: z.string(),
  })
  .strict();

const SectionSchema = z
  .object({
    section_id: z.string().min(1),
    section_title: z.string().min(1),
    section_order: z.number().int().min(1),
    fields: z.array(FieldSchema),
  })
  .strict();

const SupportingDocumentSchema = z
  .object({
    document_id: z.string().min(1),
    document_name: z.string().min(1),
    status: SupportingDocumentStatusSchema,
    reason: z.string(),
    submission_type: z.string().nullable(),
    source_page: z.number().int().min(1).nullable(),
  })
  .strict();

const FormAnalysisSchema = z
  .object({
    form_title: z.string().min(1),
    language: LanguageSchema,
    page_count: z.number().int().min(1),
    sections: z.array(SectionSchema),
    supporting_documents: z.array(SupportingDocumentSchema),
    warnings: z.array(z.string()),
  })
  .strict()
  .superRefine((data, ctx) => {
    const sectionIds = new Set();
    const fieldIds = new Set();
    const documentIds = new Set();

    data.sections.forEach((section, sIdx) => {
      if (sectionIds.has(section.section_id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['sections', sIdx, 'section_id'],
          message: `Duplicate section_id: ${section.section_id}`,
        });
      }
      sectionIds.add(section.section_id);

      section.fields.forEach((field, fIdx) => {
        if (fieldIds.has(field.field_id)) {
          ctx.addIssue({
            code: 'custom',
            path: ['sections', sIdx, 'fields', fIdx, 'field_id'],
            message: `Duplicate field_id: ${field.field_id}`,
          });
        }
        fieldIds.add(field.field_id);

        if (field.page_number > data.page_count) {
          ctx.addIssue({
            code: 'custom',
            path: ['sections', sIdx, 'fields', fIdx, 'page_number'],
            message: `page_number (${field.page_number}) exceeds page_count (${data.page_count})`,
          });
        }
      });
    });

    data.supporting_documents.forEach((doc, dIdx) => {
      if (documentIds.has(doc.document_id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['supporting_documents', dIdx, 'document_id'],
          message: `Duplicate document_id: ${doc.document_id}`,
        });
      }
      documentIds.add(doc.document_id);

      if (doc.source_page !== null && doc.source_page > data.page_count) {
        ctx.addIssue({
          code: 'custom',
          path: ['supporting_documents', dIdx, 'source_page'],
          message: `source_page (${doc.source_page}) exceeds page_count (${data.page_count})`,
        });
      }
    });
  });

/**
 * Gemini-facing schemas omit server-controlled properties so Gemini never sets
 * `language`, `page_count`, `section_id`, `section_order`, `field_id`,
 * `field_order`, or `document_id`.
 *
 * `vault_key` accepts any string or null here so Step 4 can safely clear
 * unknown keys during normalization instead of discarding the entire response.
 */
const GeminiFieldSchema = z
  .object({
    label: z.string().min(1).describe('Original field label exactly as printed on the form.'),
    page_number: z.number().int().min(1).describe('1-based page number where this field appears.'),
    field_type: FieldTypeSchema.describe('Input type of the field on the physical form.'),
    vault_key: z
      .string()
      .nullable()
      .describe('Exact approved Vault key for the applicant only, or null if uncertain/not applicable.'),
    explanation: z.string().describe('Clear instruction in the requested explanation language.'),
    required: z
      .boolean()
      .nullable()
      .describe('true/false only if explicitly supported by the form; otherwise null.'),
    office_use_only: z.boolean().describe('true if marked for office/official use only.'),
    leave_blank: z.boolean().describe('true if the applicant must leave this field blank.'),
    checkbox_options: z
      .array(z.string())
      .describe('Printed checkbox or radio options in original order; empty array if none.'),
    format_hint: z
      .string()
      .nullable()
      .describe('Printed format instruction (e.g. DD/MM/YYYY), or null.'),
    confidence: z
      .number()
      .min(0)
      .max(1)
      .nullable()
      .describe('Mapping confidence between 0 and 1, or null.'),
    source_evidence: z
      .string()
      .describe('Brief note describing where the label/requirement appears on the page.'),
  })
  .strict();

const GeminiSectionSchema = z
  .object({
    section_title: z
      .string()
      .min(1)
      .describe('Original section title, or "Untitled section" if there is no heading.'),
    fields: z.array(GeminiFieldSchema).describe('Fields inside this section in original order.'),
  })
  .strict();

const GeminiSupportingDocumentSchema = z
  .object({
    document_name: z.string().min(1).describe('Name of the document as referenced by the form.'),
    status: SupportingDocumentStatusSchema.describe(
      'Whether attachment is required, conditional, or not_specified.',
    ),
    reason: z.string().describe('Reason or condition supported by the form.'),
    submission_type: z
      .string()
      .nullable()
      .describe('e.g. original, photocopy, self-attested photocopy, or null if not stated.'),
    source_page: z
      .number()
      .int()
      .min(1)
      .nullable()
      .describe('1-based page number mentioning this document, or null.'),
  })
  .strict();

const GeminiFormAnalysisSchema = z
  .object({
    form_title: z.string().min(1).describe('Original title of the physical form.'),
    sections: z.array(GeminiSectionSchema).describe('Form sections in original order.'),
    supporting_documents: z
      .array(GeminiSupportingDocumentSchema)
      .describe('Supporting documents explicitly referenced by the form.'),
    warnings: z
      .array(z.string())
      .describe('Warnings about unreadable pages, missing back pages, or ambiguities.'),
  })
  .strict();

module.exports = {
  SUPPORTED_LANGUAGES,
  FIELD_TYPES,
  SUPPORTING_DOCUMENT_STATUSES,
  LanguageSchema,
  FieldTypeSchema,
  SupportingDocumentStatusSchema,
  VaultKeySchema,
  FieldSchema,
  SectionSchema,
  SupportingDocumentSchema,
  FormAnalysisSchema,
  GeminiFieldSchema,
  GeminiSectionSchema,
  GeminiSupportingDocumentSchema,
  GeminiFormAnalysisSchema,
};
