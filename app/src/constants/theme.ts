/**
 * SafeForm light theme.
 * Single source of truth for colors, spacing, radius and text sizes.
 */

export const Colors = {
  primary: '#2563EB',
  primaryPressed: '#1D4ED8',
  primarySoft: '#E8EFFD',
  background: '#F7F9FC',
  card: '#FFFFFF',
  border: '#E4E8EF',
  textPrimary: '#111827',
  textSecondary: '#5B6472',
  textMuted: '#9AA3AF',
  success: '#16A34A',
  successSoft: '#E7F6EC',
  warning: '#EA8A0A',
  warningSoft: '#FCEFDD',
  info: '#2563EB',
  infoSoft: '#E8EFFD',
  danger: '#DC2626',
  dangerSoft: '#FBE9E9',
  white: '#FFFFFF',
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const FontSize = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 22,
  xxl: 28,
} as const;
