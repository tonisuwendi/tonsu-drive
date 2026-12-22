import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ThemeProvider } from './src/design-system/ThemeProvider';
import { DesignPreviewScreen } from './src/screens/DesignPreviewScreen';

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <DesignPreviewScreen />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
