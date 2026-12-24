import { useRef, useState } from 'react';
import { Linking, PermissionsAndroid } from 'react-native';
import { AppText } from '../../components/ui/AppText';
import { useForegroundRefresh } from '../dashboard/hooks/useForegroundRefresh';
import { dashboardDevice } from '../dashboard/native/dashboardDevice';
import { activeMedia } from '../media/activeMedia';
import { requestPreciseLocation } from '../speed/locationPermission';
import { SettingsAction, SettingsGroup, SettingsRow } from './SettingsControls';

const locationLabels = {
  precise: 'Precise location allowed',
  approximate: 'Approximate location only',
  denied: 'Permission not granted',
};
const homeLabels = {
  selected: 'Tonsu Drive is the default',
  other: 'Another launcher is the default',
  unknown: 'Default could not be determined',
};

// Some Android settings changes finish committing after the launcher regains focus.
const statusRefreshMs = 2000;
const loadMediaAccess = () => activeMedia?.hasNotificationAccess?.();

export function SystemSettings() {
  const [error, setError] = useState<string>();
  const [requesting, setRequesting] = useState(false);
  const pending = useRef(false);
  const [locationRevision, setLocationRevision] = useState(0);
  const status = useForegroundRefresh(
    loadLauncherStatus,
    true,
    statusRefreshMs,
    locationRevision,
  );
  const mediaAccess = useForegroundRefresh(
    loadMediaAccess,
    true,
    statusRefreshMs,
  );

  async function open(
    action: () => Promise<boolean> | undefined,
    message: string,
  ) {
    setError(undefined);
    try {
      if (await action()) return;
    } catch {
      // Some Android builds restrict particular settings activities.
    }
    setError(message);
  }

  async function manageLocation() {
    if (pending.current) return;
    pending.current = true;
    setRequesting(true);
    setError(undefined);
    try {
      if (
        status?.location === 'precise' ||
        (await requestPreciseLocation()) ===
          PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN
      ) {
        await Linking.openSettings();
      }
    } catch {
      setError('Unable to manage location permission.');
    } finally {
      pending.current = false;
      setRequesting(false);
      setLocationRevision(current => current + 1);
    }
  }

  return (
    <>
      <SettingsGroup>
        <SettingsRow
          title="Location access"
          detail={
            status ? locationLabels[status.location] : 'Status unavailable'
          }
        >
          <SettingsAction
            label={
              status?.location === 'precise'
                ? 'Manage permission'
                : 'Allow precise location'
            }
            disabled={!dashboardDevice || requesting}
            onPress={manageLocation}
          />
        </SettingsRow>
        <SettingsRow
          title="Media access"
          detail={
            mediaAccess === undefined
              ? 'Status unavailable'
              : mediaAccess
              ? 'Notification access allowed'
              : 'Notification access not granted'
          }
        >
          <SettingsAction
            label="Notification access"
            disabled={!activeMedia}
            onPress={() =>
              open(
                () => activeMedia?.openAccessSettings(),
                'Unable to open notification access settings.',
              )
            }
          />
        </SettingsRow>
        <SettingsRow
          title="Default launcher"
          detail={
            status ? homeLabels[status.defaultHome] : 'Status unavailable'
          }
        >
          <SettingsAction
            label="Choose home app"
            disabled={!dashboardDevice}
            onPress={() =>
              open(
                () => dashboardDevice?.openDeviceSettings('home'),
                'Unable to open home app settings.',
              )
            }
          />
        </SettingsRow>
        <SettingsRow title="Android Settings">
          <SettingsAction
            label="Open Android Settings"
            disabled={!dashboardDevice}
            onPress={() =>
              open(
                () => dashboardDevice?.openDeviceSettings('android'),
                'Unable to open Android Settings.',
              )
            }
          />
        </SettingsRow>
      </SettingsGroup>
      {error && <AppText accessibilityRole="alert">{error}</AppText>}
    </>
  );
}

export function useApplicationVersion() {
  const status = useForegroundRefresh(loadLauncherStatus, true);
  return status?.version;
}

function loadLauncherStatus() {
  return dashboardDevice?.getLauncherStatus?.();
}
