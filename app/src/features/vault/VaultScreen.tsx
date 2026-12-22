import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Header } from '@/components/header';
import { Input } from '@/components/input';
import { Screen } from '@/components/screen';
import { Colors, FontSize, Radius, Spacing } from '@/constants/theme';
import { VAULT_REGISTRY } from '@/constants/vaultRegistry';
import { useVault } from '@/features/vault/VaultContext';
import type { VaultCategory, VaultData, VaultFieldDefinition } from '@/types';
import { maskValue } from '@/utils/maskValue';
import { vaultCompletion } from '@/utils/vaultCompletion';

const CATEGORY_LABELS: Record<VaultCategory, string> = {
  personal: 'Personal Details',
  contact: 'Contact & Links',
  address: 'Address',
  identity: 'Identity & Govt IDs',
  education: 'Education',
  employment: 'Employment',
  banking: 'Banking & Finance',
  additional: 'Certificates & Custom',
};

const CATEGORY_ICONS: Record<VaultCategory, keyof typeof Ionicons.glyphMap> = {
  personal: 'person-outline',
  contact: 'call-outline',
  address: 'location-outline',
  identity: 'card-outline',
  education: 'school-outline',
  employment: 'briefcase-outline',
  banking: 'wallet-outline',
  additional: 'ribbon-outline',
};

type BadgeVariant = 'success' | 'warning' | 'info' | 'neutral';

/**
 * Category order and grouping are derived from the registry itself, so no
 * category or field list is hardcoded here — adding a registry key updates
 * this screen automatically.
 */
const CATEGORY_ORDER: VaultCategory[] = [];
const FIELDS_BY_CATEGORY = new Map<VaultCategory, VaultFieldDefinition[]>();

for (const field of VAULT_REGISTRY) {
  const fields = FIELDS_BY_CATEGORY.get(field.category);
  if (fields) {
    fields.push(field);
  } else {
    FIELDS_BY_CATEGORY.set(field.category, [field]);
    CATEGORY_ORDER.push(field.category);
  }
}

const RECOMMENDED_FIELDS = VAULT_REGISTRY.filter((field) => field.recommended);

function categoryFields(category: VaultCategory): VaultFieldDefinition[] {
  return FIELDS_BY_CATEGORY.get(category) ?? [];
}

function hasValue(value: string | undefined): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function filledCount(fields: VaultFieldDefinition[], vault: VaultData): number {
  return fields.filter((field) => hasValue(vault[field.key])).length;
}

function displayValue(field: VaultFieldDefinition, vault: VaultData): string | null {
  const value = vault[field.key];
  if (!hasValue(value)) {
    return null;
  }
  return field.sensitive ? maskValue(value) : value.trim();
}

/** Short preview of the first two filled values in a category. */
function previewForCategory(category: VaultCategory, vault: VaultData): string {
  const values: string[] = [];

  for (const field of categoryFields(category)) {
    const value = displayValue(field, vault);
    if (value === null) {
      continue;
    }
    values.push(value);
    if (values.length === 2) {
      break;
    }
  }

  return values.length > 0 ? values.join(' • ') : 'No details added yet';
}

function statusForCount(filled: number, total: number): { label: string; variant: BadgeVariant } {
  if (total > 0 && filled === total) {
    return { label: 'Complete', variant: 'success' };
  }
  if (filled === 0) {
    return { label: 'Empty', variant: 'neutral' };
  }
  return { label: 'In progress', variant: 'warning' };
}

/** First category still missing a recommended field, for the "complete" actions. */
function nextIncompleteCategory(vault: VaultData): VaultCategory {
  for (const category of CATEGORY_ORDER) {
    const missingRecommended = categoryFields(category).some(
      (field) => field.recommended && !hasValue(vault[field.key]),
    );
    if (missingRecommended) {
      return category;
    }
  }
  return CATEGORY_ORDER[0] ?? 'personal';
}

type FieldRowProps = {
  field: VaultFieldDefinition;
  vault: VaultData;
};

function FieldRow({ field, vault }: FieldRowProps) {
  const value = displayValue(field, vault);

  return (
    <View style={styles.fieldRow}>
      <Text style={styles.fieldLabel}>{field.label}</Text>
      <Text style={[styles.fieldValue, value === null && styles.fieldValueEmpty]}>
        {value ?? 'Not added'}
      </Text>
    </View>
  );
}

type CategoryCardProps = {
  category: VaultCategory;
  vault: VaultData;
  fields: VaultFieldDefinition[];
  total: number;
  filled: number;
  expanded: boolean;
  expandable: boolean;
  onToggle: () => void;
  onEdit: () => void;
};

function CategoryCard({
  category,
  vault,
  fields,
  total,
  filled,
  expanded,
  expandable,
  onToggle,
  onEdit,
}: CategoryCardProps) {
  const title = CATEGORY_LABELS[category];
  const badge = statusForCount(filled, total);

  return (
    <Card>
      <View style={styles.categoryHeader}>
        <Pressable
          onPress={expandable ? onToggle : undefined}
          disabled={!expandable}
          style={styles.categoryMain}
          accessibilityRole={expandable ? 'button' : undefined}
          accessibilityState={expandable ? { expanded } : undefined}
          accessibilityLabel={expandable ? `${title}, ${expanded ? 'collapse' : 'expand'}` : title}>
          <View style={styles.categoryIcon}>
            <Ionicons name={CATEGORY_ICONS[category]} size={20} color={Colors.primary} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>{title}</Text>
            <View style={styles.categoryMeta}>
              <Badge label={badge.label} variant={badge.variant} />
              <Text style={styles.categoryCount}>
                {filled} of {total} added
              </Text>
            </View>
          </View>
          {expandable ? (
            <Ionicons
              name={expanded ? 'chevron-up' : 'chevron-down'}
              size={18}
              color={Colors.textMuted}
            />
          ) : null}
        </Pressable>

        <Pressable
          onPress={onEdit}
          hitSlop={8}
          style={styles.editButton}
          accessibilityRole="button"
          accessibilityLabel={`Edit ${title}`}>
          <Text style={styles.editLabel}>Edit</Text>
        </Pressable>
      </View>

      {expanded ? (
        <View style={styles.fieldList}>
          {fields.map((field) => (
            <FieldRow key={field.key} field={field} vault={vault} />
          ))}
        </View>
      ) : (
        <Text style={styles.categoryPreview}>{previewForCategory(category, vault)}</Text>
      )}
    </Card>
  );
}

export default function VaultScreen() {
  const { vault, customFields, customSections, storageError } = useVault();
  const [query, setQuery] = useState('');
  const [expandedCategory, setExpandedCategory] = useState<VaultCategory | null>(null);

  const completion = vaultCompletion(vault);
  const recommendedTotal = RECOMMENDED_FIELDS.length;
  const recommendedFilled = filledCount(RECOMMENDED_FIELDS, vault);
  const nextCategory = nextIncompleteCategory(vault);

  const normalizedQuery = query.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  const openCategory = (category: VaultCategory) => {
    router.push({ pathname: '/edit-vault', params: { category } });
  };

  const matchingFields = (category: VaultCategory): VaultFieldDefinition[] =>
    categoryFields(category).filter((field) =>
      field.label.toLowerCase().includes(normalizedQuery),
    );

  const visibleCategories = isSearching
    ? CATEGORY_ORDER.filter((category) => matchingFields(category).length > 0)
    : CATEGORY_ORDER;

  return (
    <Screen>
      <Header
        title="My Vault"
        subtitle="Encrypted locally on your device"
        rightIcon="pencil"
        rightIconLabel="Edit vault details"
        onRightPress={() => openCategory(nextCategory)}
      />

      {storageError ? (
        <Card style={styles.storageErrorCard}>
          <View style={styles.storageErrorRow}>
            <Ionicons name="alert-circle-outline" size={20} color={Colors.danger} />
            <Text style={styles.storageErrorText}>{storageError}</Text>
          </View>
        </Card>
      ) : null}

      <Card>
        <View style={styles.stack}>
          <View style={styles.stackXs}>
            <Text style={styles.cardTitle}>{completion}% complete</Text>
            <Text style={styles.cardBody}>
              {recommendedFilled} of {recommendedTotal} recommended fields
            </Text>
          </View>

          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { flex: completion }]} />
            <View style={{ flex: 100 - completion }} />
          </View>

          <Button title="Complete Profile" onPress={() => openCategory(nextCategory)} />
        </View>
      </Card>

      <View style={styles.searchRow}>
        <View style={styles.flex}>
          <Input
            value={query}
            onChangeText={setQuery}
            placeholder="Search by field label"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
        </View>
        {isSearching ? (
          <Pressable
            onPress={() => setQuery('')}
            style={styles.clearButton}
            accessibilityRole="button"
            accessibilityLabel="Clear search">
            <Text style={styles.clearLabel}>Clear</Text>
          </Pressable>
        ) : null}
      </View>

      {visibleCategories.length === 0 ? (
        <Card>
          <View style={styles.emptyState}>
            <Ionicons name="search-outline" size={28} color={Colors.textMuted} />
            <Text style={styles.emptyTitle}>No matching fields found</Text>
            <Text style={styles.cardBody}>Try a different field label or clear the search.</Text>
          </View>
        </Card>
      ) : (
        visibleCategories.map((category) => {
          const allFields = categoryFields(category);
          const fields = isSearching ? matchingFields(category) : allFields;

          return (
            <CategoryCard
              key={category}
              category={category}
              vault={vault}
              fields={fields}
              total={allFields.length}
              filled={filledCount(allFields, vault)}
              expanded={isSearching || expandedCategory === category}
              expandable={!isSearching}
              onToggle={() => setExpandedCategory((prev) => (prev === category ? null : category))}
              onEdit={() => openCategory(category)}
            />
          );
        })
      )}

      <Card>
        <View style={styles.stack}>
          <View style={styles.stackXs}>
            <Text style={styles.cardTitle}>Custom Sections</Text>
            <Text style={styles.cardBody}>
              Your own sections and fields that are not part of the standard registry.
            </Text>
          </View>

          {customSections.length === 0 && customFields.length === 0 ? (
            <Text style={styles.customEmpty}>No custom sections yet.</Text>
          ) : (
            <View style={styles.fieldList}>
              {customSections.map((section) => (
                <View key={section.id} style={styles.customSection}>
                  <Text style={styles.customSectionTitle}>{section.title}</Text>
                  {section.fields.length === 0 ? (
                    <Text style={styles.customEmpty}>No fields yet.</Text>
                  ) : (
                    section.fields.map((field) => (
                      <View key={field.id} style={styles.fieldRow}>
                        <Text style={styles.fieldLabel}>{field.label}</Text>
                        <Text style={styles.fieldValue}>{field.value}</Text>
                      </View>
                    ))
                  )}
                </View>
              ))}

              {customFields.map((field) => (
                <View key={field.id} style={styles.fieldRow}>
                  <Text style={styles.fieldLabel}>{field.label}</Text>
                  <Text style={styles.fieldValue}>{field.value}</Text>
                </View>
              ))}
            </View>
          )}

          <Button
            title="Manage / Add Custom Section"
            variant="secondary"
            onPress={() => openCategory('additional')}
          />
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  storageErrorCard: {
    borderColor: Colors.danger,
    backgroundColor: Colors.dangerSoft,
  },
  storageErrorRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  storageErrorText: {
    flex: 1,
    fontSize: FontSize.sm,
    color: Colors.danger,
    lineHeight: 20,
  },
  flex: {
    flex: 1,
  },
  stack: {
    gap: Spacing.md,
  },
  stackXs: {
    gap: Spacing.xs,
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
  progressTrack: {
    flexDirection: 'row',
    height: 8,
    borderRadius: Radius.pill,
    backgroundColor: Colors.primarySoft,
    overflow: 'hidden',
  },
  progressFill: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.pill,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  clearButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  clearLabel: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.primary,
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  categoryMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  categoryIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    backgroundColor: Colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  categoryCount: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
  categoryPreview: {
    marginTop: Spacing.md,
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
    lineHeight: 20,
  },
  fieldList: {
    marginTop: Spacing.md,
    gap: Spacing.sm,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  fieldLabel: {
    flex: 1,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
  fieldValue: {
    flex: 1,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
    textAlign: 'right',
  },
  fieldValueEmpty: {
    fontWeight: '400',
    color: Colors.textMuted,
  },
  editButton: {
    paddingVertical: Spacing.xs,
    paddingLeft: Spacing.sm,
  },
  editLabel: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.primary,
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
  customEmpty: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
  },
  customSection: {
    gap: Spacing.xs,
  },
  customSectionTitle: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
});
