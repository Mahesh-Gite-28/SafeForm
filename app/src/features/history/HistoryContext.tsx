import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import type { FormAnalysis, RecentForm } from '@/types';
import {
  clearHistoryFiles,
  deleteAnalysisFile,
  loadAnalysisFile,
  loadHistoryIndex,
  saveAnalysisFile,
  saveHistoryIndex,
} from './historyFiles';

type HistoryContextValue = {
  history: RecentForm[];
  isLoading: boolean;
  saveAnalysisToHistory: (analysis: FormAnalysis) => Promise<RecentForm>;
  loadAnalysisById: (id: string) => Promise<FormAnalysis | null>;
  renameHistoryItem: (id: string, title: string) => Promise<void>;
  deleteHistoryItem: (id: string) => Promise<void>;
  clearHistory: () => Promise<void>;
};

const HistoryContext = createContext<HistoryContextValue | null>(null);

let entryCounter = 0;

function createEntryId(): string {
  entryCounter += 1;
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  return `form-${Date.now()}-${entryCounter}-${randomSuffix}`;
}

function formatHistoryDate(date: Date): string {
  try {
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

/**
 * Persistent on-device history of analyzed form structures.
 * Stores metadata and `FormAnalysis` JSON only — never Vault values or images.
 */
export function HistoryProvider({ children }: { children: ReactNode }) {
  const [history, setHistory] = useState<RecentForm[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const historyRef = useRef<RecentForm[]>([]);

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    let active = true;
    loadHistoryIndex()
      .then((items) => {
        if (active) {
          historyRef.current = items;
          setHistory(items);
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const saveAnalysisToHistory = useCallback(async (analysis: FormAnalysis): Promise<RecentForm> => {
    const entry: RecentForm = {
      id: createEntryId(),
      title: analysis.form_title.trim() || 'Untitled form',
      date: formatHistoryDate(new Date()),
      page_count: analysis.page_count,
      language: analysis.language,
    };

    await saveAnalysisFile(entry.id, analysis);

    const next = [entry, ...historyRef.current];
    historyRef.current = next;
    setHistory(next);
    await saveHistoryIndex(next);

    return entry;
  }, []);

  const loadAnalysisById = useCallback(async (id: string): Promise<FormAnalysis | null> => {
    return loadAnalysisFile(id);
  }, []);

  const renameHistoryItem = useCallback(async (id: string, title: string): Promise<void> => {
    const trimmed = title.trim();
    if (!trimmed) {
      return;
    }

    const next = historyRef.current.map((item) =>
      item.id === id ? { ...item, title: trimmed } : item,
    );
    historyRef.current = next;
    setHistory(next);

    try {
      await saveHistoryIndex(next);
    } catch {
      // Keep UI responsive; next write will persist the updated list.
    }
  }, []);

  const deleteHistoryItem = useCallback(async (id: string): Promise<void> => {
    const next = historyRef.current.filter((item) => item.id !== id);
    historyRef.current = next;
    setHistory(next);

    try {
      await deleteAnalysisFile(id);
      await saveHistoryIndex(next);
    } catch {
      // Best-effort file cleanup.
    }
  }, []);

  const clearHistory = useCallback(async (): Promise<void> => {
    historyRef.current = [];
    setHistory([]);
    await clearHistoryFiles();
  }, []);

  const value = useMemo<HistoryContextValue>(
    () => ({
      history,
      isLoading,
      saveAnalysisToHistory,
      loadAnalysisById,
      renameHistoryItem,
      deleteHistoryItem,
      clearHistory,
    }),
    [
      history,
      isLoading,
      saveAnalysisToHistory,
      loadAnalysisById,
      renameHistoryItem,
      deleteHistoryItem,
      clearHistory,
    ],
  );

  return <HistoryContext.Provider value={value}>{children}</HistoryContext.Provider>;
}

/** Access the persisted on-device form history. Must be used inside a `HistoryProvider`. */
export function useHistory(): HistoryContextValue {
  const context = useContext(HistoryContext);

  if (!context) {
    throw new Error('useHistory must be used within a HistoryProvider');
  }

  return context;
}
