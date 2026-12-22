import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import type { CustomField, VaultData, VaultKey } from '@/types';
import { mockVault } from './mockVault';

type VaultContextValue = {
  vault: VaultData;
  customFields: CustomField[];
  getValue: (key: VaultKey) => string | undefined;
  setField: (key: VaultKey, value: string) => void;
  deleteField: (key: VaultKey) => void;
  addCustomField: (field: CustomField) => void;
  updateCustomField: (id: string, patch: Partial<Omit<CustomField, 'id'>>) => void;
  deleteCustomField: (id: string) => void;
  resetVault: () => void;
};

const VaultContext = createContext<VaultContextValue | null>(null);

/**
 * In-memory Vault store. No persistence yet (no AsyncStorage/SQLite).
 * Values live only for the current app session.
 */
export function VaultProvider({ children }: { children: ReactNode }) {
  const [vault, setVault] = useState<VaultData>(() => ({ ...mockVault }));
  const [customFields, setCustomFields] = useState<CustomField[]>([]);

  const getValue = useCallback((key: VaultKey) => vault[key], [vault]);

  const setField = useCallback((key: VaultKey, value: string) => {
    setVault((prev) => ({ ...prev, [key]: value }));
  }, []);

  const deleteField = useCallback((key: VaultKey) => {
    setVault((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const addCustomField = useCallback((field: CustomField) => {
    setCustomFields((prev) => [...prev, field]);
  }, []);

  const updateCustomField = useCallback((id: string, patch: Partial<Omit<CustomField, 'id'>>) => {
    setCustomFields((prev) => prev.map((field) => (field.id === id ? { ...field, ...patch } : field)));
  }, []);

  const deleteCustomField = useCallback((id: string) => {
    setCustomFields((prev) => prev.filter((field) => field.id !== id));
  }, []);

  const resetVault = useCallback(() => {
    setVault({ ...mockVault });
    setCustomFields([]);
  }, []);

  const value = useMemo<VaultContextValue>(
    () => ({
      vault,
      customFields,
      getValue,
      setField,
      deleteField,
      addCustomField,
      updateCustomField,
      deleteCustomField,
      resetVault,
    }),
    [
      vault,
      customFields,
      getValue,
      setField,
      deleteField,
      addCustomField,
      updateCustomField,
      deleteCustomField,
      resetVault,
    ],
  );

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}

/** Access the in-memory Vault. Must be used inside a `VaultProvider`. */
export function useVault(): VaultContextValue {
  const context = useContext(VaultContext);

  if (!context) {
    throw new Error('useVault must be used within a VaultProvider');
  }

  return context;
}
