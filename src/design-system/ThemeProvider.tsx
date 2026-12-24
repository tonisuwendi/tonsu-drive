import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState } from 'react-native';

import {
  LauncherPreferencesProvider,
  useLauncherPreferences,
} from '../features/settings/LauncherPreferencesProvider';
import { resolveTheme } from '../features/settings/preferences';
import { resolveThemeColors, type ThemeColors, type ThemeMode } from './themes';

type ThemeContextValue = {
  mode: ThemeMode;
  colors: ThemeColors;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: PropsWithChildren) {
  return (
    <LauncherPreferencesProvider>
      <LauncherTheme>{children}</LauncherTheme>
    </LauncherPreferencesProvider>
  );
}

function LauncherTheme({ children }: PropsWithChildren) {
  const {
    preferences: { theme, accentColor },
    setPreference,
  } = useLauncherPreferences();
  const [, setAutoMode] = useState(() => resolveTheme('auto', new Date()));
  useEffect(() => {
    if (theme !== 'auto') return;
    const refresh = () => setAutoMode(resolveTheme('auto', new Date()));
    refresh();
    const timer = setInterval(refresh, 15_000);
    const lifecycle = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => {
      clearInterval(timer);
      lifecycle.remove();
    };
  }, [theme]);

  // Resolve a newly selected Auto mode immediately, even after a long manual session.
  const mode = resolveTheme(theme, new Date());
  const toggleTheme = useCallback(() => {
    setPreference('theme', mode === 'dark' ? 'light' : 'dark');
  }, [mode, setPreference]);

  const value = useMemo(
    () => ({
      mode,
      colors: resolveThemeColors(mode, accentColor),
      toggleTheme,
    }),
    [mode, accentColor, toggleTheme],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider');
  }

  return context;
}
