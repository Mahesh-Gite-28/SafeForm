import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import type { RecentForm } from '@/types';
import { mockHistory } from './mockHistory';

type HistoryContextValue = {
  history: RecentForm[];
  deleteHistoryItem: (id: string) => void;
  clearHistory: () => void;
};

const HistoryContext = createContext<HistoryContextValue | null>(null);

/**
 * In-memory history of analyzed forms. Seeded with fictional entries; no
 * persistence yet, so the list resets when the app is restarted.
 */
export function HistoryProvider({ children }: { children: ReactNode }) {
  const [history, setHistory] = useState<RecentForm[]>(() => [...mockHistory]);

  const deleteHistoryItem = useCallback((id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
  }, []);

  const value = useMemo<HistoryContextValue>(
    () => ({ history, deleteHistoryItem, clearHistory }),
    [history, deleteHistoryItem, clearHistory],
  );

  return <HistoryContext.Provider value={value}>{children}</HistoryContext.Provider>;
}

/** Access the in-memory history. Must be used inside a `HistoryProvider`. */
export function useHistory(): HistoryContextValue {
  const context = useContext(HistoryContext);

  if (!context) {
    throw new Error('useHistory must be used within a HistoryProvider');
  }

  return context;
}
