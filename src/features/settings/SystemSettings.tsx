import { Alert, Platform } from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { useLauncherPreferences } from './LauncherPreferencesProvider';
import { SettingsAction, SettingsGroup, SettingsRow } from './SettingsControls';
import { useLauncherSystem } from './useLauncherSystem';
import { AppPairProbe } from './AppPairProbe';

export function SystemSettings({
  onRunSetup,
  onOpenMusic,
  onOpenMediaLibrary,
  onOpenPlayback,
  onOpenVideoPlayback,
  onOpenPerformance,
  onOpenGpsDiagnostics,
  onOpenLifecycleDiagnostics,
}: {
  onRunSetup?: () => void;
  onOpenMusic?: () => void;
  onOpenMediaLibrary?: () => void;
  onOpenPlayback?: () => void;
  onOpenPerformance?: () => void;
  onOpenGpsDiagnostics?: () => void;
  onOpenLifecycleDiagnostics?: () => void;
  onOpenVideoPlayback?: () => void;
}) {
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
        <SettingsRow
          title="Media access"
          detail={`${system.media.status}. Allow Tonsu Drive to show and control media from other apps.`}
        >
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
        {Platform.OS === 'android' && onOpenMusic && (
          <SettingsRow
            title="Tonsu Music"
            detail="Local music player for device and USB audio."
          >
            <SettingsAction label="Open Tonsu Music" onPress={onOpenMusic} />
          </SettingsRow>
        )}
      </SettingsGroup>
      {Platform.OS === 'android' && onOpenGpsDiagnostics && (
        <SettingsRow title="GPS Diagnostics">
          <SettingsAction
            label="Open GPS diagnostics"
            onPress={onOpenGpsDiagnostics}
          />
        </SettingsRow>
      )}
      {Platform.OS === 'android' && onOpenLifecycleDiagnostics && (
        <SettingsRow title="Lifecycle Diagnostics">
          <SettingsAction
            label="Open lifecycle diagnostics"
            onPress={onOpenLifecycleDiagnostics}
          />
        </SettingsRow>
      )}
      {__DEV__ && Platform.OS === 'android' && (
        <>
          {onOpenMediaLibrary && (
            <SettingsRow title="Media Library Test">
              <SettingsAction
                label="Open media library test"
                onPress={onOpenMediaLibrary}
              />
            </SettingsRow>
          )}
          {onOpenPlayback && (
            <SettingsRow title="Audio Playback Test">
              <SettingsAction
                label="Open audio playback test"
                onPress={onOpenPlayback}
              />
            </SettingsRow>
          )}
          {onOpenVideoPlayback && (
            <SettingsRow title="Video Playback Test">
              <SettingsAction
                label="Open video playback test"
                onPress={onOpenVideoPlayback}
              />
            </SettingsRow>
          )}
          {onOpenPerformance && (
            <SettingsRow title="Performance Diagnostics">
              <SettingsAction
                label="Open performance diagnostics"
                onPress={onOpenPerformance}
              />
            </SettingsRow>
          )}
          <AppPairProbe />
        </>
      )}
      {system.error && (
        <AppText accessibilityRole="alert">{system.error}</AppText>
      )}
    </>
  );
}
