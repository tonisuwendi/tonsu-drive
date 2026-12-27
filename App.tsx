import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ThemeProvider, useTheme } from './src/design-system/ThemeProvider';
import { LauncherRoot } from './src/features/onboarding/LauncherRoot';
import { MediaTaskRoot } from './src/features/media/MediaTaskRoot';

// Enable locally in a development build to expose the driving preview.
const developmentMode = true;

function SystemBars() {
  const { mode } = useTheme();
  return (
    <StatusBar
      hidden={false}
      barStyle={mode === 'dark' ? 'light-content' : 'dark-content'}
    />
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <SystemBars />
        <LauncherRoot developmentMode={developmentMode} />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

export function MediaApp({
  kind,
  initialTab,
  player,
  autoSwitch,
  currentEntryId,
  selectedEntryId,
}: {
  kind: 'music' | 'video';
  initialTab?: string;
  player?: boolean;
  autoSwitch?: boolean;
  currentEntryId?: string;
  selectedEntryId?: string;
}) {
  return (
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
  );
}
