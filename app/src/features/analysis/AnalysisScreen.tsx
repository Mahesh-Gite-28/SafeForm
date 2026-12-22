import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Header } from '@/components/header';
import { Screen } from '@/components/screen';
import { Colors, FontSize, Radius, Spacing } from '@/constants/theme';
import { useAnalysis } from '@/features/analysis/AnalysisContext';
import { useHistory } from '@/features/history/HistoryContext';
import { useUpload, type UploadLanguage } from '@/features/upload/UploadContext';
import {
  ANALYSIS_DELAY_MS,
  AnalysisError,
  analyzeForm,
  isAnalysisCancelled,
} from '@/services/analysisService';

/** Ordered processing steps shown while the analysis runs. */
const STEPS = [
  'Reading pages',
  'Identifying sections',
  'Detecting fields',
  'Preparing explanations',
  'Finding documents',
] as const;

const LANGUAGE_LABELS: Record<UploadLanguage, string> = {
  en: 'English',
  hi: 'Hindi',
  mr: 'Marathi',
};

type Status = 'loading' | 'success' | 'error';

export default function AnalysisScreen() {
  const { pages, language } = useUpload();
  const { setAnalysis } = useAnalysis();
  const { saveAnalysisToHistory } = useHistory();
  const [status, setStatus] = useState<Status>('loading');
  const [stepIndex, setStepIndex] = useState(0);
  const [savedEntryId, setSavedEntryId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState(
    'Something went wrong while analyzing your form. Please check your connection and try again.',
  );
  const [simulateError, setSimulateError] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const start = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setSavedEntryId(null);
    setStepIndex(0);
    setStatus('loading');

    analyzeForm(pages, language, { signal: controller.signal, simulateError })
      .then(async (result) => {
        if (controller.signal.aborted) {
          return;
        }
        setAnalysis(result);
        try {
          const entry = await saveAnalysisToHistory(result);
          if (!controller.signal.aborted) {
            setSavedEntryId(entry.id);
          }
        } catch {
          // Persistence failure should not discard a successful in-memory analysis.
        }
        if (!controller.signal.aborted) {
          setStepIndex(STEPS.length);
          setStatus('success');
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || isAnalysisCancelled(error)) {
          return;
        }
        setErrorMessage(
          error instanceof AnalysisError
            ? error.message
            : 'Something went wrong while analyzing your form. Please check your connection and try again.',
        );
        setStatus('error');
      });
  }, [pages, language, simulateError, setAnalysis, saveAnalysisToHistory]);

  // Run the analysis on mount and abort any in-flight request on unmount.
  useEffect(() => {
    const timer = setTimeout(start, 0);
    return () => {
      clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [start]);

  // Advance the visible step while loading.
  useEffect(() => {
    if (status !== 'loading') {
      return;
    }
    const stepDuration = ANALYSIS_DELAY_MS / STEPS.length;
    const timer = setInterval(() => {
      setStepIndex((index) => Math.min(index + 1, STEPS.length - 1));
    }, stepDuration);
    return () => clearInterval(timer);
  }, [status]);

  // On success, replace this screen so Back does not return to the loading state.
  useEffect(() => {
    if (status === 'success') {
      if (savedEntryId) {
        router.replace({ pathname: '/guide', params: { id: savedEntryId } });
      } else {
        router.replace('/guide');
      }
    }
  }, [status, savedEntryId]);

  const handleCancel = useCallback(() => {
    abortRef.current?.abort();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/upload');
    }
  }, []);

  const pageLabel = `${pages.length} ${pages.length === 1 ? 'page' : 'pages'}`;
  const languageLabel = LANGUAGE_LABELS[language];

  return (
    <Screen>
      <Header title="Understanding Your Form" showBack />

      <Text style={styles.subtitle}>
        {status === 'error'
          ? 'We could not analyze your form.'
          : 'AI is analyzing your blank document.'}
      </Text>

      <View style={styles.scanBoxWrap}>
        <View style={styles.scanBox}>
          {status === 'loading' ? (
            <ActivityIndicator size="large" color={Colors.primary} />
          ) : status === 'error' ? (
            <Ionicons name="alert-circle-outline" size={36} color={Colors.danger} />
          ) : (
            <Ionicons name="checkmark-circle-outline" size={36} color={Colors.success} />
          )}
        </View>
      </View>

      <Text style={styles.progressLine}>
        Analyzing {pageLabel} • {languageLabel}
      </Text>

      {status === 'error' ? (
        <Card>
          <View style={styles.errorBlock}>
            <Text style={styles.errorTitle}>Analysis failed</Text>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        </Card>
      ) : (
        <View style={styles.steps}>
          {STEPS.map((step, index) => {
            const isComplete = index < stepIndex;
            const isActive = status === 'loading' && index === stepIndex;

            return (
              <View key={step} style={styles.stepRow}>
                <View style={styles.stepIcon}>
                  {isComplete ? (
                    <Ionicons name="checkmark-circle" size={22} color={Colors.success} />
                  ) : isActive ? (
                    <ActivityIndicator size="small" color={Colors.primary} />
                  ) : (
                    <Ionicons name="ellipse-outline" size={22} color={Colors.textMuted} />
                  )}
                </View>
                <Text style={[styles.stepLabel, isActive && styles.stepLabelActive]}>{step}</Text>
                <Text
                  style={[
                    styles.stepStatus,
                    isComplete && styles.stepStatusComplete,
                    isActive && styles.stepStatusActive,
                  ]}>
                  {isComplete ? 'Complete' : isActive ? 'In progress' : 'Pending'}
                </Text>
              </View>
            );
          })}
        </View>
      )}

      {__DEV__ ? (
        <Pressable
          onPress={() => setSimulateError((value) => !value)}
          style={styles.devToggle}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: simulateError }}
          accessibilityLabel="Simulate analysis error">
          <Ionicons
            name={simulateError ? 'checkbox' : 'square-outline'}
            size={20}
            color={Colors.textSecondary}
          />
          <Text style={styles.devToggleLabel}>Simulate error (dev only)</Text>
        </Pressable>
      ) : null}

      <View style={styles.actions}>
        {status === 'error' ? <Button title="Retry" onPress={start} /> : null}
        <Button title="Cancel" variant="secondary" onPress={handleCancel} />
      </View>

      <Card>
        <View style={styles.privacyBlock}>
          <View style={styles.privacyRow}>
            <Ionicons name="lock-closed-outline" size={20} color={Colors.primary} />
            <Text style={[styles.privacyText, styles.flex]}>
              Your personal Vault information is never sent to AI servers. Only the uploaded blank
              form images and the selected language are analyzed.
            </Text>
          </View>
          <Text style={styles.privacyText}>
            After the AI responds, matching saved values happens locally on this device.
          </Text>
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  subtitle: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
  },
  scanBoxWrap: {
    alignItems: 'center',
  },
  scanBox: {
    width: 96,
    height: 96,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressLine: {
    fontSize: FontSize.md,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  steps: {
    gap: Spacing.md,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  stepIcon: {
    width: 24,
    alignItems: 'center',
  },
  stepLabel: {
    flex: 1,
    fontSize: FontSize.md,
    color: Colors.textPrimary,
  },
  stepLabelActive: {
    fontWeight: '600',
  },
  stepStatus: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
  },
  stepStatusComplete: {
    color: Colors.success,
  },
  stepStatusActive: {
    color: Colors.primary,
    fontWeight: '600',
  },
  errorBlock: {
    gap: Spacing.xs,
  },
  errorTitle: {
    fontSize: FontSize.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  errorText: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  devToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.sm,
  },
  devToggleLabel: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },
  actions: {
    gap: Spacing.md,
  },
  privacyBlock: {
    gap: Spacing.md,
  },
  privacyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  privacyText: {
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
    lineHeight: 20,
  },
});
