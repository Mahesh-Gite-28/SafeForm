import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Header } from '@/components/header';
import { Screen } from '@/components/screen';
import { Colors, FontSize, Radius, Spacing } from '@/constants/theme';
import { useAnalysis } from '@/features/analysis/AnalysisContext';
import { useDocuments } from '@/features/documents/DocumentsContext';
import { useHistory } from '@/features/history/HistoryContext';
import { useAppLock } from '@/features/lock/AppLockContext';
import {
  useSettings,
  type AutoLockTimeout,
  type SettingsLanguage,
} from '@/features/settings/SettingsContext';
import { useUpload } from '@/features/upload/UploadContext';
import { useVault } from '@/features/vault/VaultContext';

/** Exact privacy text from AGENTS.MD Section 16.8. */
const PRIVACY_TEXT =
  'Only the uploaded form images, selected explanation language and approved Vault key names are sent for AI analysis. Actual personal information stored in your Vault is matched locally on your device and is not sent to Gemini.';

const AUTO_LOCK_OPTIONS: { value: AutoLockTimeout; label: string }[] = [
  { value: 'immediately', label: 'Immediately' },
  { value: '1m', label: '1 min' },
  { value: '5m', label: '5 min' },
  { value: '15m', label: '15 min' },
  { value: 'never', label: 'Never' },
];

const LANGUAGE_OPTIONS: SettingsLanguage[] = ['English', 'Hindi', 'Marathi'];

type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
};

function Chip({ label, selected, onPress }: ChipProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      style={[styles.chip, selected && styles.chipSelected]}>
      <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>{label}</Text>
    </Pressable>
  );
}

export default function SettingsScreen() {
  const { autoLockTimeout, defaultLanguage, setAutoLockTimeout, setDefaultLanguage, resetSettings } =
    useSettings();
  const { resetVault } = useVault();
  const { clearPages } = useUpload();
  const { clearAnalysis } = useAnalysis();
  const { clearHistory } = useHistory();
  const { clearDocuments } = useDocuments();
  const { lockEnabled, isDeviceAuthAvailable, enableLock, disableLock } = useAppLock();

  const appVersion = Constants.expoConfig?.version ?? Constants.nativeAppVersion ?? 'Unknown';

  const handleClear = () => {
    void resetVault();
    clearAnalysis();
    void clearHistory();
    clearDocuments();
    clearPages();
    resetSettings();
    void disableLock();
    Alert.alert(
      'Local data cleared',
      'Your encrypted Vault, encryption key, saved history and local settings have been cleared.',
    );
  };

  const confirmDisableLock = () => {
    Alert.alert(
      'Disable App Lock?',
      'SafeForm will no longer ask you to unlock with your device when you open it.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Disable', style: 'destructive', onPress: () => void disableLock() },
      ],
    );
  };

  const confirmClear = () => {
    Alert.alert(
      'Clear local data?',
      'This removes your saved Vault details, analyzed forms, selected pages and settings from this device. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear', style: 'destructive', onPress: handleClear },
      ],
    );
  };

  return (
    <Screen>
      <Header title="Settings" showBack />

      <Card>
        <View style={styles.stack}>
          <View style={styles.lockHeaderRow}>
            <View style={styles.stackXs}>
              <Text style={styles.cardTitle}>App Lock</Text>
              <Text style={styles.cardBody}>
                {lockEnabled
                  ? 'SafeForm asks you to unlock with your device each time you open it.'
                  : 'Require your device fingerprint, face or passcode to open SafeForm.'}
              </Text>
            </View>
            <Badge label={lockEnabled ? 'On' : 'Off'} variant={lockEnabled ? 'success' : 'neutral'} />
          </View>
          {lockEnabled ? (
            <Button title="Disable App Lock" variant="secondary" onPress={confirmDisableLock} />
          ) : (
            <Button
              title="Enable App Lock"
              onPress={() => void enableLock()}
              disabled={!isDeviceAuthAvailable}
            />
          )}
          {lockEnabled ? (
            <Text style={styles.cardFootnote}>
              Unlocking is handled by your device. SafeForm never sees or stores your PIN, pattern
              or biometrics.
            </Text>
          ) : isDeviceAuthAvailable ? (
            <Text style={styles.cardFootnote}>
              Uses your device biometrics or screen lock — SafeForm never stores a PIN of its own.
            </Text>
          ) : (
            <Text style={styles.cardFootnote}>
              Set up a screen lock (fingerprint, face, PIN, pattern or password) on this device to
              use App Lock.
            </Text>
          )}
        </View>
      </Card>

      <Card>
        <View style={styles.stack}>
          <View style={styles.stackXs}>
            <Text style={styles.cardTitle}>Auto-lock timeout</Text>
            <Text style={styles.cardBody}>
              Choose how quickly SafeForm locks after you leave it.
            </Text>
          </View>
          <View style={styles.chipRow}>
            {AUTO_LOCK_OPTIONS.map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                selected={option.value === autoLockTimeout}
                onPress={() => setAutoLockTimeout(option.value)}
              />
            ))}
          </View>
        </View>
      </Card>

      <Card>
        <View style={styles.stack}>
          <View style={styles.stackXs}>
            <Text style={styles.cardTitle}>Default explanation language</Text>
            <Text style={styles.cardBody}>Used for AI explanations when you upload a form.</Text>
          </View>
          <View style={styles.chipRow}>
            {LANGUAGE_OPTIONS.map((option) => (
              <Chip
                key={option}
                label={option}
                selected={option === defaultLanguage}
                onPress={() => setDefaultLanguage(option)}
              />
            ))}
          </View>
        </View>
      </Card>

      <Card>
        <View style={styles.privacyRow}>
          <View style={styles.privacyIcon}>
            <Ionicons name="lock-closed-outline" size={20} color={Colors.primary} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>Privacy</Text>
            <Text style={styles.cardBody}>{PRIVACY_TEXT}</Text>
          </View>
        </View>
      </Card>

      <Card>
        <View style={styles.infoRow}>
          <Text style={styles.cardTitle}>App version</Text>
          <Text style={styles.versionValue}>{appVersion}</Text>
        </View>
      </Card>

      <Card>
        <View style={styles.stack}>
          <View style={styles.stackXs}>
            <Text style={styles.cardTitle}>Clear local data</Text>
            <Text style={styles.cardBody}>
              Removes your Vault details, documents, analyzed forms, selected pages and settings
              from this device.
            </Text>
          </View>
          <Pressable
            onPress={confirmClear}
            accessibilityRole="button"
            accessibilityLabel="Clear local data"
            style={({ pressed }) => [styles.dangerButton, pressed && styles.dangerPressed]}>
            <Ionicons name="trash-outline" size={18} color={Colors.danger} />
            <Text style={styles.dangerLabel}>Clear Local Data</Text>
          </Pressable>
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  stack: {
    gap: Spacing.md,
  },
  stackXs: {
    gap: Spacing.xs,
  },
  lockHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  cardFootnote: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  cardTitle: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  cardBody: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  chip: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.card,
  },
  chipSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primarySoft,
  },
  chipLabel: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  chipLabelSelected: {
    color: Colors.primary,
  },
  privacyRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  privacyIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    backgroundColor: Colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  versionValue: {
    fontSize: FontSize.md,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  dangerButton: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.danger,
    backgroundColor: Colors.dangerSoft,
  },
  dangerPressed: {
    opacity: 0.85,
  },
  dangerLabel: {
    fontSize: FontSize.md,
    fontWeight: '600',
    color: Colors.danger,
  },
});
