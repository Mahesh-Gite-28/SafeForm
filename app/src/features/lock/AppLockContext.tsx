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

/** Storage key for the lock preference. No PIN is ever collected or stored. */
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

/** Whether the device has any enrolled unlock method (biometric or passcode). */
async function hasDeviceAuth(): Promise<boolean> {
  try {
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    return level !== LocalAuthentication.SecurityLevel.NONE;
  } catch {
    return false;
  }
}

type AppLockContextValue = {
  /** True while the lock gate must cover the app. */
  isLocked: boolean;
  /** True when App Lock is switched on. */
  lockEnabled: boolean;
  /** True when the device has biometrics or a passcode SafeForm can verify. */
  isDeviceAuthAvailable: boolean;
  autoLockTimeout: AutoLockTimeout;
  isReady: boolean;
  /** Prompt the OS to verify the user (biometric or device passcode). */
  unlock: () => Promise<boolean>;
  /** Turn App Lock on. */
  enableLock: () => Promise<void>;
  /** Turn App Lock off and forget the preference. */
  disableLock: () => Promise<void>;
  /** Lock the app right now. */
  lockNow: () => void;
};

const AppLockContext = createContext<AppLockContextValue | null>(null);

/**
 * Holds the App Lock state. SafeForm never collects or stores a PIN or pattern
 * of its own: unlocking is delegated to the OS via `expo-local-authentication`,
 * which verifies the device biometrics or the device passcode.
 */
export function AppLockProvider({ children }: { children: ReactNode }) {
  const { autoLockTimeout } = useSettings();

  const [lockEnabled, setLockEnabled] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [isDeviceAuthAvailable, setIsDeviceAuthAvailable] = useState(false);
  const [isReady, setIsReady] = useState(false);

  // Restore the lock preference and detect the device auth level once per launch.
  useEffect(() => {
    let active = true;

    void (async () => {
      const [storedEnabled, authAvailable] = await Promise.all([
        readLockValue(ENABLED_KEY),
        hasDeviceAuth(),
      ]);

      if (!active) {
        return;
      }

      const enabled = storedEnabled === 'true' && authAvailable;

      // If the device lock was removed, forget the stale preference so the app
      // can never end up locked with no way to verify the user.
      if (storedEnabled === 'true' && !authAvailable) {
        void deleteLockValue(ENABLED_KEY);
      }

      setIsDeviceAuthAvailable(authAvailable);
      setLockEnabled(enabled);
      setIsLocked(enabled);
      setIsReady(true);
    })();

    return () => {
      active = false;
    };
  }, []);

  // Lock again when the app leaves the foreground longer than the chosen timeout.
  useEffect(() => {
    if (!isReady || !lockEnabled) {
      return;
    }

    const timeoutMs = AUTO_LOCK_MS[autoLockTimeout];
    let leftForegroundAt: number | null = null;

    const subscription = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (next === 'background' || next === 'inactive') {
        if (leftForegroundAt === null) {
          leftForegroundAt = Date.now();
        }
        return;
      }

      if (next === 'active' && leftForegroundAt !== null) {
        const elapsed = Date.now() - leftForegroundAt;
        leftForegroundAt = null;

        if (timeoutMs !== null && elapsed >= timeoutMs) {
          setIsLocked(true);
        }
      }
    });

    return () => {
      subscription.remove();
    };
  }, [isReady, lockEnabled, autoLockTimeout]);

  const unlock = useCallback(async () => {
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock SafeForm',
        cancelLabel: 'Cancel',
        disableDeviceFallback: false,
      });

      if (!result.success) {
        return false;
      }

      setIsLocked(false);
      return true;
    } catch {
      return false;
    }
  }, []);

  const enableLock = useCallback(async () => {
    await writeLockValue(ENABLED_KEY, 'true');
    setLockEnabled(true);
    setIsLocked(false);
  }, []);

  const disableLock = useCallback(async () => {
    await deleteLockValue(ENABLED_KEY);
    setLockEnabled(false);
    setIsLocked(false);
  }, []);

  const lockNow = useCallback(() => {
    if (!lockEnabled) {
      return;
    }

    setIsLocked(true);
  }, [lockEnabled]);

  const value = useMemo<AppLockContextValue>(
    () => ({
      isLocked,
      lockEnabled,
      isDeviceAuthAvailable,
      autoLockTimeout,
      isReady,
      unlock,
      enableLock,
      disableLock,
      lockNow,
    }),
    [
      isLocked,
      lockEnabled,
      isDeviceAuthAvailable,
      autoLockTimeout,
      isReady,
      unlock,
      enableLock,
      disableLock,
      lockNow,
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
