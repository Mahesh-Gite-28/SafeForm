import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  View,
  type SectionListData,
} from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Header } from '@/components/header';
import { Screen } from '@/components/screen';
import { Colors, FontSize, Radius, Spacing } from '@/constants/theme';
import { VAULT_REGISTRY } from '@/constants/vaultRegistry';
import { useAnalysis } from '@/features/analysis/AnalysisContext';
import { useHistory } from '@/features/history/HistoryContext';
import { useVault } from '@/features/vault/VaultContext';
import type { FormAnalysis, MergedField, SupportingDocument, SupportingDocumentStatus } from '@/types';
import { mergeVaultWithForm } from '@/utils/mergeVaultWithForm';

const LOW_CONFIDENCE_THRESHOLD = 0.7;

/** A single SectionList section: title + its fields, in original order. */
type GuideSection = {
  title: string;
  data: MergedField[];
};

type VaultPickerOption = {
  id: string;
  group: string;
  label: string;
  value: string;
};

const LANGUAGE_LABELS: Record<string, string> = {
  en: 'English',
  hi: 'Hindi',
  mr: 'Marathi',
};

const FIELD_TYPE_LABELS: Record<string, string> = {
  text: 'Text',
  date: 'Date',
  number: 'Number',
  phone: 'Phone',
  email: 'Email',
  checkbox: 'Checkbox',
  radio: 'Radio',
  signature: 'Signature',
  photo: 'Photograph',
  thumb_impression: 'Thumb impression',
  table: 'Table',
  other: 'Other',
};

const PHYSICAL_ACTION_TYPES = new Set(['signature', 'photo', 'thumb_impression']);

const DOC_STATUS_LABELS: Record<SupportingDocumentStatus, string> = {
  required: 'Required',
  conditional: 'Conditional',
  not_specified: 'Not specified',
};

const DOC_STATUS_VARIANTS: Record<
  SupportingDocumentStatus,
  'success' | 'warning' | 'info' | 'neutral'
> = {
  required: 'warning',
  conditional: 'info',
  not_specified: 'neutral',
};

type BadgeVariant = 'success' | 'warning' | 'info' | 'neutral';

function isLowConfidence(field: MergedField): boolean {
  return field.confidence !== null && field.confidence < LOW_CONFIDENCE_THRESHOLD;
}

/**
 * Pick the display badge for a merged field following AGENTS.MD Section 11.
 */
function getFieldVariant(
  field: MergedField,
  confirmedLowConfidence: boolean,
  manualPick: VaultPickerOption | undefined,
): { label: string; variant: BadgeVariant } {
  if (field.source === 'office') {
    return { label: 'केवल कार्यालय उपयोग के लिए', variant: 'neutral' };
  }
  if (field.source === 'leave_blank') {
    return { label: 'खाली छोड़ें', variant: 'warning' };
  }
  if (manualPick) {
    return { label: 'Selected from Vault', variant: 'success' };
  }
  if (field.source === 'vault' && field.available) {
    if (isLowConfidence(field) && !confirmedLowConfidence) {
      return { label: 'Please check', variant: 'warning' };
    }
    return { label: 'Vault से उपलब्ध', variant: 'success' };
  }
  if (PHYSICAL_ACTION_TYPES.has(field.field_type)) {
    return { label: 'महत्वपूर्ण निर्देश', variant: 'info' };
  }
  return { label: 'खुद भरें', variant: 'warning' };
}

export default function GuideScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const savedId = Array.isArray(params.id) ? params.id[0] : params.id;

  const { analysis: currentAnalysis } = useAnalysis();
  const { loadAnalysisById } = useHistory();
  const { vault, customFields, customSections } = useVault();

  const [savedState, setSavedState] = useState<{
    id: string;
    analysis: FormAnalysis | null;
  } | null>(null);

  // Load saved analysis when opened via `/guide?id=...`.
  useEffect(() => {
    if (!savedId) {
      return;
    }

    let active = true;
    loadAnalysisById(savedId)
      .then((loaded) => {
        if (active) {
          setSavedState({ id: savedId, analysis: loaded });
        }
      })
      .catch(() => {
        if (active) {
          setSavedState({ id: savedId, analysis: null });
        }
      });

    return () => {
      active = false;
    };
  }, [savedId, loadAnalysisById]);

  const isLoadingSaved = Boolean(savedId && (!savedState || savedState.id !== savedId));
  const analysis = savedId
    ? savedState && savedState.id === savedId
      ? savedState.analysis
      : null
    : currentAnalysis;

  // Per-guide local UI state, automatically scoped to the active `analysis` object
  // so switching forms never leaks previous overrides and requires no reset effect.
  const [overrideState, setOverrideState] = useState<{
    forAnalysis: FormAnalysis | null;
    confirmedFieldIds: Record<string, boolean>;
    manualPicks: Record<string, VaultPickerOption>;
    pickerFieldId: string | null;
  }>({
    forAnalysis: null,
    confirmedFieldIds: {},
    manualPicks: {},
    pickerFieldId: null,
  });

  const confirmedFieldIds =
    overrideState.forAnalysis === analysis ? overrideState.confirmedFieldIds : {};
  const manualPicks =
    overrideState.forAnalysis === analysis ? overrideState.manualPicks : {};
  const pickerFieldId =
    overrideState.forAnalysis === analysis ? overrideState.pickerFieldId : null;

  // Merge the real analysis with the local in-memory Vault strictly on device.
  const guide = useMemo(
    () => (analysis ? mergeVaultWithForm(analysis, vault) : null),
    [analysis, vault],
  );

  const sections = useMemo<GuideSection[]>(
    () =>
      guide
        ? guide.sections.map((section) => ({ title: section.section_title, data: section.fields }))
        : [],
    [guide],
  );

  // All non-empty local Vault values available for manual "Fill from Vault" picks.
  const vaultOptions = useMemo<VaultPickerOption[]>(() => {
    const options: VaultPickerOption[] = [];

    for (const def of VAULT_REGISTRY) {
      const value = vault[def.key];
      if (value !== undefined && value.trim() !== '') {
        options.push({
          id: `vault:${def.key}`,
          group: 'Saved Vault',
          label: def.label,
          value,
        });
      }
    }

    for (const field of customFields) {
      if (field.value.trim() !== '') {
        options.push({
          id: `custom:${field.id}`,
          group: 'Custom Fields',
          label: field.label,
          value: field.value,
        });
      }
    }

    for (const section of customSections) {
      for (const field of section.fields) {
        if (field.value.trim() !== '') {
          options.push({
            id: `section:${section.id}:${field.id}`,
            group: section.title || 'Custom Section',
            label: field.label,
            value: field.value,
          });
        }
      }
    }

    return options;
  }, [vault, customFields, customSections]);

  const handleToggleLowConfidence = useCallback(
    (fieldId: string) => {
      setOverrideState((prev) => {
        const base =
          prev.forAnalysis === analysis
            ? prev
            : { forAnalysis: analysis, confirmedFieldIds: {}, manualPicks: {}, pickerFieldId: null };
        return {
          ...base,
          confirmedFieldIds: {
            ...base.confirmedFieldIds,
            [fieldId]: !base.confirmedFieldIds[fieldId],
          },
        };
      });
    },
    [analysis],
  );

  const handleOpenPicker = useCallback(
    (fieldId: string) => {
      setOverrideState((prev) => {
        const base =
          prev.forAnalysis === analysis
            ? prev
            : { forAnalysis: analysis, confirmedFieldIds: {}, manualPicks: {}, pickerFieldId: null };
        return { ...base, pickerFieldId: fieldId };
      });
    },
    [analysis],
  );

  const handleClosePicker = useCallback(() => {
    setOverrideState((prev) =>
      prev.forAnalysis === analysis ? { ...prev, pickerFieldId: null } : prev,
    );
  }, [analysis]);

  const handleSelectOption = useCallback(
    (option: VaultPickerOption) => {
      setOverrideState((prev) => {
        if (prev.forAnalysis !== analysis || !prev.pickerFieldId) {
          return prev;
        }
        return {
          ...prev,
          manualPicks: { ...prev.manualPicks, [prev.pickerFieldId]: option },
          pickerFieldId: null,
        };
      });
    },
    [analysis],
  );

  const handleClearManualPick = useCallback(
    (fieldId: string) => {
      setOverrideState((prev) => {
        if (prev.forAnalysis !== analysis) {
          return prev;
        }
        const nextPicks = { ...prev.manualPicks };
        delete nextPicks[fieldId];
        return { ...prev, manualPicks: nextPicks };
      });
    },
    [analysis],
  );

  if (isLoadingSaved) {
    return (
      <Screen>
        <Header title="Form Filling Guide" showBack />
        <Card style={styles.emptyCard}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.emptyText}>Loading saved guide…</Text>
        </Card>
      </Screen>
    );
  }

  if (!guide) {
    return (
      <Screen>
        <Header title="Form Filling Guide" showBack />
        <Card style={styles.emptyCard}>
          <Ionicons name="document-text-outline" size={40} color={Colors.textMuted} />
          <Text style={styles.emptyTitle}>
            {savedId ? 'Saved guide not found' : 'No form analysis yet'}
          </Text>
          <Text style={styles.emptyText}>
            {savedId
              ? 'This saved analysis may have been deleted or could not be read from this device.'
              : 'Upload a blank physical form and run analysis to see your personalized, section-wise filling guide here.'}
          </Text>
          <Button title="Upload Form" onPress={() => router.replace('/upload')} />
        </Card>
      </Screen>
    );
  }

  const languageLabel = LANGUAGE_LABELS[guide.language] ?? guide.language;
  const pageLabel = `${guide.page_count} ${guide.page_count === 1 ? 'page' : 'pages'}`;

  return (
    <Screen scroll={false} contentStyle={styles.screenContent}>
      <View style={styles.appBar}>
        <Header title="Form Filling Guide" showBack />
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(item) => item.field_id}
        renderItem={({ item }) => (
          <FieldCard
            field={item}
            confirmedLowConfidence={Boolean(confirmedFieldIds[item.field_id])}
            manualPick={manualPicks[item.field_id]}
            onToggleLowConfidence={handleToggleLowConfidence}
            onOpenPicker={handleOpenPicker}
            onClearManualPick={handleClearManualPick}
          />
        )}
        renderSectionHeader={({ section }) => <SectionHeader section={section} />}
        ListHeaderComponent={
          <GuideHeader
            title={guide.form_title}
            meta={`${pageLabel} • ${languageLabel}`}
            warnings={guide.warnings}
          />
        }
        ListFooterComponent={<DocumentsToAttach documents={guide.supporting_documents} />}
        contentContainerStyle={styles.listContent}
        stickySectionHeadersEnabled={false}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      />

      <Modal
        visible={pickerFieldId !== null}
        transparent
        animationType="slide"
        onRequestClose={handleClosePicker}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Fill from Vault</Text>
              <Pressable
                onPress={handleClosePicker}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Close Vault picker">
                <Ionicons name="close" size={22} color={Colors.textSecondary} />
              </Pressable>
            </View>
            <Text style={styles.modalSubtitle}>
              Select a saved value locally. This choice stays on your device.
            </Text>

            {vaultOptions.length === 0 ? (
              <View style={styles.modalEmpty}>
                <Text style={styles.emptyText}>
                  No saved Vault values are available yet. Add details in My Vault first.
                </Text>
              </View>
            ) : (
              <ScrollView style={styles.modalList} showsVerticalScrollIndicator={false}>
                {vaultOptions.map((option) => (
                  <Pressable
                    key={option.id}
                    onPress={() => handleSelectOption(option)}
                    style={({ pressed }) => [
                      styles.pickerRow,
                      pressed && styles.pickerRowPressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`Use ${option.label}`}>
                    <View style={styles.pickerRowText}>
                      <Text style={styles.pickerGroup}>{option.group}</Text>
                      <Text style={styles.pickerLabel}>{option.label}</Text>
                      <Text style={styles.pickerValue} numberOfLines={2}>
                        {option.value}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

function GuideHeader({
  title,
  meta,
  warnings,
}: {
  title: string;
  meta: string;
  warnings: string[];
}) {
  return (
    <View style={styles.guideHeader}>
      <Text style={styles.formTitle}>{title}</Text>
      <Text style={styles.formMeta}>{meta}</Text>

      {warnings.length > 0 ? (
        <View style={styles.warningCard}>
          <View style={styles.warningTop}>
            <Ionicons name="alert-circle-outline" size={20} color={Colors.warning} />
            <Text style={styles.warningTitle}>ध्यान दें</Text>
          </View>
          {warnings.map((warning, index) => (
            <Text key={`${index}-${warning}`} style={styles.warningText}>
              {warning}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function SectionHeader({ section }: { section: SectionListData<MergedField, GuideSection> }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{section.title}</Text>
    </View>
  );
}

const FieldCard = memo(function FieldCard({
  field,
  confirmedLowConfidence,
  manualPick,
  onToggleLowConfidence,
  onOpenPicker,
  onClearManualPick,
}: {
  field: MergedField;
  confirmedLowConfidence: boolean;
  manualPick: VaultPickerOption | undefined;
  onToggleLowConfidence: (fieldId: string) => void;
  onOpenPicker: (fieldId: string) => void;
  onClearManualPick: (fieldId: string) => void;
}) {
  const variant = getFieldVariant(field, confirmedLowConfidence, manualPick);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const lowConfidence = isLowConfidence(field);
  const hasAutoVaultMatch = field.source === 'vault' && field.available && field.value !== null;
  const needsConfirmation = hasAutoVaultMatch && lowConfidence && !confirmedLowConfidence;

  const displayedValue = manualPick
    ? manualPick.value
    : hasAutoVaultMatch && !needsConfirmation
      ? field.value
      : null;

  const canFillManually =
    field.source !== 'office' &&
    field.source !== 'leave_blank' &&
    field.vault_key === null &&
    !PHYSICAL_ACTION_TYPES.has(field.field_type);

  const handleCopy = useCallback(async () => {
    if (!displayedValue) {
      return;
    }
    await Clipboard.setStringAsync(displayedValue);
    setCopied(true);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => setCopied(false), 1600);
  }, [displayedValue]);

  const fieldTypeLabel = FIELD_TYPE_LABELS[field.field_type] ?? field.field_type;
  const metaParts: string[] = [fieldTypeLabel, `Page ${field.page_number}`];
  if (field.required === true) {
    metaParts.push('Required');
  } else if (field.required === false) {
    metaParts.push('Optional');
  }

  return (
    <Card style={styles.fieldCard}>
      <Text style={styles.fieldLabel}>{field.label}</Text>
      <Text style={styles.fieldMeta}>{metaParts.join(' • ')}</Text>

      <View style={styles.badgeRow}>
        <Badge label={variant.label} variant={variant.variant} />
        {lowConfidence && !hasAutoVaultMatch && field.source !== 'office' && field.source !== 'leave_blank' ? (
          <Badge label="Please check" variant="warning" />
        ) : null}
      </View>

      {needsConfirmation ? (
        <View style={styles.confirmBox}>
          <Text style={styles.confirmText}>
            Low confidence match — verify this field on the paper form before using your saved
            Vault value.
          </Text>
          <Pressable
            onPress={() => onToggleLowConfidence(field.field_id)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`Use Vault value for ${field.label}`}
            style={({ pressed }) => [styles.inlineAction, pressed && styles.copyButtonPressed]}>
            <Ionicons name="eye-outline" size={16} color={Colors.primary} />
            <Text style={styles.inlineActionLabel}>Use Vault value</Text>
          </Pressable>
        </View>
      ) : null}

      {displayedValue !== null ? (
        <View style={styles.valueBlock}>
          <View style={styles.valueRow}>
            <View style={styles.valueBox}>
              <Text style={styles.valueText}>{displayedValue}</Text>
            </View>
            <Pressable
              onPress={() => {
                void handleCopy();
              }}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={`Copy value for ${field.label}`}
              style={({ pressed }) => [
                styles.copyButton,
                copied && styles.copyButtonDone,
                pressed && styles.copyButtonPressed,
              ]}>
              <Ionicons
                name={copied ? 'checkmark' : 'copy-outline'}
                size={16}
                color={copied ? Colors.success : Colors.primary}
              />
              <Text style={[styles.copyLabel, copied && styles.copyLabelDone]}>
                {copied ? 'Copied' : 'Copy'}
              </Text>
            </Pressable>
          </View>
          {manualPick ? (
            <View style={styles.manualMetaRow}>
              <Text style={styles.manualSourceText}>From: {manualPick.label}</Text>
              <Pressable
                onPress={() => onClearManualPick(field.field_id)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`Clear selected value for ${field.label}`}>
                <Text style={styles.clearActionLabel}>Clear</Text>
              </Pressable>
            </View>
          ) : hasAutoVaultMatch && lowConfidence && confirmedLowConfidence ? (
            <Pressable
              onPress={() => onToggleLowConfidence(field.field_id)}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={`Hide Vault value for ${field.label}`}>
              <Text style={styles.clearActionLabel}>Hide Vault value</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {field.explanation ? <Text style={styles.explanation}>{field.explanation}</Text> : null}

      {field.format_hint ? (
        <Text style={styles.formatHint}>Format: {field.format_hint}</Text>
      ) : null}

      {field.checkbox_options.length > 0 ? (
        <View style={styles.optionsBlock}>
          <Text style={styles.optionsLabel}>Options on the form</Text>
          <View style={styles.optionsRow}>
            {field.checkbox_options.map((option, index) => (
              <View key={`${index}-${option}`} style={styles.optionChip}>
                <Text style={styles.optionText}>{option}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {canFillManually ? (
        <Pressable
          onPress={() => onOpenPicker(field.field_id)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`Fill ${field.label} from Vault`}
          style={({ pressed }) => [styles.inlineAction, pressed && styles.copyButtonPressed]}>
          <Ionicons name="wallet-outline" size={16} color={Colors.primary} />
          <Text style={styles.inlineActionLabel}>
            {manualPick ? 'Change Vault value' : 'Fill from Vault'}
          </Text>
        </Pressable>
      ) : null}
    </Card>
  );
});

function DocumentsToAttach({ documents }: { documents: SupportingDocument[] }) {
  return (
    <View style={styles.documentsBlock}>
      <Text style={styles.documentsTitle}>Documents to Attach</Text>

      {documents.length === 0 ? (
        <Card>
          <Text style={styles.docReason}>
            No specific document attachment is mentioned in the analyzed form.
          </Text>
        </Card>
      ) : (
        documents.map((document) => (
          <Card key={document.document_id} style={styles.docCard}>
            <Text style={styles.docName}>{document.document_name}</Text>
            <Badge
              label={DOC_STATUS_LABELS[document.status]}
              variant={DOC_STATUS_VARIANTS[document.status]}
            />

            {document.submission_type || document.source_page !== null ? (
              <View style={styles.docMetaRow}>
                {document.submission_type ? (
                  <Text style={styles.docMeta}>
                    {document.submission_type.charAt(0).toUpperCase() +
                      document.submission_type.slice(1)}
                  </Text>
                ) : null}
                {document.submission_type && document.source_page !== null ? (
                  <Text style={styles.docMetaDivider}>•</Text>
                ) : null}
                {document.source_page !== null ? (
                  <Text style={styles.docMeta}>Source page {document.source_page}</Text>
                ) : null}
              </View>
            ) : null}

            <Text style={styles.docReason}>{document.reason}</Text>
          </Card>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screenContent: {
    padding: 0,
    gap: 0,
  },
  appBar: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  listContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xxl,
  },
  emptyCard: {
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.xl,
  },
  emptyTitle: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  emptyText: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 22,
    textAlign: 'center',
  },
  guideHeader: {
    gap: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  formTitle: {
    fontSize: FontSize.xl,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  formMeta: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  warningCard: {
    marginTop: Spacing.sm,
    backgroundColor: Colors.warningSoft,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.warning,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  warningTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  warningTitle: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.warning,
  },
  warningText: {
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
    lineHeight: 22,
  },
  sectionHeader: {
    marginTop: Spacing.lg,
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.primary,
  },
  fieldCard: {
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  fieldLabel: {
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  fieldMeta: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  confirmBox: {
    backgroundColor: Colors.warningSoft,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  confirmText: {
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
    lineHeight: 20,
  },
  valueBlock: {
    gap: Spacing.xs,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: Spacing.sm,
  },
  valueBox: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: Colors.successSoft,
    borderRadius: Radius.md,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  valueText: {
    fontSize: FontSize.md,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  copyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.primary,
    backgroundColor: Colors.card,
  },
  copyButtonDone: {
    borderColor: Colors.success,
  },
  copyButtonPressed: {
    opacity: 0.85,
  },
  copyLabel: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.primary,
  },
  copyLabelDone: {
    color: Colors.success,
  },
  manualMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  manualSourceText: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    flexShrink: 1,
  },
  clearActionLabel: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Colors.danger,
  },
  inlineAction: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.xs,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.primary,
    backgroundColor: Colors.card,
  },
  inlineActionLabel: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.primary,
  },
  explanation: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 22,
  },
  formatHint: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  optionsBlock: {
    gap: Spacing.sm,
  },
  optionsLabel: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  optionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  optionChip: {
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    borderRadius: Radius.pill,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
  },
  optionText: {
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
  },
  documentsBlock: {
    marginTop: Spacing.lg,
    gap: Spacing.md,
  },
  documentsTitle: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  docCard: {
    gap: Spacing.sm,
  },
  docName: {
    fontSize: FontSize.md,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  docMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  docMeta: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  docMetaDivider: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  docReason: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 22,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  modalSheet: {
    maxHeight: '75%',
    backgroundColor: Colors.card,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  modalSubtitle: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
  },
  modalEmpty: {
    paddingVertical: Spacing.xl,
  },
  modalList: {
    marginTop: Spacing.sm,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  pickerRowPressed: {
    opacity: 0.75,
  },
  pickerRowText: {
    flex: 1,
    gap: 2,
  },
  pickerGroup: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  pickerLabel: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  pickerValue: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
});
