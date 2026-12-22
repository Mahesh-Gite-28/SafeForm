/**
 * Fictional test Vault (AGENTS.MD Section 20).
 *
 * Several recommended keys are intentionally left empty (occupation, ifsc,
 * education_qualification, country, etc.) so both "filled" and "missing"
 * states can be tested. Values are fictional test data only.
 */

import type { VaultData } from '@/types';

export const mockVault: VaultData = {
  full_name: 'Aarav Kumar',
  dob: '14/10/2002',
  gender: 'Male',
  mobile: '+91 9000012345',
  email: 'aarav.demo@example.com',
  address_line: '12 Sample Street',
  city: 'Shivaji Nagar',
  state: 'Maharashtra',
  pincode: '411005',
  aadhaar_number: '2345 6789 0123',
  pan_number: 'ABCPK4821Q',
  bank_account_number: '123456789012',
};
