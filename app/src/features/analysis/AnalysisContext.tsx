import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import type { FormAnalysis } from '@/types';

type AnalysisContextValue = {
  /** Latest validated `FormAnalysis` from the backend, or null when none is loaded. */
  analysis: FormAnalysis | null;
  setAnalysis: (analysis: FormAnalysis | null) => void;
  clearAnalysis: () => void;
};

const AnalysisContext = createContext<AnalysisContextValue | null>(null);

/**
 * In-memory holder for the current `FormAnalysis`.
 * Intentionally stores NO Vault values, NO form images, and persists nothing to disk.
 */
export function AnalysisProvider({ children }: { children: ReactNode }) {
  const [analysis, setAnalysisState] = useState<FormAnalysis | null>(null);

  const setAnalysis = useCallback((next: FormAnalysis | null) => {
    setAnalysisState(next);
  }, []);

  const clearAnalysis = useCallback(() => {
    setAnalysisState(null);
  }, []);

  const value = useMemo<AnalysisContextValue>(
    () => ({
      analysis,
      setAnalysis,
      clearAnalysis,
    }),
    [analysis, setAnalysis, clearAnalysis],
  );

  return <AnalysisContext.Provider value={value}>{children}</AnalysisContext.Provider>;
}

/** Access the current in-memory `FormAnalysis`. Must be used inside an `AnalysisProvider`. */
export function useAnalysis(): AnalysisContextValue {
  const context = useContext(AnalysisContext);

  if (!context) {
    throw new Error('useAnalysis must be used within an AnalysisProvider');
  }

  return context;
}
