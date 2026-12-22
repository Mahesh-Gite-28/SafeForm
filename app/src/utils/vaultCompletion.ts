import { VAULT_REGISTRY } from '@/constants/vaultRegistry';
import type { VaultData } from '@/types';

/**
 * Vault completion percentage (0–100), calculated using only keys marked
 * `recommended: true` in the registry (AGENTS.MD Section 4.4).
 */
export function vaultCompletion(vault: VaultData): number {
  const recommendedFields = VAULT_REGISTRY.filter((field) => field.recommended);

  if (recommendedFields.length === 0) {
    return 0;
  }

  const filledCount = recommendedFields.filter((field) => {
    const value = vault[field.key];
    return value !== undefined && value !== null && value.trim() !== '';
  }).length;

  return Math.round((filledCount / recommendedFields.length) * 100);
}
