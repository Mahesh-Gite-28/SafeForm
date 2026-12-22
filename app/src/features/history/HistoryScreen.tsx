import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Header } from '@/components/header';
import { Screen } from '@/components/screen';
import { Colors, FontSize, Radius, Spacing } from '@/constants/theme';
import { useHistory } from '@/features/history/HistoryContext';
import type { RecentForm } from '@/types';

const LANGUAGE_LABELS: Record<string, string> = {
  en: 'English',
  hi: 'Hindi',
  mr: 'Marathi',
};

function pluralize(count: number, singular: string): string {
  return `${count} ${singular}${count === 1 ? '' : 's'}`;
}

export default function HistoryScreen() {
  const { history, isLoading, renameHistoryItem, deleteHistoryItem, clearHistory } = useHistory();
  const [renamingItem, setRenamingItem] = useState<RecentForm | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  const openRename = (item: RecentForm) => {
    setRenamingItem(item);
    setDraftTitle(item.title);
  };

  const closeRename = () => {
    setRenamingItem(null);
    setDraftTitle('');
  };

  const saveRename = () => {
    if (!renamingItem) {
      return;
    }
    const trimmed = draftTitle.trim();
    if (!trimmed) {
      return;
    }
    void renameHistoryItem(renamingItem.id, trimmed);
    closeRename();
  };

  const confirmDelete = (item: RecentForm) => {
    Alert.alert('Delete this form?', `"${item.title}" will be removed from your history.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteHistoryItem(item.id) },
    ]);
  };

  const confirmClearAll = () => {
    Alert.alert(
      'Clear all history?',
      'This removes every saved form analysis from this device. Your Vault data is not affected.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear All', style: 'destructive', onPress: () => void clearHistory() },
      ],
    );
  };

  return (
    <Screen>
      <Header title="History" subtitle="Forms you have analyzed" showBack />

      {!isLoading && history.length === 0 ? (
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
        <>
          {history.map((item) => {
            const metaParts = [item.date, pluralize(item.page_count, 'page')];
            if (item.language) {
              metaParts.push(LANGUAGE_LABELS[item.language] ?? item.language);
            }

            return (
              <Card key={item.id}>
                <View style={styles.stack}>
                  <View style={styles.topRow}>
                    <Text style={styles.cardTitle}>{item.title}</Text>
                    <Badge label="Analysis Completed" variant="success" />
                  </View>

                  <Text style={styles.cardBody}>{metaParts.join(' • ')}</Text>

                  <View style={styles.actionsRow}>
                    <Pressable
                      onPress={() => router.push({ pathname: '/guide', params: { id: item.id } })}
                      hitSlop={8}
                      style={styles.viewResults}
                      accessibilityRole="button"
                      accessibilityLabel={`View results for ${item.title}`}>
                      <Text style={styles.link}>View Results</Text>
                      <Ionicons name="chevron-forward" size={16} color={Colors.primary} />
                    </Pressable>

                    <View style={styles.itemRightActions}>
                      <Pressable
                        onPress={() => openRename(item)}
                        hitSlop={8}
                        style={styles.secondaryAction}
                        accessibilityRole="button"
                        accessibilityLabel={`Rename ${item.title}`}>
                        <Ionicons name="pencil-outline" size={16} color={Colors.textSecondary} />
                        <Text style={styles.secondaryLabel}>Rename</Text>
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
                </View>
              </Card>
            );
          })}

          {history.length > 0 ? (
            <Pressable
              onPress={confirmClearAll}
              accessibilityRole="button"
              accessibilityLabel="Clear history"
              style={({ pressed }) => [styles.clearAllButton, pressed && styles.pressed]}>
              <Ionicons name="trash-outline" size={18} color={Colors.danger} />
              <Text style={styles.deleteLabel}>Clear History</Text>
            </Pressable>
          ) : null}
        </>
      )}

      <Modal
        visible={renamingItem !== null}
        transparent
        animationType="fade"
        onRequestClose={closeRename}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Rename form</Text>
            <TextInput
              value={draftTitle}
              onChangeText={setDraftTitle}
              placeholder="Form title"
              placeholderTextColor={Colors.textMuted}
              style={styles.input}
              maxLength={120}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={saveRename}
            />
            <View style={styles.modalActions}>
              <Button title="Cancel" variant="secondary" onPress={closeRename} style={styles.flex} />
              <Button
                title="Save"
                onPress={saveRename}
                disabled={draftTitle.trim().length === 0}
                style={styles.flex}
              />
            </View>
          </View>
        </View>
      </Modal>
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
    flexWrap: 'wrap',
  },
  itemRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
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
  secondaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  secondaryLabel: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.textSecondary,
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
  clearAllButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.danger,
    backgroundColor: Colors.dangerSoft,
  },
  pressed: {
    opacity: 0.85,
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
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.lg,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  modalCard: {
    backgroundColor: Colors.card,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  modalTitle: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    fontSize: FontSize.md,
    color: Colors.textPrimary,
    backgroundColor: Colors.background,
  },
  modalActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
});
