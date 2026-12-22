/**
 * Vault domain types.
 * Property names and shape follow AGENTS.MD Section 4.2 (categories A–H)
 * and Section 5 (Vault field / custom field structure).
 */

/** Input type used by the Vault registry and edit screen keyboard mapping. */
export type FieldType = 'text' | 'date' | 'phone' | 'email' | 'number' | 'select';

/** Vault categories, A–H from AGENTS.MD Section 4.2. */
export type VaultCategory =
  | 'personal'
  | 'contact'
  | 'address'
  | 'identity'
  | 'education'
  | 'employment'
  | 'banking'
  | 'additional';

/**
 * Canonical approved Vault keys (AGENTS.MD Section 4.2, categories A–H).
 * Kept in strict sync with `VAULT_REGISTRY` (typed as `Record<VaultKey, ...>`,
 * so a missing or extra entry fails to compile).
 */
export type VaultKey =
  // A. Personal
  | 'full_name'
  | 'first_name'
  | 'middle_name'
  | 'last_name'
  | 'dob'
  | 'gender'
  | 'father_name'
  | 'mother_name'
  | 'parent_spouse_name'
  | 'marital_status'
  | 'nationality'
  | 'religion'
  | 'category'
  | 'place_of_birth'
  | 'blood_group'
  // B. Contact
  | 'mobile'
  | 'alternate_mobile'
  | 'email'
  | 'emergency_contact'
  | 'emergency_contact_name'
  | 'emergency_contact_relation'
  // C. Address
  | 'address_line'
  | 'address_line_2'
  | 'city'
  | 'district'
  | 'state'
  | 'pincode'
  | 'country'
  | 'permanent_address'
  | 'correspondence_address'
  | 'landmark'
  | 'taluka'
  // D. Identity
  | 'aadhaar_number'
  | 'pan_number'
  | 'passport_number'
  | 'voter_id'
  | 'driving_license'
  | 'ration_card_number'
  | 'passport_issue_date'
  | 'passport_expiry_date'
  // E. Education
  | 'education_qualification'
  | 'school_name'
  | 'college_name'
  | 'university_name'
  | 'course_name'
  | 'passing_year'
  | 'percentage'
  | 'cgpa'
  | 'roll_number'
  | 'registration_number'
  | 'admission_year'
  // F. Employment
  | 'occupation'
  | 'organization'
  | 'designation'
  | 'employment_type'
  | 'work_experience'
  | 'monthly_income'
  | 'annual_income'
  | 'source_of_funds'
  // G. Banking
  | 'account_holder_name'
  | 'bank_name'
  | 'bank_account_number'
  | 'account_type'
  | 'ifsc'
  | 'bank_branch_name'
  | 'bank_branch_code'
  | 'customer_id'
  | 'ckyc_number'
  | 'micr_code'
  // H. Additional
  | 'dependents'
  | 'disability_status'
  | 'pep_status'
  | 'tax_residency'
  | 'nominee_name'
  | 'nominee_relation';

/** A single entry of the canonical Vault registry. */
export type VaultFieldDefinition = {
  key: VaultKey;
  label: string;
  category: VaultCategory;
  inputType: FieldType;
  sensitive: boolean;
  recommended: boolean;
};

/** A stored Vault field value (AGENTS.MD Section 5.2). */
export type VaultField = {
  key: VaultKey;
  value: string;
  category: VaultCategory;
  updated_at: string;
};

/** In-memory Vault: approved key -> value. Missing keys mean "not filled". */
export type VaultData = Partial<Record<VaultKey, string>>;

/** A user-added field that is not part of the canonical registry. */
export type CustomField = {
  id: string;
  label: string;
  category: VaultCategory;
  value: string;
  description?: string;
};

/** A single field inside a user-defined custom section. */
export type CustomSectionField = {
  id: string;
  label: string;
  value: string;
};

/** A user-defined Vault section (e.g. "MahaDBT Scholarship") with its own fields. */
export type CustomSection = {
  id: string;
  title: string;
  fields: CustomSectionField[];
};
