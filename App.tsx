import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ThemeProvider } from './src/design-system/ThemeProvider';
import { LauncherRoot } from './src/features/onboarding/LauncherRoot';

// Enable locally in a development build to expose the driving preview.
const developmentMode = true;

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <StatusBar hidden />
        <LauncherRoot developmentMode={developmentMode} />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
