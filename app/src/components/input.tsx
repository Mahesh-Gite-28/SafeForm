import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { Colors, FontSize, Radius, Spacing } from '@/constants/theme';

type InputProps = TextInputProps & {
  label?: string;
  error?: string;
  requirement?: 'required' | 'optional';
};

export function Input({ label, error, requirement, style, ...rest }: InputProps) {
  return (
    <View style={styles.container}>
      {label ? (
        <View style={styles.labelRow}>
          <Text style={styles.label}>{label}</Text>
          {requirement ? (
            <Text
              style={[styles.requirement, requirement === 'required' ? styles.required : styles.optional]}>
              {requirement === 'required' ? 'Required' : 'Optional'}
            </Text>
          ) : null}
        </View>
      ) : null}

      <TextInput
        style={[styles.input, !!error && styles.inputError, style]}
        placeholderTextColor={Colors.textMuted}
        {...rest}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.xs,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  requirement: {
    fontSize: FontSize.xs,
    fontWeight: '600',
  },
  required: {
    color: Colors.danger,
  },
  optional: {
    color: Colors.textMuted,
  },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.card,
    fontSize: FontSize.md,
    color: Colors.textPrimary,
  },
  inputError: {
    borderColor: Colors.danger,
  },
  error: {
    fontSize: FontSize.xs,
    color: Colors.danger,
  },
});
