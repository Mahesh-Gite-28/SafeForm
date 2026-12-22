/**
 * Form analysis service.
 *
 * Stub implementation: no network or Gemini calls are made yet. It waits a
 * short delay (to mimic the real round-trip) and returns the mock analysis.
 * The real implementation will send only the blank form images and the
 * user-selected language (never Vault values), per AGENTS.MD Section 6.
 */

import { mockAnalysis } from '@/features/guide/mockAnalysis';
import type { UploadLanguage, UploadPage } from '@/features/upload/UploadContext';
import type { FormAnalysis } from '@/types';

/** Artificial delay used to mimic the real analysis round-trip, in milliseconds. */
export const ANALYSIS_DELAY_MS = 3000;

export type AnalyzeFormOptions = {
  /** Cancels the in-flight analysis; the promise rejects when aborted. */
  signal?: AbortSignal;
  /** Dev-only: reject instead of resolving so the error state can be tested. */
  simulateError?: boolean;
  /** Override the artificial delay (ms). Defaults to `ANALYSIS_DELAY_MS`. */
  delayMs?: number;
};

export function analyzeForm(
  pages: UploadPage[],
  language: UploadLanguage,
  options: AnalyzeFormOptions = {},
): Promise<FormAnalysis> {
  const { signal, simulateError = false, delayMs = ANALYSIS_DELAY_MS } = options;

  return new Promise<FormAnalysis>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Analysis cancelled'));
      return;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;

    function onAbort() {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      reject(new Error('Analysis cancelled'));
    }

    timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);

      if (simulateError) {
        reject(new Error('Analysis failed'));
        return;
      }

      resolve({
        ...mockAnalysis,
        language,
        page_count: pages.length > 0 ? pages.length : mockAnalysis.page_count,
      });
    }, delayMs);

    signal?.addEventListener('abort', onAbort);
  });
}
