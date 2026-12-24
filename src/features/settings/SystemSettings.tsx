import { Alert, Platform } from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { useLauncherPreferences } from './LauncherPreferencesProvider';
import { SettingsAction, SettingsGroup, SettingsRow } from './SettingsControls';
import { useLauncherSystem } from './useLauncherSystem';
import { AppPairProbe } from './AppPairProbe';

export function SystemSettings({ onRunSetup }: { onRunSetup?: () => void }) {
  const { savingSetup } = useLauncherPreferences();
  const system = useLauncherSystem({ permissions: true, home: true });

  function confirmSetup() {
    if (!onRunSetup) return;
    Alert.alert(
      'Run setup again?',
      'Setup opens with your current vehicle, theme, and clock format.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Run setup', onPress: onRunSetup },
      ],
      { cancelable: true },
    );
  }

  return (
    <>
      <SettingsGroup>
        <SettingsRow title="Location access" detail={system.location.status}>
          <SettingsAction {...system.location} />
        </SettingsRow>
        <SettingsRow title="Media access" detail={system.media.status}>
          <SettingsAction {...system.media} />
        </SettingsRow>
        <SettingsRow title="Default launcher" detail={system.home.status}>
          <SettingsAction {...system.home} />
        </SettingsRow>
        <SettingsRow title="Android Settings">
          <SettingsAction {...system.android} />
        </SettingsRow>
        {onRunSetup && (
          <SettingsRow title="Launcher setup">
            <SettingsAction
              label="Run setup again"
              onPress={confirmSetup}
              disabled={savingSetup}
            />
          </SettingsRow>
        )}
      </SettingsGroup>
      {__DEV__ && Platform.OS === 'android' && <AppPairProbe />}
      {system.error && (
        <AppText accessibilityRole="alert">{system.error}</AppText>
      )}
    </>
  );
}
