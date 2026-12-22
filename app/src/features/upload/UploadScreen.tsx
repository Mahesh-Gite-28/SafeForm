import { Ionicons } from '@expo/vector-icons';
import {
  getPendingResultAsync,
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
  requestMediaLibraryPermissionsAsync,
  type ImagePickerAsset,
} from 'expo-image-picker';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Header } from '@/components/header';
import { Screen } from '@/components/screen';
import { Colors, FontSize, Radius, Spacing } from '@/constants/theme';
import {
  MAX_FILE_SIZE,
  MAX_PAGES,
  useUpload,
  type UploadLanguage,
  type UploadPage,
} from '@/features/upload/UploadContext';

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];
const ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png'];

const LANGUAGE_OPTIONS: { value: UploadLanguage; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'Hindi' },
  { value: 'mr', label: 'Marathi' },
];

type Notice = {
  variant: 'error' | 'info';
  text: string;
};

let pageIdCounter = 0;

function createPageId(): string {
  pageIdCounter += 1;
  return `page-${Date.now()}-${pageIdCounter}`;
}

function isSupportedAsset(asset: ImagePickerAsset): boolean {
  const mimeType = asset.mimeType?.toLowerCase();
  if (mimeType && ALLOWED_MIME_TYPES.includes(mimeType)) {
    return true;
  }

  const name = (asset.fileName ?? asset.uri).toLowerCase().split('?')[0];
  const extension = name.includes('.') ? name.split('.').pop() ?? '' : '';
  return ALLOWED_EXTENSIONS.includes(extension);
}

function toUploadPage(asset: ImagePickerAsset): UploadPage {
  const fileName = asset.fileName ?? asset.uri.split('/').pop() ?? 'page.jpg';
  const mimeType =
    asset.mimeType ?? (fileName.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');

  return {
    id: createPageId(),
    uri: asset.uri,
    fileName,
    mimeType,
    fileSize: asset.fileSize ?? 0,
  };
}

function pluralize(count: number, singular: string): string {
  return `${count} ${singular}${count === 1 ? '' : 's'}`;
}

export default function UploadScreen() {
  const { pages, language, addPages, removePage, movePageUp, movePageDown, setLanguage } =
    useUpload();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [languageOpen, setLanguageOpen] = useState(false);
  const mountedRef = useRef(true);

  const selectedLanguageLabel =
    LANGUAGE_OPTIONS.find((option) => option.value === language)?.label ?? 'English';

  const notify = useCallback((next: Notice | null) => {
    if (mountedRef.current) {
      setNotice(next);
    }
  }, []);

  const handleAssets = useCallback(
    (assets: ImagePickerAsset[]) => {
      if (assets.length === 0) {
        return;
      }

      const remaining = Math.max(0, MAX_PAGES - pages.length);
      const accepted: UploadPage[] = [];
      let oversize = 0;
      let unsupported = 0;

      for (const asset of assets) {
        if (accepted.length >= remaining) {
          break;
        }
        if (typeof asset.fileSize === 'number' && asset.fileSize > MAX_FILE_SIZE) {
          oversize += 1;
          continue;
        }
        if (!isSupportedAsset(asset)) {
          unsupported += 1;
          continue;
        }
        accepted.push(toUploadPage(asset));
      }

      if (accepted.length > 0) {
        addPages(accepted);
      }

      const droppedForLimit = assets.length - accepted.length - oversize - unsupported;
      const problems: string[] = [];
      if (oversize > 0) {
        problems.push(`${pluralize(oversize, 'photo')} skipped — larger than 8 MB.`);
      }
      if (unsupported > 0) {
        problems.push(
          `${pluralize(unsupported, 'photo')} skipped — only JPG and PNG are supported.`,
        );
      }
      if (droppedForLimit > 0) {
        problems.push(
          `Only ${MAX_PAGES} pages can be analyzed — ${pluralize(droppedForLimit, 'photo')} not added.`,
        );
      }

      notify(problems.length > 0 ? { variant: 'error', text: problems.join(' ') } : null);
    },
    [pages.length, addPages, notify],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Android can destroy the activity while the camera is open, losing the
  // captured image. Recover a pending picker result once the screen mounts.
  useEffect(() => {
    let active = true;
    const recoverPendingResult = async () => {
      try {
        const pending = await getPendingResultAsync();
        if (!active || !pending || !('canceled' in pending) || pending.canceled) {
          return;
        }
        handleAssets(pending.assets);
      } catch {
        // No pending result to recover.
      }
    };
    recoverPendingResult();
    return () => {
      active = false;
    };
  }, [handleAssets]);

  const handleTakePhoto = async () => {
    try {
      const permission = await requestCameraPermissionsAsync();
      if (!permission.granted) {
        notify({
          variant: 'info',
          text: 'Camera access is needed to take a photo. Enable it for SafeForm in your device Settings, then try again.',
        });
        return;
      }

      const result = await launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.7,
      });
      if (result.canceled) {
        return;
      }
      handleAssets(result.assets);
    } catch {
      notify({
        variant: 'error',
        text: 'Something went wrong opening the camera. Please try again.',
      });
    }
  };

  const handleChooseFromGallery = async () => {
    const remaining = Math.max(0, MAX_PAGES - pages.length);
    if (remaining === 0) {
      notify({
        variant: 'error',
        text: `You have already added ${MAX_PAGES} pages. Remove a page to add more.`,
      });
      return;
    }

    try {
      const permission = await requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        notify({
          variant: 'info',
          text: 'Photo access is needed to choose images. Enable it for SafeForm in your device Settings, then try again.',
        });
        return;
      }

      const result = await launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: remaining,
        orderedSelection: true,
        quality: 0.8,
      });
      if (result.canceled) {
        return;
      }
      handleAssets(result.assets);
    } catch {
      notify({
        variant: 'error',
        text: 'Something went wrong opening your photos. Please try again.',
      });
    }
  };

  const handleAnalyze = () => {
    Alert.alert(
      'Are these pages blank?',
      'Only blank, unfilled forms should be analyzed. Forms that already contain personal details should not be uploaded.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Confirm', onPress: () => router.push('/analysis') },
      ],
    );
  };

  return (
    <Screen>
      <Header title="Upload Form" showBack />

      <View style={styles.warning}>
        <Ionicons name="alert-circle-outline" size={20} color={Colors.warning} />
        <Text style={styles.warningText}>
          Please upload a blank, unfilled form. Avoid uploading forms that already contain your
          personal information.
        </Text>
      </View>

      <View style={styles.dropzone}>
        <View style={styles.dropzoneIcons}>
          <Ionicons name="image-outline" size={26} color={Colors.textSecondary} />
          <Ionicons name="camera-outline" size={26} color={Colors.textSecondary} />
        </View>
        <View style={styles.dropzoneButtons}>
          <Button
            title="Take Photo"
            variant="secondary"
            onPress={handleTakePhoto}
            style={styles.flex}
          />
          <Button
            title="Choose from Gallery"
            variant="secondary"
            onPress={handleChooseFromGallery}
            style={styles.flex}
          />
        </View>
        <Text style={styles.dropzoneHint}>JPG or PNG only • Keep text sharp, flat and well lit.</Text>
        <Text style={styles.dropzoneHint}>Blank form pages only — no filled personal data.</Text>
      </View>

      {notice ? (
        <View style={[styles.notice, notice.variant === 'error' ? styles.noticeError : styles.noticeInfo]}>
          <Ionicons
            name={notice.variant === 'error' ? 'alert-circle-outline' : 'information-circle-outline'}
            size={20}
            color={notice.variant === 'error' ? Colors.danger : Colors.info}
          />
          <Text
            style={[
              styles.noticeText,
              notice.variant === 'error' ? styles.noticeTextError : styles.noticeTextInfo,
            ]}>
            {notice.text}
          </Text>
        </View>
      ) : null}

      {pages.length > 0 ? (
        <>
          <View style={styles.thumbRow}>
            {pages.map((page, index) => (
              <View key={page.id} style={styles.thumb}>
                <View style={styles.thumbActions}>
                  <Pressable
                    onPress={() => movePageUp(page.id)}
                    disabled={index === 0}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={`Move page ${index + 1} up`}
                    style={index === 0 ? styles.actionDisabled : undefined}>
                    <Ionicons name="arrow-up" size={18} color={Colors.textSecondary} />
                  </Pressable>
                  <Pressable
                    onPress={() => movePageDown(page.id)}
                    disabled={index === pages.length - 1}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={`Move page ${index + 1} down`}
                    style={index === pages.length - 1 ? styles.actionDisabled : undefined}>
                    <Ionicons name="arrow-down" size={18} color={Colors.textSecondary} />
                  </Pressable>
                  <Pressable
                    onPress={() => removePage(page.id)}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove page ${index + 1}`}>
                    <Ionicons name="close" size={18} color={Colors.danger} />
                  </Pressable>
                </View>
                <Image source={{ uri: page.uri }} style={styles.thumbImage} resizeMode="cover" />
                <Text style={styles.thumbLabel}>Page {index + 1}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.pageCount}>
            {pluralize(pages.length, 'page')} selected
          </Text>
        </>
      ) : null}

      <View style={styles.languageSection}>
        <Text style={styles.sectionTitle}>Explain the form in</Text>
        <Pressable
          onPress={() => setLanguageOpen((open) => !open)}
          style={styles.select}
          accessibilityRole="button"
          accessibilityLabel="Choose explanation language">
          <Text style={styles.selectValue}>{selectedLanguageLabel}</Text>
          <Ionicons
            name={languageOpen ? 'chevron-up' : 'chevron-down'}
            size={20}
            color={Colors.textSecondary}
          />
        </Pressable>

        {languageOpen ? (
          <View style={styles.menu}>
            {LANGUAGE_OPTIONS.map((option) => {
              const isSelected = option.value === language;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => {
                    setLanguage(option.value);
                    setLanguageOpen(false);
                  }}
                  style={styles.menuItem}
                  accessibilityRole="button"
                  accessibilityLabel={option.label}>
                  <Text style={[styles.menuLabel, isSelected && styles.menuLabelActive]}>
                    {option.label}
                  </Text>
                  {isSelected ? (
                    <Ionicons name="checkmark" size={18} color={Colors.primary} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <Text style={styles.helperText}>Explanations appear in the selected language.</Text>
      </View>

      <View style={styles.privacy}>
        <Text style={styles.privacyText}>
          Only the blank form images and selected language are sent for AI analysis. Your encrypted
          vault data stays on this device and is never uploaded.
        </Text>
        <Text style={styles.privacyText}>
          After AI responds, matching saved values happens locally on this device.
        </Text>
      </View>

      <Button title="Analyze Form" onPress={handleAnalyze} disabled={pages.length === 0} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  warning: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'flex-start',
    backgroundColor: Colors.warningSoft,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  warningText: {
    flex: 1,
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
    lineHeight: 20,
  },
  dropzone: {
    gap: Spacing.md,
    alignItems: 'center',
    backgroundColor: Colors.card,
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.border,
    padding: Spacing.lg,
  },
  dropzoneIcons: {
    flexDirection: 'row',
    gap: Spacing.lg,
  },
  dropzoneButtons: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'stretch',
    alignSelf: 'stretch',
  },
  dropzoneHint: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    textAlign: 'center',
  },
  notice: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'flex-start',
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  noticeError: {
    backgroundColor: Colors.dangerSoft,
  },
  noticeInfo: {
    backgroundColor: Colors.infoSoft,
  },
  noticeText: {
    flex: 1,
    fontSize: FontSize.sm,
    lineHeight: 20,
  },
  noticeTextError: {
    color: Colors.danger,
  },
  noticeTextInfo: {
    color: Colors.textPrimary,
  },
  thumbRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  thumb: {
    width: '30%',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.card,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.sm,
  },
  thumbActions: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  actionDisabled: {
    opacity: 0.3,
  },
  thumbImage: {
    width: '100%',
    height: 56,
    borderRadius: Radius.sm,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  thumbLabel: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  pageCount: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
  languageSection: {
    gap: Spacing.sm,
  },
  sectionTitle: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  select: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.card,
  },
  selectValue: {
    fontSize: FontSize.md,
    color: Colors.textPrimary,
  },
  menu: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    backgroundColor: Colors.card,
    overflow: 'hidden',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
  },
  menuLabel: {
    fontSize: FontSize.md,
    color: Colors.textPrimary,
  },
  menuLabelActive: {
    color: Colors.primary,
    fontWeight: '600',
  },
  helperText: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  privacy: {
    gap: Spacing.sm,
    backgroundColor: Colors.infoSoft,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  privacyText: {
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
    lineHeight: 20,
  },
});
