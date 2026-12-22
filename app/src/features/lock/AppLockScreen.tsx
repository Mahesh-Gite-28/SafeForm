import { Ionicons } from '@expo/vector-icons';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Colors, FontSize, Radius, Spacing } from '@/constants/theme';
import { useAppLock } from '@/features/lock/AppLockContext';

function AppLockScreen() {
  const { unlock } = useAppLock();

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleUnlock = useCallback(async () => {
    setError(null);
    setBusy(true);

    const ok = await unlock();

    // On success the gate unmounts, so only update state when it stays mounted.
    if (!ok) {
      setError('Could not verify your identity. Try again.');
      setBusy(false);
    }
  }, [unlock]);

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
            <Text style={styles.title}>SafeForm is locked</Text>
            <Text style={styles.subtitle}>
              Unlock with your fingerprint, face or device passcode to continue.
            </Text>
          </View>

          <Text style={styles.error}>{error ?? ' '}</Text>

          <Button
            title="Unlock"
            onPress={() => void handleUnlock()}
            loading={busy}
            style={styles.unlock}
          />
        </View>

        <View style={styles.footer}>
          <Text style={styles.hint}>
            Your fingerprint, face and passcode are handled by your device — SafeForm never sees or
            stores them.
          </Text>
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
  const { isReady, isLocked } = useAppLock();

  if (!isReady || !isLocked) {
    return null;
  }

  return <AppLockScreen />;
}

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
  error: {
    minHeight: 20,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.danger,
    textAlign: 'center',
  },
  unlock: {
    minWidth: 200,
  },
  footer: {
    paddingBottom: Spacing.lg,
    minHeight: 60,
    justifyContent: 'center',
  },
  hint: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
    textAlign: 'center',
    paddingHorizontal: Spacing.lg,
  },
});
