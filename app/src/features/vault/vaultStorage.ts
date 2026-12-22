import { gcm } from '@noble/ciphers/aes.js';
import { bytesToHex, bytesToUtf8, clean, hexToBytes, utf8ToBytes } from '@noble/ciphers/utils.js';
import * as Crypto from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';

import type { CustomField, CustomSection, VaultData } from '@/types';

/**
 * Encrypted at-rest persistence for the universal Vault.
 *
 * - Algorithm: AES-256-GCM via `@noble/ciphers` (authenticated encryption).
 * - Randomness: `expo-crypto` `getRandomBytes` (OS CSPRNG).
 * - Key storage: 256-bit key in `expo-secure-store` (iOS Keychain / Android
 *   Keystore-backed encrypted storage, `WHEN_UNLOCKED_THIS_DEVICE_ONLY`).
 * - Ciphertext storage: `Paths.document/vault.enc.json` (hex-encoded IV + tag-verified ciphertext).
 *
 * Never logs keys, plaintext Vault values, or decrypted payloads.
 */

const MASTER_KEY_NAME = 'safeform.vault.masterKey.v1';
const ENCRYPTED_FILE_NAME = 'vault.enc.json';
const ENVELOPE_VERSION = 1;
const KEY_BYTE_LENGTH = 32; // 256 bits
const IV_BYTE_LENGTH = 12; // 96 bits (GCM standard)
const AAD = utf8ToBytes('safeform-vault-v1');

export type StoredVaultPayload = {
  vault: VaultData;
  customFields: CustomField[];
  customSections: CustomSection[];
};

type EncryptedEnvelope = {
  v: 1;
  alg: 'AES-256-GCM';
  iv: string;
  ct: string;
};

export type LoadVaultResult =
  | { status: 'empty' }
  | { status: 'ok'; payload: StoredVaultPayload }
  | {
      status: 'error';
      reason: 'secure_store_unavailable' | 'key_missing' | 'decryption_failed';
    };

function getVaultFile(): File {
  return new File(Paths.document, ENCRYPTED_FILE_NAME);
}

function isValidHex(value: unknown, expectedByteLength?: number): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length % 2 !== 0) {
    return false;
  }
  if (expectedByteLength !== undefined && value.length !== expectedByteLength * 2) {
    return false;
  }
  return /^[0-9a-f]+$/i.test(value);
}

function isEnvelope(value: unknown): value is EncryptedEnvelope {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    record.v === ENVELOPE_VERSION &&
    record.alg === 'AES-256-GCM' &&
    isValidHex(record.iv, IV_BYTE_LENGTH) &&
    isValidHex(record.ct)
  );
}

function isValidPayload(value: unknown): value is StoredVaultPayload {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  const vaultValid =
    typeof record.vault === 'object' && record.vault !== null && !Array.isArray(record.vault);
  return (
    vaultValid &&
    Array.isArray(record.customFields) &&
    Array.isArray(record.customSections)
  );
}

async function isSecureStoreReady(): Promise<boolean> {
  try {
    return await SecureStore.isAvailableAsync();
  } catch {
    return false;
  }
}

async function readMasterKey(): Promise<string | null> {
  const keyHex = await SecureStore.getItemAsync(MASTER_KEY_NAME);
  return isValidHex(keyHex, KEY_BYTE_LENGTH) ? keyHex : null;
}

async function getOrCreateMasterKey(): Promise<string> {
  const existing = await readMasterKey();
  if (existing) {
    return existing;
  }

  const keyBytes = Crypto.getRandomBytes(KEY_BYTE_LENGTH);
  const keyHex = bytesToHex(keyBytes);
  clean(keyBytes);

  await SecureStore.setItemAsync(MASTER_KEY_NAME, keyHex, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });

  return keyHex;
}

function encryptPayload(payload: StoredVaultPayload, keyHex: string): EncryptedEnvelope {
  const keyBytes = hexToBytes(keyHex);
  const iv = Crypto.getRandomBytes(IV_BYTE_LENGTH);
  const plaintext = utf8ToBytes(JSON.stringify(payload));

  try {
    const cipher = gcm(keyBytes, iv, AAD);
    const ciphertext = cipher.encrypt(plaintext);
    return {
      v: ENVELOPE_VERSION,
      alg: 'AES-256-GCM',
      iv: bytesToHex(iv),
      ct: bytesToHex(ciphertext),
    };
  } finally {
    clean(plaintext, iv, keyBytes);
  }
}

function decryptEnvelope(envelope: EncryptedEnvelope, keyHex: string): StoredVaultPayload {
  const keyBytes = hexToBytes(keyHex);
  const iv = hexToBytes(envelope.iv);
  const ciphertext = hexToBytes(envelope.ct);

  try {
    const cipher = gcm(keyBytes, iv, AAD);
    const plaintext = cipher.decrypt(ciphertext);
    try {
      const parsed: unknown = JSON.parse(bytesToUtf8(plaintext));
      if (!isValidPayload(parsed)) {
        throw new Error('Decrypted Vault payload has an unexpected shape.');
      }
      return parsed;
    } finally {
      clean(plaintext);
    }
  } finally {
    clean(ciphertext, iv, keyBytes);
  }
}

/**
 * Loads and decrypts the stored Vault. Never silently replaces or deletes
 * data if the key is missing or authenticated decryption fails.
 */
export async function loadEncryptedVault(): Promise<LoadVaultResult> {
  const file = getVaultFile();
  let exists = false;
  try {
    exists = file.exists;
  } catch {
    return { status: 'error', reason: 'decryption_failed' };
  }

  if (!exists) {
    return { status: 'empty' };
  }

  if (!(await isSecureStoreReady())) {
    return { status: 'error', reason: 'secure_store_unavailable' };
  }

  let keyHex: string | null;
  try {
    keyHex = await readMasterKey();
  } catch {
    return { status: 'error', reason: 'secure_store_unavailable' };
  }

  if (!keyHex) {
    return { status: 'error', reason: 'key_missing' };
  }

  try {
    const text = await file.text();
    const parsed: unknown = text ? JSON.parse(text) : null;
    if (!isEnvelope(parsed)) {
      return { status: 'error', reason: 'decryption_failed' };
    }
    const payload = decryptEnvelope(parsed, keyHex);
    return { status: 'ok', payload };
  } catch {
    return { status: 'error', reason: 'decryption_failed' };
  }
}

/** Encrypts and writes the Vault payload using AES-256-GCM. */
export async function saveEncryptedVault(payload: StoredVaultPayload): Promise<void> {
  if (!(await isSecureStoreReady())) {
    throw new Error('Secure storage is unavailable on this device.');
  }

  const keyHex = await getOrCreateMasterKey();
  const envelope = encryptPayload(payload, keyHex);

  const file = getVaultFile();
  file.create({ overwrite: true, intermediates: true });
  await file.write(JSON.stringify(envelope));
}

/** Wipes both the encrypted Vault file and the master key from SecureStore. */
export async function wipeEncryptedVault(): Promise<void> {
  try {
    const file = getVaultFile();
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Best-effort file removal.
  }

  if (await isSecureStoreReady()) {
    try {
      await SecureStore.deleteItemAsync(MASTER_KEY_NAME);
    } catch {
      // Best-effort key removal.
    }
  }
}
