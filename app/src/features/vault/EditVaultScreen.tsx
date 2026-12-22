import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type KeyboardTypeOptions,
} from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Header } from '@/components/header';
import { Input } from '@/components/input';
import { Screen } from '@/components/screen';
import { Colors, FontSize, Radius, Spacing } from '@/constants/theme';
import { VAULT_REGISTRY } from '@/constants/vaultRegistry';
import { useVault } from '@/features/vault/VaultContext';
import type {
  CustomSection,
  CustomSectionField,
  FieldType,
  VaultCategory,
  VaultData,
  VaultFieldDefinition,
  VaultKey,
} from '@/types';
import { validateFieldValue } from '@/utils/validators';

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

/**
 * Category order and grouping are derived from the registry so no category or
 * field list is hardcoded here — the screen follows the registry automatically.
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

const CATEGORY_SET = new Set<VaultCategory>(CATEGORY_ORDER);

function fieldsForCategory(category: VaultCategory): VaultFieldDefinition[] {
  return FIELDS_BY_CATEGORY.get(category) ?? [];
}

/** The `category` route param, defaulting to `personal` when missing or invalid. */
function resolveCategory(param: string | string[] | undefined): VaultCategory {
  const raw = Array.isArray(param) ? param[0] : param;
  if (raw && CATEGORY_SET.has(raw as VaultCategory)) {
    return raw as VaultCategory;
  }
  return 'personal';
}

function keyboardFor(inputType: FieldType): KeyboardTypeOptions {
  switch (inputType) {
    case 'phone':
      return 'phone-pad';
    case 'email':
      return 'email-address';
    case 'number':
      return 'number-pad';
    default:
      return 'default';
  }
}

function autoCapitalizeFor(field: VaultFieldDefinition): 'none' | 'sentences' | 'words' {
  if (field.inputType === 'email' || field.inputType === 'number' || field.sensitive) {
    return 'none';
  }
  return field.inputType === 'text' ? 'words' : 'sentences';
}

function snapshotForm(fields: VaultFieldDefinition[], vault: VaultData): VaultData {
  const snapshot: VaultData = {};
  for (const field of fields) {
    const value = vault[field.key];
    if (value !== undefined) {
      snapshot[field.key] = value;
    }
  }
  return snapshot;
}

function normalize(value: string | undefined): string {
  return value ?? '';
}

function formsEqual(a: VaultData, b: VaultData): boolean {
  const keys = new Set<VaultKey>();
  for (const key of Object.keys(a) as VaultKey[]) {
    keys.add(key);
  }
  for (const key of Object.keys(b) as VaultKey[]) {
    keys.add(key);
  }

  for (const key of keys) {
    if (normalize(a[key]) !== normalize(b[key])) {
      return false;
    }
  }
  return true;
}

function cloneSections(sections: CustomSection[]): CustomSection[] {
  return sections.map((section) => ({
    ...section,
    fields: section.fields.map((field) => ({ ...field })),
  }));
}

function sectionsEqual(a: CustomSection[], b: CustomSection[]): boolean {
  if (a.length !== b.length) {
    return false;
  }

  for (let i = 0; i < a.length; i += 1) {
    const left = a[i];
    const right = b[i];
    if (left.id !== right.id || left.title !== right.title || left.fields.length !== right.fields.length) {
      return false;
    }

    for (let j = 0; j < left.fields.length; j += 1) {
      const leftField = left.fields[j];
      const rightField = right.fields[j];
      if (
        leftField.id !== rightField.id ||
        leftField.label !== rightField.label ||
        leftField.value !== rightField.value
      ) {
        return false;
      }
    }
  }
  return true;
}

let idCounter = 0;

function createId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now()}-${idCounter}`;
}

type FieldEditorProps = {
  field: VaultFieldDefinition;
  value: string;
  error: string | null;
  revealed: boolean;
  onChange: (value: string) => void;
  onToggleReveal: () => void;
  onClear: () => void;
};

function FieldEditor({
  field,
  value,
  error,
  revealed,
  onChange,
  onToggleReveal,
  onClear,
}: FieldEditorProps) {
  const hasText = value.trim() !== '';

  return (
    <View style={styles.fieldGroup}>
      <View style={styles.fieldHeader}>
        <Text style={styles.fieldLabel}>
          {field.label}
          {field.recommended ? <Text style={styles.requiredMark}> *</Text> : null}
        </Text>

        <View style={styles.fieldActions}>
          {field.sensitive ? (
            <Pressable
              onPress={onToggleReveal}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={revealed ? `Hide ${field.label}` : `Show ${field.label}`}>
              <Text style={styles.actionLabel}>{revealed ? 'Hide' : 'Show'}</Text>
            </Pressable>
          ) : null}

          {hasText ? (
            <Pressable
              onPress={onClear}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Clear ${field.label}`}>
              <Text style={styles.clearLabel}>Clear</Text>
            </Pressable>
          ) : null}

          <Text style={field.recommended ? styles.requiredTag : styles.optionalTag}>
            {field.recommended ? 'Required' : 'Optional'}
          </Text>
        </View>
      </View>

      <Input
        value={value}
        onChangeText={onChange}
        placeholder={field.label}
        error={error ?? undefined}
        keyboardType={keyboardFor(field.inputType)}
        autoCapitalize={autoCapitalizeFor(field)}
        autoCorrect={false}
        secureTextEntry={field.sensitive && !revealed}
      />
    </View>
  );
}

type SectionFieldDraft = { label: string; value: string };

type CustomSectionEditorProps = {
  section: CustomSection;
  draft: SectionFieldDraft;
  onDraftChange: (patch: Partial<SectionFieldDraft>) => void;
  onTitleChange: (title: string) => void;
  onAddField: () => void;
  onFieldChange: (fieldId: string, patch: Partial<CustomSectionField>) => void;
  onDeleteField: (fieldId: string) => void;
  onDeleteSection: () => void;
};

function CustomSectionEditor({
  section,
  draft,
  onDraftChange,
  onTitleChange,
  onAddField,
  onFieldChange,
  onDeleteField,
  onDeleteSection,
}: CustomSectionEditorProps) {
  return (
    <View style={styles.subCard}>
      <View style={styles.customFieldRow}>
        <View style={styles.flex}>
          <Input value={section.title} onChangeText={onTitleChange} placeholder="Section name" />
        </View>
        <Pressable
          onPress={onDeleteSection}
          hitSlop={8}
          style={styles.trashButton}
          accessibilityRole="button"
          accessibilityLabel={`Delete ${section.title} section`}>
          <Ionicons name="trash-outline" size={20} color={Colors.danger} />
        </Pressable>
      </View>

      {section.fields.length === 0 ? (
        <Text style={styles.emptyText}>No fields in this section yet.</Text>
      ) : (
        section.fields.map((field) => (
          <View key={field.id} style={styles.customFieldRow}>
            <View style={styles.flex}>
              <Input
                value={field.label}
                onChangeText={(text) => onFieldChange(field.id, { label: text })}
                placeholder="Field label"
              />
              <View style={styles.gapXs} />
              <Input
                value={field.value}
                onChangeText={(text) => onFieldChange(field.id, { value: text })}
                placeholder="Value"
              />
            </View>
            <Pressable
              onPress={() => onDeleteField(field.id)}
              hitSlop={8}
              style={styles.trashButton}
              accessibilityRole="button"
              accessibilityLabel={`Delete ${field.label} field`}>
              <Ionicons name="trash-outline" size={20} color={Colors.danger} />
            </Pressable>
          </View>
        ))
      )}

      <View style={styles.addFieldBlock}>
        <Input
          value={draft.label}
          onChangeText={(text) => onDraftChange({ label: text })}
          placeholder="New field label"
        />
        <Input
          value={draft.value}
          onChangeText={(text) => onDraftChange({ value: text })}
          placeholder="Value"
        />
        <Button
          title="Add Field"
          variant="secondary"
          onPress={onAddField}
          disabled={draft.label.trim() === ''}
        />
      </View>
    </View>
  );
}

export default function EditVaultScreen() {
  const params = useLocalSearchParams<{ category?: string }>();
  const category = resolveCategory(params.category);
  const fields = fieldsForCategory(category);
  const isAdditional = category === 'additional';

  const {
    vault,
    customSections,
    setField: setVaultField,
    deleteField: deleteVaultField,
    setCustomSections,
  } = useVault();

  const [form, setForm] = useState<VaultData>(() => snapshotForm(fields, vault));
  const [initialForm] = useState<VaultData>(() => snapshotForm(fields, vault));
  const [draftSections, setDraftSections] = useState<CustomSection[]>(() =>
    cloneSections(customSections),
  );
  const [initialSections] = useState<CustomSection[]>(() => cloneSections(customSections));
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [newSectionTitle, setNewSectionTitle] = useState('');
  const [fieldDrafts, setFieldDrafts] = useState<Record<string, SectionFieldDraft>>({});
  const [allowLeave, setAllowLeave] = useState(false);

  const errors = useMemo(() => {
    const map: Partial<Record<VaultKey, string>> = {};
    for (const field of fields) {
      const error = validateFieldValue(field, form[field.key] ?? '');
      if (error) {
        map[field.key] = error;
      }
    }
    return map;
  }, [fields, form]);

  const hasErrors = Object.keys(errors).length > 0;

  const dirty = useMemo(
    () => !formsEqual(form, initialForm) || !sectionsEqual(draftSections, initialSections),
    [form, initialForm, draftSections, initialSections],
  );

  const disablePrevention = usePreventRemove(dirty && !allowLeave, ({ repeat }) => {
    Alert.alert('Discard changes?', 'You have unsaved changes. Leaving now will discard them.', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setAllowLeave(true);
          repeat();
        },
      },
    ]);
  });

  const handleChange = useCallback((key: VaultKey, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleClear = useCallback((key: VaultKey) => {
    setForm((prev) => ({ ...prev, [key]: '' }));
  }, []);

  const toggleReveal = useCallback((key: VaultKey) => {
    setRevealed((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const saveAndExit = useCallback(() => {
    setAllowLeave(true);
    disablePrevention();
    router.back();
  }, [disablePrevention]);

  const handleSave = useCallback(() => {
    if (hasErrors) {
      Alert.alert(
        'Check the highlighted fields',
        'Some values are not in the expected format. Fix them or clear the field to save.',
      );
      return;
    }

    for (const field of fields) {
      const value = (form[field.key] ?? '').trim();
      if (value === '') {
        deleteVaultField(field.key);
      } else {
        setVaultField(field.key, value);
      }
    }

    setCustomSections(cloneSections(draftSections));

    Alert.alert('Saved', 'Your Vault details were updated on this device.', [
      { text: 'OK', onPress: saveAndExit },
    ]);
  }, [
    hasErrors,
    fields,
    form,
    deleteVaultField,
    setVaultField,
    setCustomSections,
    draftSections,
    saveAndExit,
  ]);

  const addSection = useCallback(() => {
    const title = newSectionTitle.trim();
    if (title === '') {
      return;
    }
    setDraftSections((prev) => [...prev, { id: createId('section'), title, fields: [] }]);
    setNewSectionTitle('');
  }, [newSectionTitle]);

  const updateSectionTitle = useCallback((id: string, title: string) => {
    setDraftSections((prev) =>
      prev.map((section) => (section.id === id ? { ...section, title } : section)),
    );
  }, []);

  const deleteSection = useCallback((id: string, title: string) => {
    Alert.alert('Delete section?', `"${title}" and all of its fields will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => setDraftSections((prev) => prev.filter((section) => section.id !== id)),
      },
    ]);
  }, []);

  const addSectionField = useCallback(
    (sectionId: string) => {
      const draft = fieldDrafts[sectionId];
      const label = draft?.label.trim() ?? '';
      if (label === '') {
        return;
      }
      const value = draft?.value ?? '';

      setDraftSections((prev) =>
        prev.map((section) =>
          section.id === sectionId
            ? { ...section, fields: [...section.fields, { id: createId('field'), label, value }] }
            : section,
        ),
      );
      setFieldDrafts((prev) => ({ ...prev, [sectionId]: { label: '', value: '' } }));
    },
    [fieldDrafts],
  );

  const updateSectionField = useCallback(
    (sectionId: string, fieldId: string, patch: Partial<CustomSectionField>) => {
      setDraftSections((prev) =>
        prev.map((section) =>
          section.id === sectionId
            ? {
                ...section,
                fields: section.fields.map((field) =>
                  field.id === fieldId ? { ...field, ...patch } : field,
                ),
              }
            : section,
        ),
      );
    },
    [],
  );

  const deleteSectionField = useCallback((sectionId: string, fieldId: string) => {
    setDraftSections((prev) =>
      prev.map((section) =>
        section.id === sectionId
          ? { ...section, fields: section.fields.filter((field) => field.id !== fieldId) }
          : section,
      ),
    );
  }, []);

  return (
    <Screen scroll={false}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Header
          title="Edit Vault Details"
          showBack
          rightIcon="save-outline"
          rightIconLabel="Save changes"
          onRightPress={handleSave}
        />

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <Text style={styles.helperText}>
            Save partial details anytime. Fields marked optional can be left empty.
          </Text>

          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>{CATEGORY_LABELS[category]}</Text>
          </View>

          <Card>
            <View style={styles.fieldList}>
              {fields.map((field) => (
                <FieldEditor
                  key={field.key}
                  field={field}
                  value={form[field.key] ?? ''}
                  error={errors[field.key] ?? null}
                  revealed={Boolean(revealed[field.key])}
                  onChange={(value) => handleChange(field.key, value)}
                  onToggleReveal={() => toggleReveal(field.key)}
                  onClear={() => handleClear(field.key)}
                />
              ))}
            </View>
          </Card>

          {isAdditional ? (
            <Card>
              <View style={styles.fieldList}>
                <View style={styles.stackXs}>
                  <Text style={styles.sectionTitle}>Custom Sections</Text>
                  <Text style={styles.helperText}>
                    Add your own sections for schemes, certificates or anything else you track.
                  </Text>
                </View>

                {draftSections.length === 0 ? (
                  <Text style={styles.emptyText}>No custom sections yet.</Text>
                ) : (
                  draftSections.map((section) => (
                    <CustomSectionEditor
                      key={section.id}
                      section={section}
                      draft={fieldDrafts[section.id] ?? { label: '', value: '' }}
                      onDraftChange={(patch) =>
                        setFieldDrafts((prev) => ({
                          ...prev,
                          [section.id]: { ...(prev[section.id] ?? { label: '', value: '' }), ...patch },
                        }))
                      }
                      onTitleChange={(title) => updateSectionTitle(section.id, title)}
                      onAddField={() => addSectionField(section.id)}
                      onFieldChange={(fieldId, patch) =>
                        updateSectionField(section.id, fieldId, patch)
                      }
                      onDeleteField={(fieldId) => deleteSectionField(section.id, fieldId)}
                      onDeleteSection={() => deleteSection(section.id, section.title)}
                    />
                  ))
                )}

                <View style={styles.addSectionRow}>
                  <View style={styles.flex}>
                    <Input
                      value={newSectionTitle}
                      onChangeText={setNewSectionTitle}
                      placeholder="e.g. MahaDBT Scholarship"
                      returnKeyType="done"
                      onSubmitEditing={addSection}
                    />
                  </View>
                  <Button
                    title="Add Section"
                    variant="secondary"
                    onPress={addSection}
                    disabled={newSectionTitle.trim() === ''}
                    style={styles.addSectionButton}
                  />
                </View>
              </View>
            </Card>
          ) : null}

          <View style={styles.privacyStrip}>
            <Ionicons name="lock-closed-outline" size={16} color={Colors.textSecondary} />
            <Text style={styles.privacyText}>
              Encrypted locally on this device. Vault details are never sent to AI servers.
            </Text>
          </View>
        </ScrollView>

        <View style={styles.bottomBar}>
          <Button title="Save Changes" onPress={handleSave} />
          <Button title="Cancel" variant="secondary" onPress={() => router.back()} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    gap: Spacing.lg,
    paddingBottom: Spacing.lg,
  },
  helperText: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  sectionHeading: {
    marginBottom: -Spacing.sm,
  },
  sectionTitle: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  stackXs: {
    gap: Spacing.xs,
  },
  fieldList: {
    gap: Spacing.lg,
  },
  fieldGroup: {
    gap: Spacing.sm,
  },
  fieldHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  fieldLabel: {
    flexShrink: 1,
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  requiredMark: {
    color: Colors.danger,
  },
  fieldActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  actionLabel: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.primary,
  },
  clearLabel: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.danger,
  },
  requiredTag: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Colors.danger,
  },
  optionalTag: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  subCard: {
    gap: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    padding: Spacing.md,
    backgroundColor: Colors.background,
  },
  customFieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  trashButton: {
    padding: Spacing.xs,
  },
  gapXs: {
    height: Spacing.sm,
  },
  addFieldBlock: {
    gap: Spacing.sm,
  },
  addSectionRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
  },
  addSectionButton: {
    paddingHorizontal: Spacing.lg,
  },
  emptyText: {
    fontSize: FontSize.sm,
    color: Colors.textMuted,
  },
  privacyStrip: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  privacyText: {
    flex: 1,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  bottomBar: {
    gap: Spacing.sm,
    paddingTop: Spacing.md,
    backgroundColor: Colors.background,
  },
});
