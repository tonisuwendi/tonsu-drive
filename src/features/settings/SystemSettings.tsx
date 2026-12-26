import { Alert, Platform } from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { useLauncherPreferences } from './LauncherPreferencesProvider';
import { SettingsAction, SettingsGroup, SettingsRow } from './SettingsControls';
import { useLauncherSystem } from './useLauncherSystem';
import { AppPairProbe } from './AppPairProbe';

export function SystemSettings({
  onRunSetup,
  onOpenMusic,
  onOpenVideo,
  onOpenMediaLibrary,
  onOpenPlayback,
  onOpenVideoPlayback,
}: {
  onRunSetup?: () => void;
  onOpenMusic?: () => void;
  onOpenVideo?: () => void;
  onOpenMediaLibrary?: () => void;
  onOpenPlayback?: () => void;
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
        {Platform.OS === 'android' && onOpenMusic && (
          <SettingsRow
            title="Tonsu Music"
            detail="Local music player for device and USB audio."
          >
            <SettingsAction label="Open Tonsu Music" onPress={onOpenMusic} />
          </SettingsRow>
        )}
        {Platform.OS === 'android' && onOpenVideo && (
          <SettingsRow
            title="Tonsu Video"
            detail="Local video player for device and USB videos."
          >
            <SettingsAction label="Open Tonsu Video" onPress={onOpenVideo} />
          </SettingsRow>
        )}
      </SettingsGroup>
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
          <AppPairProbe />
        </>
      )}
      {system.error && (
        <AppText accessibilityRole="alert">{system.error}</AppText>
      )}
    </>
  );
}
