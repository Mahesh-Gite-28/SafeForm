/**
 * Mask a sensitive value for display, keeping only the last 4 characters
 * visible. Raw values inside the Vault are never modified.
 */
export function maskValue(value: string): string {
  const trimmed = value.trim();
  return trimmed.length <= 4 ? '••••' : `•••• ${trimmed.slice(-4)}`;
}
