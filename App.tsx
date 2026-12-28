import { useEffect } from 'react';
import { Platform, StatusBar } from 'react-native';
import {
  ActivityWindowContext,
  useActivityWindowId,
} from './src/features/dashboard/hooks/useVisualVisibility';
import { dashboardDevice } from './src/features/dashboard/native/dashboardDevice';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ThemeProvider, useTheme } from './src/design-system/ThemeProvider';
import { LauncherRoot } from './src/features/onboarding/LauncherRoot';
import { MediaTaskRoot } from './src/features/media/MediaTaskRoot';

// Enable locally in a development build to expose the driving preview.
const developmentMode = true;

function SystemBars() {
  const { mode } = useTheme();
  const windowId = useActivityWindowId();
  useEffect(() => {
    if (windowId !== undefined) {
      dashboardDevice?.setWindowBarAppearance?.(windowId, mode !== 'dark');
    }
  }, [mode, windowId]);
  if (Platform.OS === 'android') return null;
  return (
    <StatusBar
      hidden={false}
      barStyle={mode === 'dark' ? 'light-content' : 'dark-content'}
    />
  );
}

export default function App({ windowId }: { windowId?: number } = {}) {
  return (
    <ActivityWindowContext.Provider value={windowId}>
      <SafeAreaProvider>
        <ThemeProvider>
          <SystemBars />
          <LauncherRoot developmentMode={developmentMode} />
        </ThemeProvider>
      </SafeAreaProvider>
    </ActivityWindowContext.Provider>
  );
}

export function MediaApp({
  windowId,
  kind,
  initialTab,
  player,
  autoSwitch,
  currentEntryId,
  selectedEntryId,
}: {
  windowId?: number;
  kind: 'music' | 'video';
  initialTab?: string;
  player?: boolean;
  autoSwitch?: boolean;
  currentEntryId?: string;
  selectedEntryId?: string;
}) {
  return (
    <ActivityWindowContext.Provider value={windowId}>
      <SafeAreaProvider>
        <ThemeProvider>
          <SystemBars />
          <MediaTaskRoot
            route={{
              kind,
              initialTab,
              player,
              autoSwitch,
              currentEntryId,
              selectedEntryId,
            }}
          />
        </ThemeProvider>
      </SafeAreaProvider>
    </ActivityWindowContext.Provider>
  );
}
