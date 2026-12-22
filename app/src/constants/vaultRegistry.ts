/**
 * Canonical Vault Key Registry (AGENTS.MD Section 4.2, categories A–H).
 *
 * Typed as `Record<VaultKey, ...>`, so every approved key must appear exactly
 * once: a missing or unknown key fails compilation and keeps `VaultKey`
 * strictly in sync with this registry.
 */

import type { VaultFieldDefinition, VaultKey } from '@/types';

type VaultFieldMeta = Omit<VaultFieldDefinition, 'key'>;

const REGISTRY: Record<VaultKey, VaultFieldMeta> = {
  // A. Personal
  full_name: { label: 'Full Name', category: 'personal', inputType: 'text', sensitive: false, recommended: true },
  first_name: { label: 'First Name', category: 'personal', inputType: 'text', sensitive: false, recommended: false },
  middle_name: { label: 'Middle Name', category: 'personal', inputType: 'text', sensitive: false, recommended: false },
  last_name: { label: 'Last Name', category: 'personal', inputType: 'text', sensitive: false, recommended: false },
  dob: { label: 'Date of Birth', category: 'personal', inputType: 'date', sensitive: false, recommended: true },
  gender: { label: 'Gender', category: 'personal', inputType: 'select', sensitive: false, recommended: true },
  father_name: { label: "Father's Name", category: 'personal', inputType: 'text', sensitive: false, recommended: false },
  mother_name: { label: "Mother's Name", category: 'personal', inputType: 'text', sensitive: false, recommended: false },
  parent_spouse_name: { label: 'Parent / Spouse Name', category: 'personal', inputType: 'text', sensitive: false, recommended: false },
  marital_status: { label: 'Marital Status', category: 'personal', inputType: 'select', sensitive: false, recommended: false },
  nationality: { label: 'Nationality', category: 'personal', inputType: 'text', sensitive: false, recommended: false },
  religion: { label: 'Religion', category: 'personal', inputType: 'text', sensitive: false, recommended: false },
  category: { label: 'Category', category: 'personal', inputType: 'select', sensitive: false, recommended: false },
  place_of_birth: { label: 'Place of Birth', category: 'personal', inputType: 'text', sensitive: false, recommended: false },
  blood_group: { label: 'Blood Group', category: 'personal', inputType: 'select', sensitive: false, recommended: false },

  // B. Contact
  mobile: { label: 'Mobile Number', category: 'contact', inputType: 'phone', sensitive: false, recommended: true },
  alternate_mobile: { label: 'Alternate Mobile Number', category: 'contact', inputType: 'phone', sensitive: false, recommended: false },
  email: { label: 'Email Address', category: 'contact', inputType: 'email', sensitive: false, recommended: true },
  emergency_contact: { label: 'Emergency Contact Number', category: 'contact', inputType: 'phone', sensitive: false, recommended: false },
  emergency_contact_name: { label: 'Emergency Contact Name', category: 'contact', inputType: 'text', sensitive: false, recommended: false },
  emergency_contact_relation: { label: 'Emergency Contact Relation', category: 'contact', inputType: 'text', sensitive: false, recommended: false },

  // C. Address
  address_line: { label: 'Address Line 1', category: 'address', inputType: 'text', sensitive: false, recommended: true },
  address_line_2: { label: 'Address Line 2', category: 'address', inputType: 'text', sensitive: false, recommended: false },
  city: { label: 'City', category: 'address', inputType: 'text', sensitive: false, recommended: true },
  district: { label: 'District', category: 'address', inputType: 'text', sensitive: false, recommended: false },
  state: { label: 'State', category: 'address', inputType: 'text', sensitive: false, recommended: true },
  pincode: { label: 'PIN Code', category: 'address', inputType: 'number', sensitive: false, recommended: true },
  country: { label: 'Country', category: 'address', inputType: 'text', sensitive: false, recommended: true },
  permanent_address: { label: 'Permanent Address', category: 'address', inputType: 'text', sensitive: false, recommended: false },
  correspondence_address: { label: 'Correspondence Address', category: 'address', inputType: 'text', sensitive: false, recommended: false },
  landmark: { label: 'Landmark', category: 'address', inputType: 'text', sensitive: false, recommended: false },
  taluka: { label: 'Taluka', category: 'address', inputType: 'text', sensitive: false, recommended: false },

  // D. Identity
  aadhaar_number: { label: 'Aadhaar Number', category: 'identity', inputType: 'number', sensitive: true, recommended: true },
  pan_number: { label: 'PAN Number', category: 'identity', inputType: 'text', sensitive: true, recommended: true },
  passport_number: { label: 'Passport Number', category: 'identity', inputType: 'text', sensitive: true, recommended: false },
  voter_id: { label: 'Voter ID', category: 'identity', inputType: 'text', sensitive: true, recommended: false },
  driving_license: { label: 'Driving Licence Number', category: 'identity', inputType: 'text', sensitive: true, recommended: false },
  ration_card_number: { label: 'Ration Card Number', category: 'identity', inputType: 'text', sensitive: true, recommended: false },
  passport_issue_date: { label: 'Passport Issue Date', category: 'identity', inputType: 'date', sensitive: false, recommended: false },
  passport_expiry_date: { label: 'Passport Expiry Date', category: 'identity', inputType: 'date', sensitive: false, recommended: false },

  // E. Education
  education_qualification: { label: 'Highest Qualification', category: 'education', inputType: 'text', sensitive: false, recommended: true },
  school_name: { label: 'School Name', category: 'education', inputType: 'text', sensitive: false, recommended: false },
  college_name: { label: 'College Name', category: 'education', inputType: 'text', sensitive: false, recommended: false },
  university_name: { label: 'University Name', category: 'education', inputType: 'text', sensitive: false, recommended: false },
  course_name: { label: 'Course Name', category: 'education', inputType: 'text', sensitive: false, recommended: false },
  passing_year: { label: 'Passing Year', category: 'education', inputType: 'number', sensitive: false, recommended: false },
  percentage: { label: 'Percentage', category: 'education', inputType: 'number', sensitive: false, recommended: false },
  cgpa: { label: 'CGPA', category: 'education', inputType: 'number', sensitive: false, recommended: false },
  roll_number: { label: 'Roll Number', category: 'education', inputType: 'text', sensitive: false, recommended: false },
  registration_number: { label: 'Registration Number', category: 'education', inputType: 'text', sensitive: false, recommended: false },
  admission_year: { label: 'Admission Year', category: 'education', inputType: 'number', sensitive: false, recommended: false },

  // F. Employment
  occupation: { label: 'Occupation', category: 'employment', inputType: 'text', sensitive: false, recommended: true },
  organization: { label: 'Organization', category: 'employment', inputType: 'text', sensitive: false, recommended: false },
  designation: { label: 'Designation', category: 'employment', inputType: 'text', sensitive: false, recommended: false },
  employment_type: { label: 'Employment Type', category: 'employment', inputType: 'select', sensitive: false, recommended: false },
  work_experience: { label: 'Work Experience', category: 'employment', inputType: 'text', sensitive: false, recommended: false },
  monthly_income: { label: 'Monthly Income', category: 'employment', inputType: 'number', sensitive: true, recommended: false },
  annual_income: { label: 'Annual Income', category: 'employment', inputType: 'number', sensitive: true, recommended: false },
  source_of_funds: { label: 'Source of Funds', category: 'employment', inputType: 'text', sensitive: false, recommended: false },

  // G. Banking
  account_holder_name: { label: 'Account Holder Name', category: 'banking', inputType: 'text', sensitive: false, recommended: false },
  bank_name: { label: 'Bank Name', category: 'banking', inputType: 'text', sensitive: false, recommended: false },
  bank_account_number: { label: 'Bank Account Number', category: 'banking', inputType: 'number', sensitive: true, recommended: true },
  account_type: { label: 'Account Type', category: 'banking', inputType: 'select', sensitive: false, recommended: false },
  ifsc: { label: 'IFSC Code', category: 'banking', inputType: 'text', sensitive: false, recommended: true },
  bank_branch_name: { label: 'Bank Branch Name', category: 'banking', inputType: 'text', sensitive: false, recommended: false },
  bank_branch_code: { label: 'Bank Branch Code', category: 'banking', inputType: 'text', sensitive: false, recommended: false },
  customer_id: { label: 'Customer ID', category: 'banking', inputType: 'text', sensitive: false, recommended: false },
  ckyc_number: { label: 'CKYC Number', category: 'banking', inputType: 'text', sensitive: true, recommended: false },
  micr_code: { label: 'MICR Code', category: 'banking', inputType: 'text', sensitive: false, recommended: false },

  // H. Additional
  dependents: { label: 'Number of Dependents', category: 'additional', inputType: 'number', sensitive: false, recommended: false },
  disability_status: { label: 'Disability Status', category: 'additional', inputType: 'select', sensitive: false, recommended: false },
  pep_status: { label: 'PEP Status', category: 'additional', inputType: 'select', sensitive: false, recommended: false },
  tax_residency: { label: 'Tax Residency', category: 'additional', inputType: 'select', sensitive: false, recommended: false },
  nominee_name: { label: 'Nominee Name', category: 'additional', inputType: 'text', sensitive: false, recommended: false },
  nominee_relation: { label: 'Nominee Relation', category: 'additional', inputType: 'text', sensitive: false, recommended: false },
};

/** Ordered list of every approved Vault field definition. */
export const VAULT_REGISTRY: readonly VaultFieldDefinition[] = (
  Object.keys(REGISTRY) as VaultKey[]
).map((key) => ({ key, ...REGISTRY[key] }));

const APPROVED_VAULT_KEYS = new Set<string>(VAULT_REGISTRY.map((field) => field.key));

/** Type guard: narrows an arbitrary string to an approved `VaultKey`. */
export function isApprovedVaultKey(key: string): key is VaultKey {
  return APPROVED_VAULT_KEYS.has(key);
}
