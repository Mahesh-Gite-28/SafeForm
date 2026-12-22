import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Screen } from '@/components/screen';
import { Colors, FontSize, Radius, Spacing } from '@/constants/theme';
import { useVault } from '@/features/vault/VaultContext';
import type { RecentForm } from '@/types';
import { vaultCompletion } from '@/utils/vaultCompletion';

/** Fictional recent forms until real history/persistence exists. */
const RECENT_FORMS: RecentForm[] = [
  {
    id: 'sbi-kyc-update',
    title: 'SBI KYC Update Form',
    date: 'Today, 10:42 AM',
    page_count: 3,
  },
];

/** First word of `full_name`, or an empty string when unavailable. */
function firstName(fullName: string | undefined): string {
  const name = fullName?.trim();
  if (!name) {
    return '';
  }
  return name.split(/\s+/)[0] ?? '';
}

type ProgressRingProps = {
  value: number;
  size?: number;
  strokeWidth?: number;
};

function ProgressRing({ value, size = 92, strokeWidth = 10 }: ProgressRingProps) {
  const progress = Math.max(0, Math.min(100, value));
  const radius = (size - strokeWidth) / 2;
  const center = size / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (progress / 100) * circumference;

  return (
    <View style={[styles.ringWrap, { width: size, height: size }]}>
      <Svg width={size} height={size}>
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke={Colors.border}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke={Colors.primary}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          transform={`rotate(-90 ${center} ${center})`}
        />
      </Svg>
      <View style={styles.ringLabel}>
        <Text style={styles.ringValue}>{progress}%</Text>
      </View>
    </View>
  );
}

export default function HomeScreen() {
  const { vault } = useVault();
  const completion = vaultCompletion(vault);
  const name = firstName(vault.full_name);
  const greeting = name ? `Hello, ${name} 👋` : 'Hello 👋';

  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.brand}>
          <View style={styles.logo}>
            <Ionicons name="shield-checkmark" size={20} color={Colors.white} />
          </View>
          <Text style={styles.brandName}>SafeForm</Text>
        </View>
        <Pressable
          onPress={() => router.push('/settings')}
          hitSlop={8}
          style={styles.iconButton}
          accessibilityRole="button"
          accessibilityLabel="Settings">
          <Ionicons name="settings-outline" size={22} color={Colors.textPrimary} />
        </Pressable>
      </View>

      <View style={styles.greeting}>
        <Text style={styles.greetingTitle}>{greeting}</Text>
        <Text style={styles.greetingSubtitle}>
          Complete your encrypted vault details for a better experience.
        </Text>
      </View>

      <Card>
        <View style={styles.stack}>
          <Text style={styles.cardTitle}>Need Help Filling a Form?</Text>
          <Text style={styles.cardBody}>
            Upload a blank physical form and SafeForm will map its fields to your Vault and build a
            step-by-step filling guide.
          </Text>
          <Button title="Upload Form" onPress={() => router.push('/upload')} />
          <Text style={styles.cardFootnote}>
            Multiple pages supported • English, Hindi, Marathi & more
          </Text>
        </View>
      </Card>

      <Card>
        <View style={styles.stack}>
          <View style={styles.vaultRow}>
            <ProgressRing value={completion} />
            <View style={styles.vaultInfo}>
              <Text style={styles.cardTitle}>{completion}% Vault Ready</Text>
              <Text style={styles.cardBody}>Add remaining details for better matching.</Text>
            </View>
          </View>
          <Button
            title="Complete Vault"
            variant="secondary"
            onPress={() => router.push('/vault')}
          />
        </View>
      </Card>

      <Card>
        <View style={styles.privacyRow}>
          <View style={styles.privacyIcon}>
            <Ionicons name="shield-checkmark" size={20} color={Colors.primary} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>Your Data Stays Private</Text>
            <Text style={styles.cardBody}>
              Your Vault details stay on this device. Only blank form images, language and field
              names are sent for AI analysis.
            </Text>
          </View>
        </View>
      </Card>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Recent Forms</Text>
        <Pressable
          onPress={() => router.push('/history')}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="See all recent forms">
          <Text style={styles.link}>See all</Text>
        </Pressable>
      </View>

      {RECENT_FORMS.length === 0 ? (
        <Card>
          <View style={styles.emptyState}>
            <Ionicons name="document-text-outline" size={28} color={Colors.textMuted} />
            <Text style={styles.emptyTitle}>No recent forms yet</Text>
            <Text style={styles.cardBody}>
              Forms you analyze will appear here for quick access.
            </Text>
          </View>
        </Card>
      ) : (
        RECENT_FORMS.map((form) => (
          <Card key={form.id}>
            <View style={styles.stack}>
              <View style={styles.recentTopRow}>
                <Text style={styles.cardTitle}>{form.title}</Text>
                <Badge label="Analysis Completed" variant="success" />
              </View>
              <Text style={styles.cardBody}>
                {form.date} • {form.page_count} {form.page_count === 1 ? 'page' : 'pages'}
              </Text>
              <Pressable
                onPress={() => router.push('/guide')}
                hitSlop={8}
                style={styles.viewResults}
                accessibilityRole="button"
                accessibilityLabel={`View results for ${form.title}`}>
                <Text style={styles.link}>View Results</Text>
                <Ionicons name="chevron-forward" size={16} color={Colors.primary} />
              </Pressable>
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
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
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  greeting: {
    gap: Spacing.xs,
  },
  greetingTitle: {
    fontSize: FontSize.xxl,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  greetingSubtitle: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
  },
  stack: {
    gap: Spacing.md,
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
  cardFootnote: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  ringWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringLabel: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringValue: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  vaultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.lg,
  },
  vaultInfo: {
    flex: 1,
    gap: Spacing.xs,
  },
  flex: {
    flex: 1,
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
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  link: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.primary,
  },
  recentTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  viewResults: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  emptyState: {
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
  },
  emptyTitle: {
    fontSize: FontSize.md,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
});
