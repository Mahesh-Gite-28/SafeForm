import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import type { CustomField, CustomSection, VaultData, VaultKey } from '@/types';
import {
  loadEncryptedVault,
  saveEncryptedVault,
  wipeEncryptedVault,
  type StoredVaultPayload,
} from './vaultStorage';

type VaultContextValue = {
  vault: VaultData;
  customFields: CustomField[];
  /** User-defined external sections (e.g. "MahaDBT Scholarship") and their fields. */
  customSections: CustomSection[];
  /** True once initial load from encrypted storage has completed. */
  isHydrated: boolean;
  /** Non-null when an existing encrypted Vault file could not be unlocked/decrypted. */
  storageError: string | null;
  getValue: (key: VaultKey) => string | undefined;
  setField: (key: VaultKey, value: string) => void;
  deleteField: (key: VaultKey) => void;
  addCustomField: (field: CustomField) => void;
  updateCustomField: (id: string, patch: Partial<Omit<CustomField, 'id'>>) => void;
  deleteCustomField: (id: string) => void;
  setCustomSections: (sections: CustomSection[]) => void;
  resetVault: () => Promise<void>;
};

const VaultContext = createContext<VaultContextValue | null>(null);

function describeStorageError(
  reason: 'secure_store_unavailable' | 'key_missing' | 'decryption_failed',
): string {
  switch (reason) {
    case 'secure_store_unavailable':
      return 'Secure storage is unavailable, so your saved Vault could not be unlocked. Your encrypted data has not been overwritten.';
    case 'key_missing':
      return 'The encryption key for your saved Vault is missing. Your existing encrypted file was kept untouched; use Clear Local Data in Settings only if you want to start fresh.';
    case 'decryption_failed':
      return 'Your saved Vault could not be decrypted. Your existing encrypted file was kept untouched so nothing is silently lost.';
  }
}

/**
 * Encrypted on-device Vault store.
 * Starts empty on a new install (no mock data). All values, custom fields, and
 * custom sections are encrypted with AES-256-GCM before writing to disk, with
 * the master key stored in `expo-secure-store`.
 *
 * If decryption fails on startup, writes are blocked so existing ciphertext is
 * never silently overwritten; only explicit `resetVault()` clears storage.
 */
export function VaultProvider({ children }: { children: ReactNode }) {
  const [vault, setVault] = useState<VaultData>({});
  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [customSections, setCustomSectionsState] = useState<CustomSection[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);

  const stateRef = useRef<StoredVaultPayload>({
    vault: {},
    customFields: [],
    customSections: [],
  });
  // When true, persistence is disabled until the user explicitly resets storage.
  const lockedOnErrorRef = useRef(false);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());

  const persist = useCallback((next: StoredVaultPayload) => {
    stateRef.current = next;
    if (lockedOnErrorRef.current) {
      return;
    }

    writeQueueRef.current = writeQueueRef.current
      .then(() => saveEncryptedVault(next))
      .catch(() => {
        // Do not log plaintext or error payloads containing Vault data.
      });
  }, []);

  useEffect(() => {
    let active = true;

    loadEncryptedVault()
      .then((result) => {
        if (!active) {
          return;
        }

        if (result.status === 'ok') {
          stateRef.current = result.payload;
          setVault(result.payload.vault);
          setCustomFields(result.payload.customFields);
          setCustomSectionsState(result.payload.customSections);
        } else if (result.status === 'error') {
          lockedOnErrorRef.current = true;
          setStorageError(describeStorageError(result.reason));
        }
      })
      .finally(() => {
        if (active) {
          setIsHydrated(true);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const getValue = useCallback((key: VaultKey) => vault[key], [vault]);

  const setField = useCallback(
    (key: VaultKey, value: string) => {
      const nextVault: VaultData = { ...stateRef.current.vault, [key]: value };
      setVault(nextVault);
      persist({ ...stateRef.current, vault: nextVault });
    },
    [persist],
  );

  const deleteField = useCallback(
    (key: VaultKey) => {
      const nextVault: VaultData = { ...stateRef.current.vault };
      delete nextVault[key];
      setVault(nextVault);
      persist({ ...stateRef.current, vault: nextVault });
    },
    [persist],
  );

  const addCustomField = useCallback(
    (field: CustomField) => {
      const nextCustomFields = [...stateRef.current.customFields, field];
      setCustomFields(nextCustomFields);
      persist({ ...stateRef.current, customFields: nextCustomFields });
    },
    [persist],
  );

  const updateCustomField = useCallback(
    (id: string, patch: Partial<Omit<CustomField, 'id'>>) => {
      const nextCustomFields = stateRef.current.customFields.map((field) =>
        field.id === id ? { ...field, ...patch } : field,
      );
      setCustomFields(nextCustomFields);
      persist({ ...stateRef.current, customFields: nextCustomFields });
    },
    [persist],
  );

  const deleteCustomField = useCallback(
    (id: string) => {
      const nextCustomFields = stateRef.current.customFields.filter((field) => field.id !== id);
      setCustomFields(nextCustomFields);
      persist({ ...stateRef.current, customFields: nextCustomFields });
    },
    [persist],
  );

  const setCustomSections = useCallback(
    (sections: CustomSection[]) => {
      setCustomSectionsState(sections);
      persist({ ...stateRef.current, customSections: sections });
    },
    [persist],
  );

  const resetVault = useCallback(async () => {
    lockedOnErrorRef.current = false;
    setStorageError(null);
    const empty: StoredVaultPayload = { vault: {}, customFields: [], customSections: [] };
    stateRef.current = empty;
    setVault(empty.vault);
    setCustomFields(empty.customFields);
    setCustomSectionsState(empty.customSections);

    // Wait for any queued write to finish before wiping the file and key.
    await writeQueueRef.current.catch(() => {});
    await wipeEncryptedVault();
  }, []);

  const value = useMemo<VaultContextValue>(
    () => ({
      vault,
      customFields,
      customSections,
      isHydrated,
      storageError,
      getValue,
      setField,
      deleteField,
      addCustomField,
      updateCustomField,
      deleteCustomField,
      setCustomSections,
      resetVault,
    }),
    [
      vault,
      customFields,
      customSections,
      isHydrated,
      storageError,
      getValue,
      setField,
      deleteField,
      addCustomField,
      updateCustomField,
      deleteCustomField,
      setCustomSections,
      resetVault,
    ],
  );

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}

/** Access the encrypted Vault. Must be used inside a `VaultProvider`. */
export function useVault(): VaultContextValue {
  const context = useContext(VaultContext);

  if (!context) {
    throw new Error('useVault must be used within a VaultProvider');
  }

  return context;
}
