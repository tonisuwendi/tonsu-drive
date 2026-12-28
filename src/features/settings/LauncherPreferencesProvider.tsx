import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { useWindowBarMode } from '../dashboard/hooks/useWindowBars';
import { Platform, StatusBar, StyleSheet, View } from 'react-native';
import { dashboardDevice } from '../dashboard/native/dashboardDevice';
import type { SetupProgress } from '../onboarding/progress';
import {
  decodeLauncherSnapshot,
  defaultPreferences,
  defaultDashboardPreferences,
  encodePreferences,
  type LauncherPreferences,
} from './preferences';

type LauncherSnapshot = ReturnType<typeof decodeLauncherSnapshot>;

type PreferenceState = LauncherSnapshot & {
  setPreference: <K extends keyof LauncherPreferences>(
    key: K,
    value: LauncherPreferences[K],
  ) => void;
  resetDashboardPersonalization: () => void;
  saveSetup: (setup: SetupProgress) => Promise<boolean>;
  savingSetup: boolean;
  storageError?: 'load' | 'save';
  retrySave: () => void;
  retryLoad: () => void;
};

const PreferencesContext = createContext<PreferenceState | null>(null);

const defaults: LauncherSnapshot = {
  preferences: defaultPreferences,
  setup: 'complete',
};

export function LauncherPreferencesProvider({ children }: PropsWithChildren) {
  const [snapshot, setSnapshot] = useState(() =>
    dashboardDevice?.readLauncherPreferences ? undefined : defaults,
  );
  const latest = useRef(defaults);
  const revision = useRef(0);
  const setupPending = useRef(false);
  const [savingSetup, setSavingSetup] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [storageError, setStorageError] =
    useState<PreferenceState['storageError']>();
  useEffect(() => {
    let active = true;
    dashboardDevice?.readLauncherPreferences?.().then(
      raw => {
        if (!active) return;
        latest.current = decodeLauncherSnapshot(raw);
        setSnapshot(latest.current);
      },
      () => {
        if (!active) return;
        setStorageError('load');
        setSnapshot(defaults);
      },
    );
    return () => {
      active = false;
    };
  }, [loadAttempt]);

  const save = useCallback(async (next: LauncherSnapshot) => {
    const request = ++revision.current;
    try {
      await dashboardDevice?.writeLauncherPreferences?.(
        encodePreferences(next.preferences, next.setup),
      );
      if (revision.current === request) setStorageError(undefined);
      return true;
    } catch {
      if (revision.current === request) setStorageError('save');
      return false;
    }
  }, []);

  const saveSetup = useCallback<PreferenceState['saveSetup']>(
    async setup => {
      if (setupPending.current || storageError === 'load') return false;
      setupPending.current = true;
      setSavingSetup(true);
      const next = { ...latest.current, setup };
      try {
        if (!(await save(next))) return false;
        latest.current = next;
        setSnapshot(next);
        return true;
      } finally {
        setupPending.current = false;
        setSavingSetup(false);
      }
    },
    [save, storageError],
  );

  const updatePreferences = useCallback(
    (changes: Partial<LauncherPreferences>) => {
      if (setupPending.current || storageError === 'load') return;
      const next = {
        ...latest.current,
        preferences: { ...latest.current.preferences, ...changes },
      };
      latest.current = next;
      setSnapshot(next);
      save(next);
    },
    [save, storageError],
  );

  const setPreference = useCallback<PreferenceState['setPreference']>(
    (key, value) => {
      if (latest.current.preferences[key] !== value)
        updatePreferences({ [key]: value });
    },
    [updatePreferences],
  );

  const resetDashboardPersonalization = useCallback(() => {
    updatePreferences(defaultDashboardPreferences);
  }, [updatePreferences]);

  const retrySave = useCallback(() => {
    if (!setupPending.current && storageError === 'save') save(latest.current);
  }, [save, storageError]);
  const retryLoad = useCallback(() => {
    setSnapshot(undefined);
    setStorageError(undefined);
    setLoadAttempt(attempt => attempt + 1);
  }, []);
  const value = useMemo(
    () =>
      snapshot && {
        ...snapshot,
        setPreference,
        resetDashboardPersonalization,
        saveSetup,
        savingSetup,
        storageError,
        retrySave,
        retryLoad,
      },
    [
      snapshot,
      setPreference,
      resetDashboardPersonalization,
      saveSetup,
      savingSetup,
      storageError,
      retrySave,
      retryLoad,
    ],
  );

  useWindowBarMode(value ? 'normal' : 'boot');

  if (!value)
    return (
      <View style={styles.boot}>
        {Platform.OS !== 'android' && <StatusBar hidden />}
      </View>
    );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function useLauncherPreferences() {
  const value = useContext(PreferencesContext);
  useWindowBarMode(value ? 'normal' : 'boot');

  if (!value)
    throw new Error(
      'useLauncherPreferences must be used within LauncherPreferencesProvider',
    );
  return value;
}

const styles = StyleSheet.create({
  boot: { flex: 1, backgroundColor: '#000' },
});
