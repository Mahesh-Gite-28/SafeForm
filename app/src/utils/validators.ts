/**
 * Lightweight Vault field validators (AGENTS.MD Section 13.4).
 *
 * Each helper returns `true` when a value is acceptable. Empty values are
 * always allowed so a user can clear a field, so callers must check for an
 * empty string before treating a `false` result as an error.
 */

import type { VaultFieldDefinition, VaultKey } from '@/types';

const MOBILE_DIGITS = 10;
const AADHAAR_DIGITS = 12;
const PINCODE_DIGITS = 6;
const ACCOUNT_MIN_DIGITS = 9;
const ACCOUNT_MAX_DIGITS = 18;

const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_PATTERN = /^(\d{2})\/(\d{2})\/(\d{4})$/;

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

/** A 10-digit Indian mobile number, tolerating a +91 or 0 prefix. */
export function isValidMobile(value: string): boolean {
  let digits = digitsOnly(value);

  if (digits.length === MOBILE_DIGITS + 2 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === MOBILE_DIGITS + 1 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  return digits.length === MOBILE_DIGITS;
}

export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim());
}

/** A real calendar date in DD/MM/YYYY form. */
export function isValidDate(value: string): boolean {
  const match = DATE_PATTERN.exec(value.trim());
  if (!match) {
    return false;
  }

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);

  if (month < 1 || month > 12 || year < 1900 || year > 2100) {
    return false;
  }

  const daysInMonth = new Date(year, month, 0).getDate();
  return day >= 1 && day <= daysInMonth;
}

/** A 12-digit Aadhaar number (spaces allowed). */
export function isValidAadhaar(value: string): boolean {
  return digitsOnly(value).length === AADHAAR_DIGITS;
}

/** A 10-character PAN (5 letters, 4 digits, 1 letter). */
export function isValidPan(value: string): boolean {
  return PAN_PATTERN.test(value.trim().toUpperCase());
}

/** A 6-digit PIN code. */
export function isValidPincode(value: string): boolean {
  return digitsOnly(value).length === PINCODE_DIGITS;
}

/** An 11-character IFSC code (4 letters, 0, 6 alphanumerics). */
export function isValidIfsc(value: string): boolean {
  return IFSC_PATTERN.test(value.trim().toUpperCase());
}

/** A 9–18 digit bank account number. */
export function isValidAccountNumber(value: string): boolean {
  const digits = digitsOnly(value);
  return digits.length >= ACCOUNT_MIN_DIGITS && digits.length <= ACCOUNT_MAX_DIGITS;
}

type ValidationRule = {
  test: (value: string) => boolean;
  message: string;
};

/** Field-specific rules. Keys without a rule accept any value. */
const FIELD_RULES: Partial<Record<VaultKey, ValidationRule>> = {
  mobile: { test: isValidMobile, message: 'Enter a 10-digit mobile number.' },
  alternate_mobile: { test: isValidMobile, message: 'Enter a 10-digit mobile number.' },
  emergency_contact: { test: isValidMobile, message: 'Enter a 10-digit mobile number.' },
  email: { test: isValidEmail, message: 'Enter a valid email address.' },
  dob: { test: isValidDate, message: 'Use DD/MM/YYYY, e.g. 14/10/2002.' },
  passport_issue_date: { test: isValidDate, message: 'Use DD/MM/YYYY, e.g. 14/10/2002.' },
  passport_expiry_date: { test: isValidDate, message: 'Use DD/MM/YYYY, e.g. 14/10/2002.' },
  aadhaar_number: { test: isValidAadhaar, message: 'Enter a 12-digit Aadhaar number.' },
  pan_number: { test: isValidPan, message: 'Enter a valid 10-character PAN, e.g. ABCPK4821Q.' },
  pincode: { test: isValidPincode, message: 'Enter a 6-digit PIN code.' },
  ifsc: { test: isValidIfsc, message: 'Enter a valid 11-character IFSC code.' },
  bank_account_number: {
    test: isValidAccountNumber,
    message: 'Enter a valid account number (9–18 digits).',
  },
};

/**
 * Returns an inline error message for a field value, or `null` when the value
 * is empty (allowed) or passes its rule.
 */
export function validateFieldValue(field: VaultFieldDefinition, value: string): string | null {
  if (value.trim() === '') {
    return null;
  }

  const rule = FIELD_RULES[field.key];
  if (!rule) {
    return null;
  }

  return rule.test(value) ? null : rule.message;
}
