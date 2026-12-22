'use strict';

/**
 * Server-side copy of the canonical Vault key registry from
 * `app/src/constants/vaultRegistry.ts`.
 *
 * Kept strictly in sync by `test/vaultKeys.test.js`. Only keys present in both
 * this list and the client's `allowed_vault_keys` request field are accepted.
 */
const VAULT_KEYS = Object.freeze([
  // A. Personal
  'full_name',
  'first_name',
  'middle_name',
  'last_name',
  'dob',
  'gender',
  'father_name',
  'mother_name',
  'parent_spouse_name',
  'marital_status',
  'nationality',
  'religion',
  'category',
  'place_of_birth',
  'blood_group',

  // B. Contact
  'mobile',
  'alternate_mobile',
  'email',
  'emergency_contact',
  'emergency_contact_name',
  'emergency_contact_relation',

  // C. Address
  'address_line',
  'address_line_2',
  'city',
  'district',
  'state',
  'pincode',
  'country',
  'permanent_address',
  'correspondence_address',
  'landmark',
  'taluka',

  // D. Identity
  'aadhaar_number',
  'pan_number',
  'passport_number',
  'voter_id',
  'driving_license',
  'ration_card_number',
  'passport_issue_date',
  'passport_expiry_date',

  // E. Education
  'education_qualification',
  'school_name',
  'college_name',
  'university_name',
  'course_name',
  'passing_year',
  'percentage',
  'cgpa',
  'roll_number',
  'registration_number',
  'admission_year',

  // F. Employment
  'occupation',
  'organization',
  'designation',
  'employment_type',
  'work_experience',
  'monthly_income',
  'annual_income',
  'source_of_funds',

  // G. Banking
  'account_holder_name',
  'bank_name',
  'bank_account_number',
  'account_type',
  'ifsc',
  'bank_branch_name',
  'bank_branch_code',
  'customer_id',
  'ckyc_number',
  'micr_code',

  // H. Additional
  'dependents',
  'disability_status',
  'pep_status',
  'tax_residency',
  'nominee_name',
  'nominee_relation',
]);

const VAULT_KEY_SET = new Set(VAULT_KEYS);

/**
 * Returns a deduplicated list containing only keys present in both the
 * provided array and the server's canonical Vault key registry.
 */
function filterAllowedVaultKeys(keys) {
  const seen = new Set();
  const allowed = [];

  for (const key of keys) {
    if (VAULT_KEY_SET.has(key) && !seen.has(key)) {
      seen.add(key);
      allowed.push(key);
    }
  }

  return allowed;
}

module.exports = {
  VAULT_KEYS,
  VAULT_KEY_SET,
  filterAllowedVaultKeys,
};
