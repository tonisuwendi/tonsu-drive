import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ThemeProvider } from './src/design-system/ThemeProvider';
import { DashboardScreen } from './src/features/dashboard/screens/DashboardScreen';

// Enable locally in a development build to expose the driving preview.
const developmentMode = true;

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <DashboardScreen developmentMode={developmentMode} />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
