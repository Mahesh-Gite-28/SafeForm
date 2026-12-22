import { Ionicons } from '@expo/vector-icons';
import { getDocumentAsync, type DocumentPickerAsset } from 'expo-document-picker';
import { File } from 'expo-file-system';
import {
  launchImageLibraryAsync,
  requestMediaLibraryPermissionsAsync,
  type ImagePickerAsset,
} from 'expo-image-picker';
import { startActivityAsync } from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Badge } from '@/components/badge';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Header } from '@/components/header';
import { Input } from '@/components/input';
import { Screen } from '@/components/screen';
import { Colors, FontSize, Radius, Spacing } from '@/constants/theme';
import {
  useDocuments,
  type DocumentCategory,
  type LocalDocument,
} from '@/features/documents/DocumentsContext';
import {
  inferMimeType,
  localFileExists,
  logDev,
} from '@/features/documents/documentFiles';

type BadgeVariant = 'success' | 'warning' | 'info' | 'neutral';
type DocumentFilter = 'all' | DocumentCategory;

const CATEGORY_ORDER: DocumentCategory[] = [
  'identity',
  'education',
  'banking',
  'photo_signature',
  'other',
];

const CATEGORY_LABELS: Record<DocumentCategory, string> = {
  identity: 'Identity',
  education: 'Education',
  banking: 'Banking',
  photo_signature: 'Photo & Signature',
  other: 'Other',
};

const CATEGORY_VARIANTS: Record<DocumentCategory, BadgeVariant> = {
  identity: 'info',
  education: 'success',
  banking: 'warning',
  photo_signature: 'neutral',
  other: 'neutral',
};

const FILTER_OPTIONS: { value: DocumentFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  ...CATEGORY_ORDER.map((value) => ({ value, label: CATEGORY_LABELS[value] })),
];

const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
const PDF_MIME = 'application/pdf';
const MISSING_FILE_MESSAGE =
  'This file is missing from your device. Delete it and add the document again.';

type PendingDocument = {
  uri: string;
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
};

/** `bytes` as a short label, e.g. `240 KB`, or `—` when unknown. */
function formatFileSize(bytes: number | undefined): string {
  if (typeof bytes !== 'number' || bytes <= 0) {
    return '—';
  }
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${Math.round(kb)} KB`;
  }
  return `${(kb / 1024).toFixed(1)} MB`;
}

/** File extension (lowercase, without the dot) or an empty string. */
function fileExtension(fileName: string): string {
  const name = fileName.toLowerCase().split('?')[0];
  return name.includes('.') ? name.split('.').pop() ?? '' : '';
}

function isImageDocument(document: LocalDocument): boolean {
  if (document.mimeType?.toLowerCase().startsWith('image/')) {
    return true;
  }
  return IMAGE_EXTENSIONS.includes(fileExtension(document.fileName));
}

function isPdfDocument(document: LocalDocument): boolean {
  return document.mimeType?.toLowerCase() === PDF_MIME || fileExtension(document.fileName) === 'pdf';
}

/** Best-effort display title from a file name (drops the extension/underscores). */
function titleFromFileName(fileName: string): string {
  const base = fileName.split('?')[0].replace(/\.[^./\\]+$/, '');
  return base.replace(/[_-]+/g, ' ').trim();
}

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

export default function DocumentsScreen() {
  const { documents, isLoading, addDocument, deleteDocument } = useDocuments();
  const [filter, setFilter] = useState<DocumentFilter>('all');
  const [pending, setPending] = useState<PendingDocument | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('other');
  const [saving, setSaving] = useState(false);
  const [viewer, setViewer] = useState<LocalDocument | null>(null);
  const [viewerExists, setViewerExists] = useState(false);

  // Re-check the previewed file each time the modal opens so a missing file is
  // shown clearly instead of a broken image.
  useEffect(() => {
    if (!viewer) {
      return;
    }

    let active = true;
    void localFileExists(viewer.uri).then((exists) => {
      if (active) {
        setViewerExists(exists);
      }
    });

    return () => {
      active = false;
    };
  }, [viewer]);

  const closeViewer = useCallback(() => {
    setViewerExists(false);
    setViewer(null);
  }, []);

  const filteredDocuments =
    filter === 'all' ? documents : documents.filter((document) => document.category === filter);

  const startPending = useCallback((picked: PendingDocument) => {
    setTitle(titleFromFileName(picked.fileName));
    setCategory('other');
    setPending(picked);
  }, []);

  const closePending = useCallback(() => {
    setPending(null);
    setTitle('');
    setCategory('other');
  }, []);

  const pickImage = useCallback(async () => {
    try {
      const permission = await requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          'Photo access needed',
          'Enable photo access for SafeForm in your device settings, then try again.',
        );
        return;
      }

      const result = await launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
      if (result.canceled || result.assets.length === 0) {
        return;
      }

      const asset: ImagePickerAsset = result.assets[0];
      const fileName = asset.fileName ?? asset.uri.split('/').pop() ?? 'document.jpg';
      startPending({
        uri: asset.uri,
        fileName,
        mimeType:
          asset.mimeType ??
          (fileName.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg'),
        sizeBytes: asset.fileSize,
      });
    } catch (error) {
      logDev('image picker failed', error);
      Alert.alert('Could not open photos', 'Something went wrong. Please try again.');
    }
  }, [startPending]);

  const pickFile = useCallback(async () => {
    try {
      const result = await getDocumentAsync({
        type: [PDF_MIME, 'image/*'],
        copyToCacheDirectory: true,
      });
      if (result.canceled || result.assets.length === 0) {
        return;
      }

      const asset: DocumentPickerAsset & { fileCopyUri?: string } = result.assets[0];
      const sourceUri =
        asset.fileCopyUri && asset.fileCopyUri.length > 0 ? asset.fileCopyUri : asset.uri;
      startPending({
        uri: sourceUri,
        fileName: asset.name,
        mimeType: asset.mimeType,
        sizeBytes: asset.size,
      });
    } catch (error) {
      logDev('document picker failed', error);
      Alert.alert('Could not open files', 'Something went wrong. Please try again.');
    }
  }, [startPending]);

  const openAddChoice = useCallback(() => {
    Alert.alert('Add Document', 'Choose how you want to add your document.', [
      { text: 'Pick Image (Gallery)', onPress: () => void pickImage() },
      { text: 'Pick File (PDF / Image)', onPress: () => void pickFile() },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }, [pickImage, pickFile]);

  const savePending = useCallback(async () => {
    if (!pending) {
      return;
    }
    const cleanTitle = title.trim() || titleFromFileName(pending.fileName) || 'Untitled document';

    setSaving(true);
    try {
      await addDocument({
        title: cleanTitle,
        category,
        fileName: pending.fileName,
        mimeType: pending.mimeType,
        sizeBytes: pending.sizeBytes,
        sourceUri: pending.uri,
      });
      setFilter('all');
      closePending();
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : 'This document could not be saved. Please try again.';
      Alert.alert('Could not save document', message);
    } finally {
      setSaving(false);
    }
  }, [pending, title, category, addDocument, closePending]);

  const openExternally = useCallback(async (document: LocalDocument) => {
    if (!(await localFileExists(document.uri))) {
      Alert.alert('File not available', MISSING_FILE_MESSAGE);
      return;
    }

    const mimeType = inferMimeType(document.fileName, document.mimeType);

    // 1. Share sheet (opens the file in another app / "Save to Files").
    try {
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(document.uri, {
          mimeType,
          dialogTitle: document.title,
        });
        return;
      }
    } catch (error) {
      logDev('Sharing.shareAsync failed, trying Android intent', error);
    }

    // 2. Android: hand the content URI to a viewer via a VIEW intent.
    if (Platform.OS === 'android') {
      try {
        const contentUri = new File(document.uri).contentUri;
        await startActivityAsync('android.intent.action.VIEW', {
          data: contentUri,
          flags: 1,
          type: mimeType,
        });
        return;
      } catch (error) {
        logDev('Android VIEW intent failed, falling back to Linking', error);
      }
    }

    // 3. Last resort: let the OS resolve the file URI itself.
    try {
      await Linking.openURL(document.uri);
      return;
    } catch (error) {
      logDev('Linking.openURL failed', error);
    }

    Alert.alert(
      'No app available',
      'No app on your device can open this file. Install a PDF or document viewer, then try again.',
    );
  }, []);

  const handleOpen = useCallback(
    async (document: LocalDocument) => {
      if (!(await localFileExists(document.uri))) {
        Alert.alert('File not available', MISSING_FILE_MESSAGE);
        return;
      }

      if (isImageDocument(document)) {
        setViewerExists(true);
        setViewer(document);
        return;
      }

      await openExternally(document);
    },
    [openExternally],
  );

  const confirmDelete = useCallback(
    (document: LocalDocument) => {
      Alert.alert('Delete this document?', `"${document.title}" will be removed from your device.`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => deleteDocument(document.id),
        },
      ]);
    },
    [deleteDocument],
  );

  return (
    <Screen>
      <Header title="Documents" subtitle="Stored locally on your device — never uploaded" />

      <Card>
        <View style={styles.stack}>
          <Text style={styles.cardTitle}>Quick Upload</Text>
          <Text style={styles.cardBody}>
            Add marksheets, ID cards, photos and signatures so they are ready when a form needs them.
          </Text>
          <Button title="+ Add Document" onPress={openAddChoice} />
        </View>
      </Card>

      {documents.length > 0 ? (
        <View style={styles.chipRow}>
          {FILTER_OPTIONS.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={filter === option.value}
              onPress={() => setFilter(option.value)}
            />
          ))}
        </View>
      ) : null}

      {isLoading ? (
        <Card>
          <View style={styles.emptyState}>
            <ActivityIndicator color={Colors.primary} />
            <Text style={styles.cardBody}>Loading your documents…</Text>
          </View>
        </Card>
      ) : filteredDocuments.length === 0 ? (
        <Card>
          <View style={styles.emptyState}>
            <Ionicons name="folder-open-outline" size={28} color={Colors.textMuted} />
            <Text style={styles.emptyTitle}>
              {documents.length === 0 ? 'No documents yet' : 'No documents in this category'}
            </Text>
            <Text style={styles.cardBody}>
              {documents.length === 0
                ? 'Add your ID cards, marksheets and photos so you can find them instantly later.'
                : 'Try another category, or add a new document.'}
            </Text>
            {documents.length === 0 ? (
              <Button title="Add Document" onPress={openAddChoice} />
            ) : (
              <Button title="Show All" variant="secondary" onPress={() => setFilter('all')} />
            )}
          </View>
        </Card>
      ) : (
        filteredDocuments.map((document) => (
          <Card key={document.id}>
            <Pressable
              onPress={() => {
                void handleOpen(document);
              }}
              style={styles.tapArea}
              accessibilityRole="button"
              accessibilityLabel={`Open ${document.title}`}>
              <View style={styles.docRow}>
                <View style={styles.thumbBox}>
                  {isImageDocument(document) ? (
                    <Image
                      source={{ uri: document.uri }}
                      style={styles.thumbImage}
                      resizeMode="cover"
                    />
                  ) : (
                    <Ionicons
                      name={isPdfDocument(document) ? 'document-text-outline' : 'document-outline'}
                      size={26}
                      color={Colors.textSecondary}
                    />
                  )}
                </View>

                <View style={styles.docInfo}>
                  <View style={styles.docTopRow}>
                    <Text style={styles.docTitle}>{document.title}</Text>
                    <Badge
                      label={CATEGORY_LABELS[document.category]}
                      variant={CATEGORY_VARIANTS[document.category]}
                    />
                  </View>
                  <Text style={styles.docMeta} numberOfLines={1}>
                    {document.fileName}
                  </Text>
                  <Text style={styles.docMeta}>
                    {formatFileSize(document.sizeBytes)} • Added {document.addedAt}
                  </Text>
                </View>
              </View>
            </Pressable>

            <View style={styles.actionsRow}>
              <Pressable
                onPress={() => {
                  void handleOpen(document);
                }}
                hitSlop={8}
                style={styles.viewButton}
                accessibilityRole="button"
                accessibilityLabel={`View or open ${document.title}`}>
                <Ionicons name="eye-outline" size={18} color={Colors.primary} />
                <Text style={styles.viewLabel}>View / Open</Text>
              </Pressable>

              <Pressable
                onPress={() => confirmDelete(document)}
                hitSlop={8}
                style={styles.deleteButton}
                accessibilityRole="button"
                accessibilityLabel={`Delete ${document.title}`}>
                <Ionicons name="trash-outline" size={18} color={Colors.danger} />
                <Text style={styles.deleteLabel}>Delete</Text>
              </Pressable>
            </View>
          </Card>
        ))
      )}

      <Modal
        visible={pending !== null}
        transparent
        animationType="slide"
        onRequestClose={closePending}
        statusBarTranslucent>
        <KeyboardAvoidingView
          style={styles.modalRoot}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <Pressable
            style={styles.backdrop}
            onPress={closePending}
            accessibilityRole="button"
            accessibilityLabel="Close"
          />
          <View style={styles.sheet}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <View style={styles.sheetContent}>
                <Text style={styles.sheetTitle}>Add Document</Text>
                <Text style={styles.cardBody} numberOfLines={1}>
                  {pending?.fileName}
                </Text>

                <Input
                  label="Title"
                  value={title}
                  onChangeText={setTitle}
                  placeholder="e.g. 10th Marksheet"
                  requirement="required"
                  autoCapitalize="words"
                />

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Category</Text>
                  <View style={styles.chipRow}>
                    {CATEGORY_ORDER.map((value) => (
                      <Chip
                        key={value}
                        label={CATEGORY_LABELS[value]}
                        selected={category === value}
                        onPress={() => setCategory(value)}
                      />
                    ))}
                  </View>
                </View>

                <View style={styles.sheetActions}>
                  <Button
                    title="Cancel"
                    variant="secondary"
                    onPress={closePending}
                    disabled={saving}
                    style={styles.flex}
                  />
                  <Button
                    title="Save"
                    onPress={() => void savePending()}
                    loading={saving}
                    disabled={title.trim().length === 0}
                    style={styles.flex}
                  />
                </View>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={viewer !== null}
        transparent
        animationType="fade"
        onRequestClose={closeViewer}
        statusBarTranslucent>
        <View style={styles.viewerRoot}>
          <View style={styles.viewerHeader}>
            <Text style={styles.viewerTitle} numberOfLines={1}>
              {viewer?.title}
            </Text>
            <Pressable
              onPress={closeViewer}
              hitSlop={8}
              style={styles.viewerClose}
              accessibilityRole="button"
              accessibilityLabel="Close preview">
              <Ionicons name="close" size={22} color={Colors.white} />
            </Pressable>
          </View>

          <View style={styles.viewerBody}>
            {viewer && viewerExists ? (
              <Image source={{ uri: viewer.uri }} style={styles.viewerImage} resizeMode="contain" />
            ) : (
              <View style={styles.viewerMissing}>
                <Ionicons name="alert-circle-outline" size={28} color={Colors.white} />
                <Text style={styles.viewerMissingText}>{MISSING_FILE_MESSAGE}</Text>
              </View>
            )}
          </View>

          {viewer ? (
            <View style={styles.viewerFooter}>
              <View style={styles.viewerMetaRow}>
                <Badge
                  label={CATEGORY_LABELS[viewer.category]}
                  variant={CATEGORY_VARIANTS[viewer.category]}
                />
                <Text style={styles.viewerMeta}>{formatFileSize(viewer.sizeBytes)}</Text>
              </View>
              <Button
                title="Share / Open Externally"
                onPress={() => {
                  void openExternally(viewer);
                }}
              />
            </View>
          ) : null}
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
  tapArea: {
    flexDirection: 'row',
  },
  docRow: {
    flex: 1,
    flexDirection: 'row',
    gap: Spacing.md,
  },
  thumbBox: {
    width: 56,
    height: 56,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  docInfo: {
    flex: 1,
    gap: Spacing.xs,
  },
  docTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  docTitle: {
    flex: 1,
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  docMeta: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  viewButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  viewLabel: {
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
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(17, 24, 39, 0.4)',
  },
  sheet: {
    backgroundColor: Colors.card,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    padding: Spacing.lg,
    maxHeight: '85%',
  },
  sheetContent: {
    gap: Spacing.lg,
  },
  sheetTitle: {
    fontSize: FontSize.xl,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  fieldGroup: {
    gap: Spacing.sm,
  },
  fieldLabel: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  sheetActions: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  viewerRoot: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.96)',
  },
  viewerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xxl,
    paddingBottom: Spacing.md,
  },
  viewerTitle: {
    flex: 1,
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.white,
  },
  viewerClose: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  viewerBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  viewerImage: {
    width: '100%',
    height: '100%',
  },
  viewerMissing: {
    alignItems: 'center',
    gap: Spacing.sm,
  },
  viewerMissingText: {
    fontSize: FontSize.sm,
    color: Colors.white,
    textAlign: 'center',
  },
  viewerFooter: {
    gap: Spacing.md,
    padding: Spacing.lg,
  },
  viewerMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  viewerMeta: {
    fontSize: FontSize.sm,
    color: Colors.white,
  },
});
