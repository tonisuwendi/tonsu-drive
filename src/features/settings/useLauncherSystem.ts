import { useCallback, useRef, useState } from 'react';
import { Linking, PermissionsAndroid } from 'react-native';
import { useForegroundRefresh } from '../dashboard/hooks/useForegroundRefresh';
import { dashboardDevice } from '../dashboard/native/dashboardDevice';
import { activeMedia } from '../media/activeMedia';
import { requestPreciseLocation } from '../speed/locationPermission';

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
const loadLauncherStatus = () => dashboardDevice?.getLauncherStatus?.();

export function useLauncherSystem({
  permissions,
  home,
}: {
  permissions: boolean;
  home: boolean;
}) {
  const [error, setError] = useState<string>();
  const clearError = useCallback(() => setError(undefined), []);
  const [requesting, setRequesting] = useState(false);
  const [manageInSettings, setManageInSettings] = useState(false);
  const pending = useRef(false);
  const [locationRevision, setLocationRevision] = useState(0);
  const status = useForegroundRefresh(
    loadLauncherStatus,
    permissions || home,
    statusRefreshMs,
    locationRevision,
  );
  const mediaAccess = useForegroundRefresh(
    loadMediaAccess,
    permissions,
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
      if (manageInSettings || status?.location === 'precise') {
        await Linking.openSettings();
      } else if (
        (await requestPreciseLocation()) ===
        PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN
      ) {
        setManageInSettings(true);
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

  return {
    error,
    clearError,
    requesting,
    location: {
      status: status ? locationLabels[status.location] : 'Status unavailable',
      granted: status?.location === 'precise',
      label:
        manageInSettings || status?.location === 'precise'
          ? 'Manage permission'
          : 'Allow precise location',
      disabled: !dashboardDevice || requesting,
      onPress: manageLocation,
    },
    media: {
      status:
        mediaAccess === undefined
          ? 'Status unavailable'
          : mediaAccess
          ? 'Notification access allowed'
          : 'Notification access not granted',
      granted: mediaAccess === true,
      label: 'Notification access',
      disabled: !activeMedia,
      onPress: () =>
        open(
          () => activeMedia?.openAccessSettings(),
          'Unable to open notification access settings.',
        ),
    },
    home: {
      status: status ? homeLabels[status.defaultHome] : 'Status unavailable',
      granted: status?.defaultHome === 'selected',
      label: 'Choose home app',
      disabled: !dashboardDevice,
      onPress: () =>
        open(
          () => dashboardDevice?.openDeviceSettings('home'),
          'Unable to open home app settings.',
        ),
    },
    android: {
      label: 'Open Android Settings',
      disabled: !dashboardDevice,
      onPress: () =>
        open(
          () => dashboardDevice?.openDeviceSettings('android'),
          'Unable to open Android Settings.',
        ),
    },
  };
}

export function useApplicationVersion() {
  const status = useForegroundRefresh(loadLauncherStatus, true);
  return status?.version;
}
