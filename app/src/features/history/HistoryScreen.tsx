import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Header } from '@/components/header';
import { Screen } from '@/components/screen';
import { Colors, FontSize, Spacing } from '@/constants/theme';
import { useHistory } from '@/features/history/HistoryContext';
import type { RecentForm } from '@/types';

function pluralize(count: number, singular: string): string {
  return `${count} ${singular}${count === 1 ? '' : 's'}`;
}

export default function HistoryScreen() {
  const { history, deleteHistoryItem } = useHistory();

  const confirmDelete = (item: RecentForm) => {
    Alert.alert('Delete this form?', `"${item.title}" will be removed from your history.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteHistoryItem(item.id) },
    ]);
  };

  return (
    <Screen>
      <Header title="History" subtitle="Forms you have analyzed" showBack />

      {history.length === 0 ? (
        <Card>
          <View style={styles.emptyState}>
            <Ionicons name="document-text-outline" size={28} color={Colors.textMuted} />
            <Text style={styles.emptyTitle}>No analyzed forms yet</Text>
            <Text style={styles.cardBody}>
              Upload a blank form and SafeForm will build a filling guide you can revisit here.
            </Text>
            <Button title="Upload a Form" onPress={() => router.push('/upload')} />
          </View>
        </Card>
      ) : (
        history.map((item) => (
          <Card key={item.id}>
            <View style={styles.stack}>
              <View style={styles.topRow}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Badge label="Analysis Completed" variant="success" />
              </View>

              <Text style={styles.cardBody}>
                {item.date} • {pluralize(item.page_count, 'page')}
              </Text>

              <View style={styles.actionsRow}>
                <Pressable
                  onPress={() => router.push('/guide')}
                  hitSlop={8}
                  style={styles.viewResults}
                  accessibilityRole="button"
                  accessibilityLabel={`View results for ${item.title}`}>
                  <Text style={styles.link}>View Results</Text>
                  <Ionicons name="chevron-forward" size={16} color={Colors.primary} />
                </Pressable>

                <Pressable
                  onPress={() => confirmDelete(item)}
                  hitSlop={8}
                  style={styles.deleteButton}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${item.title}`}>
                  <Ionicons name="trash-outline" size={18} color={Colors.danger} />
                  <Text style={styles.deleteLabel}>Delete</Text>
                </Pressable>
              </View>
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: Spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  cardTitle: {
    flex: 1,
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  cardBody: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  actionsRow: {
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
  link: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.primary,
  },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  deleteLabel: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.danger,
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
