import { useCallback, useState } from 'react';
import { StatusBar, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '../../components/ui/AppText';
import { useTheme } from '../../design-system/ThemeProvider';
import { spacing } from '../../design-system/tokens';
import { DashboardScreen } from '../dashboard/screens/DashboardScreen';
import { useLauncherPreferences } from '../settings/LauncherPreferencesProvider';
import { SettingsAction } from '../settings/SettingsControls';
import { OnboardingScreen } from './OnboardingScreen';

export function LauncherRoot({
  developmentMode,
}: {
  developmentMode?: boolean;
}) {
  const { colors } = useTheme();
  const { setup, saveSetup, storageError, retryLoad } =
    useLauncherPreferences();
  const [startup, setStartup] = useState<'normal' | 'skip' | 'replay'>(
    'normal',
  );

  const runSetup = useCallback(() => {
    saveSetup({ kind: 'replay', step: 'welcome' });
  }, [saveSetup]);

  const finish = useCallback(() => {
    setStartup('replay');
    saveSetup('complete');
  }, [saveSetup]);

  const exit = useCallback(() => {
    setStartup('skip');
    saveSetup('complete');
  }, [saveSetup]);

  if (storageError === 'load') {
    return (
      <SafeAreaView
        style={[styles.recovery, { backgroundColor: colors.canvasBase }]}
      >
        <StatusBar hidden />
        <AppText accessibilityRole="alert">
          Unable to load saved launcher preferences.
        </AppText>
        <SettingsAction label="Retry" onPress={retryLoad} />
      </SafeAreaView>
    );
  }

  return setup === 'complete' ? (
    <DashboardScreen
      developmentMode={developmentMode}
      onRunSetup={runSetup}
      startup={startup}
    />
  ) : (
    <OnboardingScreen setup={setup} onFinish={finish} onExit={exit} />
  );
}

const styles = StyleSheet.create({
  recovery: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
});
