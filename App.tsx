import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ThemeProvider } from './src/design-system/ThemeProvider';
import { DashboardScreen } from './src/features/dashboard/screens/DashboardScreen';

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <DashboardScreen />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
