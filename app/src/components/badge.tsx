import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Colors, FontSize, Radius, Spacing } from '@/constants/theme';

type BadgeVariant = 'success' | 'warning' | 'info' | 'neutral';

const VARIANTS: Record<BadgeVariant, { backgroundColor: string; color: string }> = {
  success: { backgroundColor: Colors.successSoft, color: Colors.success },
  warning: { backgroundColor: Colors.warningSoft, color: Colors.warning },
  info: { backgroundColor: Colors.infoSoft, color: Colors.info },
  neutral: { backgroundColor: Colors.border, color: Colors.textSecondary },
};

type BadgeProps = {
  label: string;
  variant?: BadgeVariant;
  style?: StyleProp<ViewStyle>;
};

export function Badge({ label, variant = 'neutral', style }: BadgeProps) {
  const { backgroundColor, color } = VARIANTS[variant];

  return (
    <View style={[styles.badge, { backgroundColor }, style]}>
      <Text style={[styles.text, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderRadius: Radius.pill,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
  },
  text: {
    fontSize: FontSize.xs,
    fontWeight: '600',
  },
});
