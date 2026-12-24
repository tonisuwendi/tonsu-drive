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
import { StatusBar, StyleSheet, View } from 'react-native';
import { dashboardDevice } from '../dashboard/native/dashboardDevice';
import {
  decodePreferences,
  defaultPreferences,
  encodePreferences,
  type LauncherPreferences,
} from './preferences';

type PreferenceState = {
  preferences: LauncherPreferences;
  setPreference: <K extends keyof LauncherPreferences>(
    key: K,
    value: LauncherPreferences[K],
  ) => void;
  storageError?: 'load' | 'save';
  retrySave: () => void;
};

const PreferencesContext = createContext<PreferenceState | null>(null);

export function LauncherPreferencesProvider({ children }: PropsWithChildren) {
  const [preferences, setPreferences] = useState(() =>
    dashboardDevice?.readLauncherPreferences ? undefined : defaultPreferences,
  );
  const latest = useRef(defaultPreferences);
  const revision = useRef(0);
  const [storageError, setStorageError] =
    useState<PreferenceState['storageError']>();
  useEffect(() => {
    let active = true;
    dashboardDevice?.readLauncherPreferences?.().then(
      raw => {
        if (!active) return;
        latest.current = decodePreferences(raw);
        setPreferences(latest.current);
      },
      () => {
        if (!active) return;
        setStorageError('load');
        setPreferences(defaultPreferences);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const save = useCallback((next: LauncherPreferences) => {
    const request = ++revision.current;
    dashboardDevice?.writeLauncherPreferences?.(encodePreferences(next)).then(
      () => {
        if (revision.current === request) setStorageError(undefined);
      },
      () => {
        if (revision.current === request) setStorageError('save');
      },
    );
  }, []);

  const setPreference = useCallback<PreferenceState['setPreference']>(
    (key, value) => {
      if (latest.current[key] === value) return;
      const next = { ...latest.current, [key]: value };
      latest.current = next;
      setPreferences(next);
      save(next);
    },
    [save],
  );

  const retrySave = useCallback(() => save(latest.current), [save]);
  const value = useMemo(
    () =>
      preferences && {
        preferences,
        setPreference,
        storageError,
        retrySave,
      },
    [preferences, setPreference, storageError, retrySave],
  );

  if (!value)
    return (
      <View style={styles.boot}>
        <StatusBar hidden />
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
  if (!value)
    throw new Error(
      'useLauncherPreferences must be used within LauncherPreferencesProvider',
    );
  return value;
}

const styles = StyleSheet.create({
  boot: { flex: 1, backgroundColor: '#000' },
});
