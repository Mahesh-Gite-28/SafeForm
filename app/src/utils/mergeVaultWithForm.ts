import { isApprovedVaultKey } from '@/constants/vaultRegistry';
import type { Field, FormAnalysis, MergedField, MergedFormGuide, MergedSection, VaultData } from '@/types';

/**
 * Locally merge Vault values into a form analysis (AGENTS.MD Section 10).
 *
 * Custom fields are intentionally NOT merged here: mapping is strictly limited
 * to approved registry keys. The merged result stays on the device.
 */
export function mergeVaultWithForm(analysis: FormAnalysis, vault: VaultData): MergedFormGuide {
  const sections: MergedSection[] = analysis.sections.map((section) => ({
    section_id: section.section_id,
    section_title: section.section_title,
    section_order: section.section_order,
    fields: section.fields.map((field) => mergeField(field, vault)),
  }));

  return {
    form_title: analysis.form_title,
    language: analysis.language,
    page_count: analysis.page_count,
    sections,
    supporting_documents: analysis.supporting_documents,
    warnings: analysis.warnings,
  };
}

function mergeField(field: Field, vault: VaultData): MergedField {
  if (field.office_use_only) {
    return { ...field, value: null, source: 'office', available: false };
  }

  if (field.leave_blank) {
    return { ...field, value: null, source: 'leave_blank', available: false };
  }

  const key = field.vault_key;

  if (key === null || !isApprovedVaultKey(key)) {
    return { ...field, value: null, source: 'manual', available: false };
  }

  const value = vault[key];

  if (value !== undefined && value !== null && value.trim() !== '') {
    return { ...field, value, source: 'vault', available: true };
  }

  return { ...field, value: null, source: 'manual', available: false };
}
