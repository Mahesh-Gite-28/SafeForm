import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

/** How quickly the app should lock after leaving it (UI only for now). */
export type AutoLockTimeout = 'immediately' | '1m' | '5m' | '15m' | 'never';

/** Default explanation language, matching the Upload screen options. */
export type SettingsLanguage = 'English' | 'Hindi' | 'Marathi';

/** Maps a settings language label to its Upload/analysis language code. */
export const LANGUAGE_CODE = {
  English: 'en',
  Hindi: 'hi',
  Marathi: 'mr',
} as const;

const DEFAULT_AUTO_LOCK: AutoLockTimeout = '5m';
const DEFAULT_LANGUAGE: SettingsLanguage = 'English';

type SettingsContextValue = {
  autoLockTimeout: AutoLockTimeout;
  defaultLanguage: SettingsLanguage;
  setAutoLockTimeout: (value: AutoLockTimeout) => void;
  setDefaultLanguage: (value: SettingsLanguage) => void;
  resetSettings: () => void;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

/**
 * In-memory app settings. No persistence yet — values live only for the
 * current app session and are shared with the Upload screen.
 */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const [autoLockTimeout, setAutoLockTimeoutState] = useState<AutoLockTimeout>(DEFAULT_AUTO_LOCK);
  const [defaultLanguage, setDefaultLanguageState] = useState<SettingsLanguage>(DEFAULT_LANGUAGE);

  const setAutoLockTimeout = useCallback((value: AutoLockTimeout) => {
    setAutoLockTimeoutState(value);
  }, []);

  const setDefaultLanguage = useCallback((value: SettingsLanguage) => {
    setDefaultLanguageState(value);
  }, []);

  const resetSettings = useCallback(() => {
    setAutoLockTimeoutState(DEFAULT_AUTO_LOCK);
    setDefaultLanguageState(DEFAULT_LANGUAGE);
  }, []);

  const value = useMemo<SettingsContextValue>(
    () => ({
      autoLockTimeout,
      defaultLanguage,
      setAutoLockTimeout,
      setDefaultLanguage,
      resetSettings,
    }),
    [autoLockTimeout, defaultLanguage, setAutoLockTimeout, setDefaultLanguage, resetSettings],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

/** Access the in-memory settings. Must be used inside a `SettingsProvider`. */
export function useSettings(): SettingsContextValue {
  const context = useContext(SettingsContext);

  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }

  return context;
}
