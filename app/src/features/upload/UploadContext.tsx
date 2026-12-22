import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import { LANGUAGE_CODE, useSettings } from '@/features/settings/SettingsContext';

/** Language used for AI explanations and instructions (AGENTS.MD Section 6). */
export type UploadLanguage = 'en' | 'hi' | 'mr';

/** A single selected form page kept in memory. */
export type UploadPage = {
  id: string;
  uri: string;
  fileName: string;
  mimeType: string;
  /** File size in bytes. */
  fileSize: number;
};

/** Maximum number of pages that can be analyzed in one pass (AGENTS.MD Section 13.3). */
export const MAX_PAGES = 10;
/** Maximum size of a single image, in bytes (8 MB). */
export const MAX_FILE_SIZE = 8 * 1024 * 1024;

type UploadContextValue = {
  pages: UploadPage[];
  language: UploadLanguage;
  addPages: (pages: UploadPage[]) => void;
  removePage: (id: string) => void;
  movePageUp: (id: string) => void;
  movePageDown: (id: string) => void;
  setLanguage: (language: UploadLanguage) => void;
  clearPages: () => void;
};

const UploadContext = createContext<UploadContextValue | null>(null);

/** Reorder helper: move the page at `index` by `offset`, clamped to the array bounds. */
function move(pages: UploadPage[], id: string, offset: number): UploadPage[] {
  const index = pages.findIndex((page) => page.id === id);
  const target = index + offset;

  if (index === -1 || target < 0 || target >= pages.length) {
    return pages;
  }

  const next = [...pages];
  const [item] = next.splice(index, 1);
  if (!item) {
    return pages;
  }
  next.splice(target, 0, item);
  return next;
}

/**
 * In-memory Upload state shared by the Upload and Analysis screens.
 * No persistence: selected pages and language live only for the current session.
 */
export function UploadProvider({ children }: { children: ReactNode }) {
  const { defaultLanguage } = useSettings();
  const settingsLanguage: UploadLanguage = LANGUAGE_CODE[defaultLanguage];

  const [pages, setPages] = useState<UploadPage[]>([]);
  // A language the user picked on the Upload screen, remembered while the
  // matching settings default is unchanged. Changing the default in Settings
  // therefore updates this screen cleanly.
  const [languageOverride, setLanguageOverride] = useState<{
    value: UploadLanguage;
    forDefault: UploadLanguage;
  } | null>(null);

  const language: UploadLanguage =
    languageOverride && languageOverride.forDefault === settingsLanguage
      ? languageOverride.value
      : settingsLanguage;

  const addPages = useCallback((incoming: UploadPage[]) => {
    setPages((prev) => [...prev, ...incoming].slice(0, MAX_PAGES));
  }, []);

  const removePage = useCallback((id: string) => {
    setPages((prev) => prev.filter((page) => page.id !== id));
  }, []);

  const movePageUp = useCallback((id: string) => {
    setPages((prev) => move(prev, id, -1));
  }, []);

  const movePageDown = useCallback((id: string) => {
    setPages((prev) => move(prev, id, 1));
  }, []);

  const setLanguage = useCallback(
    (next: UploadLanguage) => {
      setLanguageOverride({ value: next, forDefault: settingsLanguage });
    },
    [settingsLanguage],
  );

  const clearPages = useCallback(() => {
    setPages([]);
  }, []);

  const value = useMemo<UploadContextValue>(
    () => ({
      pages,
      language,
      addPages,
      removePage,
      movePageUp,
      movePageDown,
      setLanguage,
      clearPages,
    }),
    [pages, language, addPages, removePage, movePageUp, movePageDown, setLanguage, clearPages],
  );

  return <UploadContext.Provider value={value}>{children}</UploadContext.Provider>;
}

/** Access the in-memory Upload state. Must be used inside an `UploadProvider`. */
export function useUpload(): UploadContextValue {
  const context = useContext(UploadContext);

  if (!context) {
    throw new Error('useUpload must be used within an UploadProvider');
  }

  return context;
}
