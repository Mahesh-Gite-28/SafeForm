import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { useSettings, type AutoLockTimeout } from '@/features/settings/SettingsContext';

/** Storage keys for the PIN and the lock preference. */
const PIN_KEY = 'safeform.appLock.pin';
const ENABLED_KEY = 'safeform.appLock.enabled';

/** How long the app may stay in the background before it locks again. */
const AUTO_LOCK_MS: Record<AutoLockTimeout, number | null> = {
  immediately: 0,
  '1m': 60 * 1000,
  '5m': 5 * 60 * 1000,
  '15m': 15 * 60 * 1000,
  never: null,
};

/** Session-only copy used when the secure store is not available. */
const memoryStore = new Map<string, string>();
let secureStoreAvailable: boolean | null = null;

async function canUseSecureStore(): Promise<boolean> {
  if (secureStoreAvailable !== null) {
    return secureStoreAvailable;
  }

  try {
    secureStoreAvailable = await SecureStore.isAvailableAsync();
  } catch {
    secureStoreAvailable = false;
  }

  return secureStoreAvailable;
}

async function readLockValue(key: string): Promise<string | null> {
  if (await canUseSecureStore()) {
    try {
      return await SecureStore.getItemAsync(key);
    } catch {
      // Fall back to the in-memory copy below.
    }
  }

  return memoryStore.get(key) ?? null;
}

async function writeLockValue(key: string, value: string): Promise<void> {
  if (await canUseSecureStore()) {
    try {
      await SecureStore.setItemAsync(key, value);
      return;
    } catch {
      // Fall back to the in-memory copy below.
    }
  }

  memoryStore.set(key, value);
}

async function deleteLockValue(key: string): Promise<void> {
  if (await canUseSecureStore()) {
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {
      // Nothing to remove.
    }
  }

  memoryStore.delete(key);
}

type AppLockContextValue = {
  /** True while the lock gate must cover the app. */
  isLocked: boolean;
  /** True once a PIN exists on this device. */
  hasPin: boolean;
  /** True when App Lock is switched on. */
  lockEnabled: boolean;
  /** True while the gate is collecting a new PIN. */
  isSettingPin: boolean;
  isBiometricAvailable: boolean;
  autoLockTimeout: AutoLockTimeout;
  isReady: boolean;
  setPin: (pin: string) => Promise<void>;
  verifyPin: (pin: string) => Promise<boolean>;
  unlockWithBiometric: () => Promise<boolean>;
  disableLock: () => Promise<void>;
  clearLockData: () => Promise<void>;
  lockNow: () => void;
  beginPinSetup: () => void;
  cancelPinSetup: () => void;
};

const AppLockContext = createContext<AppLockContextValue | null>(null);

/** Holds the App Lock state and the PIN, kept in secure storage when possible. */
export function AppLockProvider({ children }: { children: ReactNode }) {
  const { autoLockTimeout } = useSettings();

  const [pin, setPinValue] = useState<string | null>(null);
  const [lockEnabled, setLockEnabled] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [isSettingPin, setIsSettingPin] = useState(false);
  const [isBiometricAvailable, setIsBiometricAvailable] = useState(false);
  const [isReady, setIsReady] = useState(false);

  // Restore the stored PIN and preference once per launch.
  useEffect(() => {
    let active = true;

    void (async () => {
      const [storedPin, storedEnabled] = await Promise.all([
        readLockValue(PIN_KEY),
        readLockValue(ENABLED_KEY),
      ]);

      if (!active) {
        return;
      }

      const enabled = storedPin !== null && storedEnabled === 'true';
      setPinValue(storedPin);
      setLockEnabled(enabled);
      setIsLocked(enabled);
      setIsReady(true);
    })();

    return () => {
      active = false;
    };
  }, []);

  // Detect whether biometric authentication can be offered.
  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        const [hasHardware, enrolled] = await Promise.all([
          LocalAuthentication.hasHardwareAsync(),
          LocalAuthentication.isEnrolledAsync(),
        ]);

        if (active) {
          setIsBiometricAvailable(hasHardware && enrolled);
        }
      } catch {
        if (active) {
          setIsBiometricAvailable(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // Lock again when the app returns from the background after the chosen timeout.
  useEffect(() => {
    if (!isReady || !lockEnabled || pin === null) {
      return;
    }

    const timeoutMs = AUTO_LOCK_MS[autoLockTimeout];
    let backgroundedAt: number | null = null;

    const subscription = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (next === 'background') {
        backgroundedAt = Date.now();
        return;
      }

      if (next === 'active' && backgroundedAt !== null) {
        const elapsed = Date.now() - backgroundedAt;
        backgroundedAt = null;

        if (timeoutMs !== null && elapsed >= timeoutMs) {
          setIsSettingPin(false);
          setIsLocked(true);
        }
      }
    });

    return () => {
      subscription.remove();
    };
  }, [isReady, lockEnabled, pin, autoLockTimeout]);

  const setPin = useCallback(async (value: string) => {
    await writeLockValue(PIN_KEY, value);
    await writeLockValue(ENABLED_KEY, 'true');
    setPinValue(value);
    setLockEnabled(true);
    setIsSettingPin(false);
    setIsLocked(false);
  }, []);

  const verifyPin = useCallback(async (value: string) => {
    const stored = await readLockValue(PIN_KEY);

    if (stored === null || stored !== value) {
      return false;
    }

    setIsSettingPin(false);
    setIsLocked(false);
    return true;
  }, []);

  const unlockWithBiometric = useCallback(async () => {
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock SafeForm',
        cancelLabel: 'Cancel',
        disableDeviceFallback: true,
      });

      if (!result.success) {
        return false;
      }

      setIsSettingPin(false);
      setIsLocked(false);
      return true;
    } catch {
      return false;
    }
  }, []);

  const clearLockData = useCallback(async () => {
    await Promise.all([deleteLockValue(PIN_KEY), deleteLockValue(ENABLED_KEY)]);
    setPinValue(null);
    setLockEnabled(false);
    setIsSettingPin(false);
    setIsLocked(false);
  }, []);

  const disableLock = clearLockData;

  const lockNow = useCallback(() => {
    if (!lockEnabled || pin === null) {
      return;
    }

    setIsSettingPin(false);
    setIsLocked(true);
  }, [lockEnabled, pin]);

  const beginPinSetup = useCallback(() => {
    setIsSettingPin(true);
    setIsLocked(true);
  }, []);

  const cancelPinSetup = useCallback(() => {
    setIsSettingPin(false);
    setIsLocked(false);
  }, []);

  const value = useMemo<AppLockContextValue>(
    () => ({
      isLocked,
      hasPin: pin !== null,
      lockEnabled,
      isSettingPin,
      isBiometricAvailable,
      autoLockTimeout,
      isReady,
      setPin,
      verifyPin,
      unlockWithBiometric,
      disableLock,
      clearLockData,
      lockNow,
      beginPinSetup,
      cancelPinSetup,
    }),
    [
      isLocked,
      pin,
      lockEnabled,
      isSettingPin,
      isBiometricAvailable,
      autoLockTimeout,
      isReady,
      setPin,
      verifyPin,
      unlockWithBiometric,
      disableLock,
      clearLockData,
      lockNow,
      beginPinSetup,
      cancelPinSetup,
    ],
  );

  return <AppLockContext.Provider value={value}>{children}</AppLockContext.Provider>;
}

/** Access the App Lock state. Must be used inside an `AppLockProvider`. */
export function useAppLock(): AppLockContextValue {
  const context = useContext(AppLockContext);

  if (!context) {
    throw new Error('useAppLock must be used within an AppLockProvider');
  }

  return context;
}
