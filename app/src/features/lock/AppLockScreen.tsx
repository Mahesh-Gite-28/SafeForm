import { Ionicons } from '@expo/vector-icons';
import { useCallback, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Colors, FontSize, Radius, Spacing } from '@/constants/theme';
import { useAppLock } from '@/features/lock/AppLockContext';

const PIN_LENGTH = 4;

/** Digit rows for the numeric keypad. */
const KEYPAD_ROWS: string[][] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
];

type KeypadKeyProps = {
  label?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  accessibilityLabel: string;
};

function KeypadKey({ label, icon, onPress, accessibilityLabel }: KeypadKeyProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.key, pressed && styles.keyPressed]}>
      {icon ? (
        <Ionicons name={icon} size={24} color={Colors.textPrimary} />
      ) : (
        <Text style={styles.keyLabel}>{label}</Text>
      )}
    </Pressable>
  );
}

type PinDotsProps = {
  length: number;
  error: boolean;
};

function PinDots({ length, error }: PinDotsProps) {
  return (
    <View style={styles.dots}>
      {Array.from({ length: PIN_LENGTH }, (_, index) => (
        <View
          key={index}
          style={[
            styles.dot,
            index < length && styles.dotFilled,
            error && index < length && styles.dotError,
          ]}
        />
      ))}
    </View>
  );
}

function AppLockScreen() {
  const {
    isSettingPin,
    isBiometricAvailable,
    setPin,
    verifyPin,
    unlockWithBiometric,
    cancelPinSetup,
  } = useAppLock();

  const [entry, setEntry] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [phase, setPhase] = useState<'create' | 'confirm'>('create');
  const [error, setError] = useState<string | null>(null);

  const [shake] = useState(() => new Animated.Value(0));

  const isSetup = isSettingPin;

  const triggerError = useCallback(
    (message: string) => {
      setError(message);
      setEntry('');
      shake.setValue(0);
      Animated.sequence([
        Animated.timing(shake, { toValue: 1, duration: 60, useNativeDriver: true }),
        Animated.timing(shake, { toValue: -1, duration: 60, useNativeDriver: true }),
        Animated.timing(shake, { toValue: 1, duration: 60, useNativeDriver: true }),
        Animated.timing(shake, { toValue: 0, duration: 60, useNativeDriver: true }),
      ]).start();
    },
    [shake],
  );

  const complete = useCallback(
    async (value: string) => {
      if (isSetup) {
        if (phase === 'create') {
          setFirstPin(value);
          setEntry('');
          setPhase('confirm');
          setError(null);
          return;
        }

        if (value === firstPin) {
          await setPin(value);
          return;
        }

        setFirstPin('');
        setPhase('create');
        triggerError('PINs do not match. Start again.');
        return;
      }

      const ok = await verifyPin(value);
      if (!ok) {
        triggerError('Incorrect PIN. Try again.');
      }
    },
    [isSetup, phase, firstPin, setPin, verifyPin, triggerError],
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (entry.length >= PIN_LENGTH) {
        return;
      }

      const next = entry + digit;
      setEntry(next);
      setError(null);

      if (next.length === PIN_LENGTH) {
        void complete(next);
      }
    },
    [entry, complete],
  );

  const handleBackspace = useCallback(() => {
    setError(null);
    setEntry((current) => current.slice(0, -1));
  }, []);

  const handleBiometric = useCallback(() => {
    setError(null);
    void unlockWithBiometric();
  }, [unlockWithBiometric]);

  const title = !isSetup
    ? 'Welcome back'
    : phase === 'create'
      ? 'Create a PIN'
      : 'Confirm your PIN';

  const subtitle = !isSetup
    ? 'Enter your 4-digit PIN to unlock SafeForm.'
    : phase === 'create'
      ? 'Choose a 4-digit PIN to protect your SafeForm data.'
      : 'Re-enter the same 4-digit PIN to confirm.';

  const shakeStyle = {
    transform: [
      {
        translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-10, 10] }),
      },
    ],
  };

  return (
    <View style={styles.overlay}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.brandRow}>
          <View style={styles.logo}>
            <Ionicons name="shield-checkmark" size={20} color={Colors.white} />
          </View>
          <Text style={styles.brandName}>SafeForm</Text>
        </View>

        <View style={styles.content}>
          <View style={styles.shield}>
            <Ionicons name="lock-closed" size={34} color={Colors.primary} />
          </View>

          <View style={styles.heading}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.subtitle}>{subtitle}</Text>
          </View>

          <Animated.View style={shakeStyle}>
            <PinDots length={entry.length} error={error !== null} />
          </Animated.View>

          <Text style={styles.error}>{error ?? ' '}</Text>

          <View style={styles.keypad}>
            {KEYPAD_ROWS.map((row) => (
              <View key={row.join('-')} style={styles.keyRow}>
                {row.map((digit) => (
                  <KeypadKey
                    key={digit}
                    label={digit}
                    accessibilityLabel={digit}
                    onPress={() => handleDigit(digit)}
                  />
                ))}
              </View>
            ))}
            <View style={styles.keyRow}>
              <View style={styles.keySpacer} />
              <KeypadKey
                label="0"
                accessibilityLabel="0"
                onPress={() => handleDigit('0')}
              />
              <View style={styles.keySpacer}>
                <Pressable
                  onPress={handleBackspace}
                  accessibilityRole="button"
                  accessibilityLabel="Delete last digit"
                  style={({ pressed }) => [styles.key, pressed && styles.keyPressed]}>
                  <Ionicons name="backspace-outline" size={24} color={Colors.textPrimary} />
                </Pressable>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.footer}>
          {isSetup ? (
            <Pressable
              onPress={cancelPinSetup}
              accessibilityRole="button"
              accessibilityLabel="Skip PIN setup for now"
              hitSlop={8}>
              <Text style={styles.skip}>Skip for now</Text>
            </Pressable>
          ) : isBiometricAvailable ? (
            <Button
              title="Use Fingerprint / Face ID"
              variant="secondary"
              onPress={handleBiometric}
              style={styles.biometric}
            />
          ) : (
            <Text style={styles.hint}>Your SafeForm data stays private on this device.</Text>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

/**
 * Renders the App Lock screen as a full-screen overlay whenever the app is
 * locked, so the Home screen and tabs are never visible behind it.
 */
export function AppLockGate() {
  const { isReady, isLocked, isSettingPin } = useAppLock();

  if (!isReady || !isLocked) {
    return null;
  }

  return <AppLockScreen key={isSettingPin ? 'setup' : 'locked'} />;
}

export default AppLockScreen;

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: Colors.background,
  },
  safe: {
    flex: 1,
    paddingHorizontal: Spacing.lg,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingTop: Spacing.lg,
  },
  logo: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    fontSize: FontSize.xl,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.lg,
  },
  shield: {
    width: 72,
    height: 72,
    borderRadius: Radius.pill,
    backgroundColor: Colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    alignItems: 'center',
    gap: Spacing.xs,
  },
  title: {
    fontSize: FontSize.xxl,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  subtitle: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: Spacing.lg,
  },
  dots: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: Radius.pill,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.card,
  },
  dotFilled: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  dotError: {
    backgroundColor: Colors.danger,
    borderColor: Colors.danger,
  },
  error: {
    minHeight: 20,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.danger,
    textAlign: 'center',
  },
  keypad: {
    gap: Spacing.md,
    marginTop: Spacing.sm,
  },
  keyRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  keySpacer: {
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
  },
  key: {
    width: 72,
    height: 72,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  keyPressed: {
    backgroundColor: Colors.primarySoft,
    borderColor: Colors.primary,
  },
  keyLabel: {
    fontSize: FontSize.xl,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  footer: {
    paddingBottom: Spacing.lg,
    minHeight: 60,
    justifyContent: 'center',
  },
  skip: {
    fontSize: FontSize.md,
    fontWeight: '600',
    color: Colors.primary,
    textAlign: 'center',
  },
  biometric: {
    width: '100%',
  },
  hint: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    textAlign: 'center',
    paddingHorizontal: Spacing.lg,
  },
});
