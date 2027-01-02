import {
  Animated,
  Linking,
  Modal,
  PermissionsAndroid,
  Platform,
} from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import {
  SafeAreaInsetsContext,
  SafeAreaProvider,
} from 'react-native-safe-area-context';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import { formatClock } from '../src/features/dashboard/hooks/useClock';
import { dashboardDevice } from '../src/features/dashboard/native/dashboardDevice';
import { DashboardScreen } from '../src/features/dashboard/screens/DashboardScreen';
import { MediaPanel } from '../src/features/dashboard/components/MediaPanel';
import {
  Speedometer,
  SpeedometerFace,
} from '../src/features/dashboard/components/Speedometer';
import { VehicleStage } from '../src/features/dashboard/components/VehicleStage';
import { noDrivingInformation } from '../src/features/driving/drivingInformation';
import { useGpsSpeed } from '../src/features/speed/useGpsSpeed';
import { monotonicNow } from '../src/features/speed/monotonicTime';
import { gpsSpeed } from '../src/features/speed/gpsSpeed';
import { activeMedia } from '../src/features/media/activeMedia';
import {
  decodePreferences,
  decodeLauncherSnapshot,
  defaultPreferences,
  encodePreferences,
  resolveTheme,
} from '../src/features/settings/preferences';

jest.mock('../src/features/dashboard/native/dashboardDevice', () => ({
  dashboardDevice: {
    readLauncherPreferences: jest.fn(),
    writeLauncherPreferences: jest.fn(),
    getLauncherStatus: jest.fn(),
    getDeviceStatus: jest.fn().mockResolvedValue(undefined),
    openDeviceSettings: jest.fn().mockResolvedValue(true),
  },
}));

jest.mock('../src/features/media/activeMedia', () => ({
  activeMedia: {
    hasNotificationAccess: jest.fn().mockResolvedValue(true),
    openAccessSettings: jest.fn().mockResolvedValue(true),
    start: jest.fn(),
    stop: jest.fn(),
    addListener: jest.fn(),
    removeListeners: jest.fn(),
  },
}));

jest.mock('../src/features/speed/useGpsSpeed');
jest.mock('../src/features/speed/gpsSpeed', () => ({
  ...jest.requireActual('../src/features/speed/gpsSpeed'),
  gpsSpeed: {
    getDiagnostics: jest.fn().mockResolvedValue(
      JSON.stringify({
        permission: 'Precise granted',
        provider: 'gps',
        providerEnabled: true,
        receivingUpdates: true,
        updateCount: 3,
        lastFixAgeMs: 100,
        horizontalAccuracyM: 0.5,
        hasSpeed: true,
        rawSpeedMps: 5.5,
        speedAccuracyMps: null,
        validatedKmh: 19.8,
        validationStatus: 'available',
        rejectionReason: null,
      }),
    ),
    copyDiagnostics: jest.fn(),
  },
}));
const gps = jest.mocked(useGpsSpeed);
const read = jest.mocked(dashboardDevice!.readLauncherPreferences);
const write = jest.mocked(dashboardDevice!.writeLauncherPreferences);
const launcherStatus = jest.mocked(dashboardDevice!.getLauncherStatus);

const app = () => (
  <SafeAreaProvider
    initialMetrics={{
      frame: { x: 0, y: 0, width: 1280, height: 720 },
      insets: { top: 0, bottom: 0, left: 0, right: 0 },
    }}
  >
    <SafeAreaInsetsContext.Provider
      value={{ top: 0, bottom: 0, left: 0, right: 0 }}
    >
      <ThemeProvider>
        <DashboardScreen />
      </ThemeProvider>
    </SafeAreaInsetsContext.Provider>
  </SafeAreaProvider>
);

let tree: ReactTestRenderer;
function button(label: string) {
  return tree.root.findAll(
    node =>
      node.props.accessibilityLabel === label &&
      typeof node.props.onPress === 'function',
  )[0];
}
const press = (label: string) => act(async () => button(label).props.onPress());
const toggle = (label: string, value: boolean) =>
  act(async () =>
    tree.root
      .findAll(
        node =>
          node.props.accessibilityLabel === label &&
          typeof node.props.onValueChange === 'function',
      )[0]
      .props.onValueChange(value),
  );

const unavailable: ReturnType<typeof useGpsSpeed> = {
  status: 'unavailable',
  reading: null,
  sample: null,
  drivingInformation: noDrivingInformation,
  action: undefined,
  actionLabel: 'Enable precise location',
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  const timing = Animated.timing;
  jest
    .spyOn(Animated, 'timing')
    .mockImplementation((value, config) =>
      timing(value, { ...config, useNativeDriver: false }),
    );
  gps.mockReturnValue(unavailable);
  read.mockResolvedValue(
    encodePreferences({ ...defaultPreferences, startupAnimation: false }),
  );
  write.mockResolvedValue();
  launcherStatus.mockResolvedValue({
    location: 'denied',
    defaultHome: 'other',
    version: '1.0',
  });
});

afterEach(async () => {
  await act(async () => tree?.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('hydrates before showing the dashboard and persists settings from the dock across remounts', async () => {
  let finishRead!: (raw: string) => void;
  read.mockReturnValueOnce(
    new Promise(resolve => {
      finishRead = resolve;
    }),
  );
  await act(async () => {
    tree = create(app());
  });
  expect(tree.root.findAllByType(DashboardScreen)).toHaveLength(0);
  await act(async () =>
    finishRead(
      encodePreferences({
        ...defaultPreferences,
        startupAnimation: false,
        theme: 'light',
      }),
    ),
  );
  expect(tree.root.findByType(VehicleStage).props.revealing).toBe(false);

  await press('Tonsu Drive Settings');
  expect(JSON.stringify(tree.toJSON())).toContain('Toyota Rush');
  expect(JSON.stringify(tree.toJSON())).toContain('BMW M4 F82');
  await press('BMW M4 F82');
  expect(button('BMW M4 F82').props.accessibilityState.checked).toBe(true);
  await press('Appearance');
  expect(button('Light').props.accessibilityState.checked).toBe(true);
  await press('Dark');
  await press('12-hour');
  await press('Startup & Driving');
  await toggle('Startup Animation on Wake', true);
  await toggle('Force startup animation', true);
  await toggle('Force dashboard animations', true);
  await toggle('Automatic driving mode', false);
  await press('30 seconds');
  expect(button('30 seconds').props.accessibilityState.checked).toBe(true);
  const saved = write.mock.lastCall![0];
  expect(decodePreferences(saved)).toEqual({
    ...defaultPreferences,
    vehicle: 'bmw-m4-f82',
    startupAnimation: false,
    startupAnimationOnWake: true,
    theme: 'dark',
    clockFormat: '12-hour',
    forceStartupAnimation: true,
    forceDashboardAnimations: true,
    automaticDriving: false,
    showroomDelaySeconds: 30,
  });
  expect(gps).toHaveBeenLastCalledWith(true);
  const settingsModal = tree.root
    .findAllByType(Modal)
    .find(node => node.props.visible)!;
  await act(async () => settingsModal.props.onRequestClose());
  expect(button('Appearance')).toBeUndefined();
  expect(JSON.stringify(tree.toJSON())).toContain('BMW M4');

  read.mockResolvedValue(saved);
  await act(async () => tree.unmount());
  await act(async () => {
    tree = create(app());
  });
  expect(JSON.stringify(tree.toJSON())).toContain('BMW M4');
  await press('Tonsu Drive Settings');
  expect(button('BMW M4 F82').props.accessibilityState.checked).toBe(true);
  await press('Toyota Rush');
  expect(button('Toyota Rush').props.accessibilityState.checked).toBe(true);
  await press('Appearance');
  expect(button('12-hour').props.accessibilityState.checked).toBe(true);
  expect(button('Dark').props.accessibilityState.checked).toBe(true);
  await press('Startup & Driving');
  expect(button('30 seconds').props.accessibilityState.checked).toBe(true);
  await press('Replay animation');
  expect(tree.root.findByType(VehicleStage).props.revealing).toBe(true);
  expect(button('Appearance')).toBeUndefined();
  expect(decodePreferences(write.mock.lastCall![0]).startupAnimation).toBe(
    false,
  );
});

test('disabling automatic driving returns to showroom and still accepts GPS speed', async () => {
  await act(async () => {
    tree = create(app());
  });
  const stage = tree.root.findByType(VehicleStage);
  const feedGps = async () => {
    await act(async () => {
      jest.advanceTimersByTime(1000);
      const receivedAt = monotonicNow();
      gps.mockReturnValue({
        ...unavailable,
        status: 'available',
        sample: { kmh: 4, receivedAt, validUntil: receivedAt + 3000 },
        reading: { kind: 'verified', kmh: 4, source: 'GPS speed' },
      });
      tree.update(app());
    });
  };
  for (let second = 0; second < 3; second++) await feedGps();
  expect(stage.props.scene.phase).toBe('transitioning');
  await act(async () => jest.advanceTimersByTime(1600));
  expect(stage.props.scene.phase).toBe('driving');
  const closeSettings = () =>
    act(async () =>
      tree.root
        .findAllByType(Modal)
        .find(node => node.props.visible)!
        .props.onRequestClose(),
    );
  const openDashboardSettings = async () => {
    await press('Tonsu Drive Settings');
    await press('Dashboard');
  };
  await openDashboardSettings();
  expect(stage.props.visible).toBe(false);
  await press('Media Focus');
  await press('Digital');
  await closeSettings();
  expect(
    tree.root.findAllByProps({ accessibilityLabel: 'Course unavailable' })
      .length,
  ).toBeGreaterThan(0);
  await openDashboardSettings();
  await toggle('Show compass', false);
  await closeSettings();
  expect(
    tree.root.findAllByProps({ accessibilityLabel: 'Course unavailable' }),
  ).toHaveLength(0);
  await openDashboardSettings();
  await toggle('Show elevation', false);
  await toggle('Show GPS status', false);
  await closeSettings();
  expect(
    tree.root.findAllByProps({ testID: 'driving-information' }),
  ).toHaveLength(0);
  expect(decodePreferences(write.mock.lastCall![0])).toMatchObject({
    showCompass: false,
    showElevation: false,
    showGpsStatus: false,
  });
  await openDashboardSettings();
  await toggle('Show GPS status', true);
  await closeSettings();
  expect(
    tree.root.findAllByProps({ testID: 'driving-information' }).length,
  ).toBeGreaterThan(0);
  expect(stage.props.scene.phase).toBe('driving');
  expect(
    tree.root
      .findAllByType(SpeedometerFace)
      .find(face => !face.props.illustration)?.props.instrumentStyle,
  ).toBe('digital');
  await press('Tonsu Drive Settings');
  await press('Startup & Driving');
  await toggle('Automatic driving mode', false);
  await act(async () => jest.advanceTimersByTime(1000));
  expect(stage.props.scene.phase).toBe('showroom');
  for (let second = 0; second < 3; second++) await feedGps();
  expect(stage.props.scene.phase).toBe('showroom');
  expect(gps).toHaveBeenLastCalledWith(true);
});

test('Android System opens the debug diagnostics screen without starting monitoring', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  await act(async () => {
    tree = create(app());
  });
  await press('Tonsu Drive Settings');
  await press('System');
  await press('Open performance diagnostics');
  expect(JSON.stringify(tree.toJSON())).toContain('Monitoring paused');
  await press('Back to System');
  expect(button('Open performance diagnostics')).toBeDefined();
});

test('GPS diagnostics shows optional accuracy as unavailable and copies no coordinates', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  await act(async () => {
    tree = create(app());
  });
  await press('Tonsu Drive Settings');
  await press('System');
  await press('Open GPS diagnostics');
  const screen = JSON.stringify(tree.toJSON());
  expect(screen).toContain('GPS Diagnostics');
  expect(screen).toContain('Precise granted');
  expect(screen).toContain('19.8 km/h');
  expect(screen).toContain('Unavailable');
  await press('Copy Summary');
  const summary = jest.mocked(gpsSpeed!.copyDiagnostics).mock.calls[0][0];
  expect(summary).toContain('Speed accuracy: Unavailable');
  expect(summary).toContain('Movement evidence: Unknown');
  expect(summary).not.toMatch(/latitude|longitude|coordinates/i);
});

test('system and about actions use Android status, settings intents and project links', async () => {
  const request = jest
    .spyOn(PermissionsAndroid, 'requestMultiple')
    .mockResolvedValue(
      Object.fromEntries(
        Object.values(PermissionsAndroid.PERMISSIONS).map(permission => [
          permission,
          PermissionsAndroid.RESULTS.GRANTED,
        ]),
      ) as Awaited<ReturnType<typeof PermissionsAndroid.requestMultiple>>,
    );
  const link = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await act(async () => {
    tree = create(app());
  });
  await press('Tonsu Drive Settings');
  await press('System');
  expect(JSON.stringify(tree.toJSON())).toContain('Permission not granted');
  expect(JSON.stringify(tree.toJSON())).toContain(
    'Notification access allowed',
  );
  expect(JSON.stringify(tree.toJSON())).toContain(
    'Another launcher is the default',
  );
  jest.mocked(activeMedia!.hasNotificationAccess).mockResolvedValueOnce(false);
  await act(async () => jest.advanceTimersByTime(2000));
  expect(JSON.stringify(tree.toJSON())).toContain(
    'Notification access not granted',
  );
  launcherStatus.mockResolvedValue({
    location: 'precise',
    defaultHome: 'other',
    version: '1.0',
  });
  await press('Allow precise location');
  expect(request).toHaveBeenCalledWith([
    PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
  ]);
  expect(JSON.stringify(tree.toJSON())).toContain('Precise location allowed');
  await press('Notification access');
  await press('Choose home app');
  await press('Open Android Settings');
  expect(activeMedia!.openAccessSettings).toHaveBeenCalledTimes(1);
  expect(dashboardDevice!.openDeviceSettings).toHaveBeenNthCalledWith(
    1,
    'home',
  );
  expect(dashboardDevice!.openDeviceSettings).toHaveBeenNthCalledWith(
    2,
    'android',
  );
  await press('About');
  expect(JSON.stringify(tree.toJSON())).toContain('Version 1.0');
  await press('Open GitHub repository');
  await press('Read license');
  expect(link.mock.calls).toEqual([
    ['https://github.com/tonisuwendi/tonsu-drive'],
    ['https://github.com/tonisuwendi/tonsu-drive/blob/HEAD/LICENSE'],
  ]);
});

test('partial, malformed and unsupported preferences fall back to valid defaults', () => {
  expect(decodePreferences(null).startupAnimationOnWake).toBe(false);
  expect(decodePreferences('{"version":1}').startupAnimationOnWake).toBe(false);
  expect(
    decodePreferences('{"version":1,"startupAnimationOnWake":"true"}')
      .startupAnimationOnWake,
  ).toBe(false);
  expect(decodePreferences(null).forceStartupAnimation).toBe(false);
  expect(decodePreferences('{"version":1}').forceStartupAnimation).toBe(false);
  expect(
    decodePreferences('{"version":1,"forceStartupAnimation":"true"}')
      .forceStartupAnimation,
  ).toBe(false);
  expect(decodePreferences(null).forceDashboardAnimations).toBe(false);
  expect(decodePreferences('{"version":1}').forceDashboardAnimations).toBe(
    false,
  );
  expect(
    decodePreferences('{"version":1,"forceDashboardAnimations":"true"}')
      .forceDashboardAnimations,
  ).toBe(false);
  expect(
    decodePreferences(
      '{"version":1,"forceStartupAnimation":true,"theme":"light"}',
    ),
  ).toEqual({
    ...defaultPreferences,
    forceStartupAnimation: true,
    forceDashboardAnimations: false,
    theme: 'light',
  });
  expect(decodePreferences('broken')).toEqual(defaultPreferences);
  expect(decodePreferences('{"version":2,"theme":"light"}')).toEqual(
    defaultPreferences,
  );
  expect(
    decodePreferences(
      '{"version":1,"theme":"auto","startupAnimation":false,"clockFormat":12,"showroomDelaySeconds":13,"vehicle":"missing"}',
    ),
  ).toEqual({
    ...defaultPreferences,
    theme: 'auto',
    startupAnimation: false,
  });
});

test('local Auto theme boundaries and 12-hour formatting handle midnight and noon', () => {
  const at = (hour: number) => new Date(2026, 0, 1, hour, 5);
  expect([5, 6, 17, 18].map(hour => resolveTheme('auto', at(hour)))).toEqual([
    'dark',
    'light',
    'light',
    'dark',
  ]);
  expect(formatClock(at(0), '12-hour')).toMatchObject({
    time: '12:05',
    period: 'AM',
  });
  expect(formatClock(at(12), '12-hour')).toMatchObject({
    time: '12:05',
    period: 'PM',
  });
  expect(formatClock(at(18), '24-hour')).toMatchObject({
    time: '18:05',
    period: undefined,
  });
});

test('dashboard previews and appearance update the live composition and reset only personalization', async () => {
  const existing = {
    ...defaultPreferences,
    theme: 'light',
    clockFormat: '12-hour',
    startupAnimation: false,
    automaticDriving: false,
    showroomDelaySeconds: 180,
  } as const;
  read.mockResolvedValue(encodePreferences(existing));
  await act(async () => {
    tree = create(app());
  });
  const stage = tree.root.findByType(VehicleStage);
  const mediaStarts = jest.mocked(activeMedia!.start).mock.calls.length;
  await press('Tonsu Drive Settings');
  await press('Dashboard');
  expect(button('Signature').props.accessibilityState.checked).toBe(true);
  expect(button('Modern Arc').props.accessibilityState.checked).toBe(true);
  expect(jest.mocked(activeMedia!.start)).toHaveBeenCalledTimes(mediaStarts);
  await press('Media Focus');
  await press('Analog');
  expect(tree.root.findByType(MediaPanel).props.featured).toBe(true);
  await press('Minimal');
  expect(tree.root.findAllByType(MediaPanel)).toHaveLength(0);
  expect(tree.root.findAllByType(Speedometer)).toHaveLength(0);
  expect(stage.props.scene.phase).toBe('showroom');
  await press('Appearance');
  await press('Violet');
  await press('Large');
  await press('Show');

  const customized = write.mock.lastCall![0];
  expect(decodeLauncherSnapshot(customized)).toEqual({
    setup: 'complete',
    preferences: {
      ...existing,
      dashboardLayout: 'minimal',
      speedometerStyle: 'analog',
      accentColor: 'violet',
      dockIconSize: 'large',
      dockLabelsVisible: true,
    },
  });
  expect(tree.root.findAllByType(Speedometer)).toHaveLength(0);

  read.mockResolvedValue(customized);
  await act(async () => tree.unmount());
  await act(async () => {
    tree = create(app());
  });
  expect(tree.root.findAllByType(MediaPanel)).toHaveLength(0);
  expect(tree.root.findAllByType(Speedometer)).toHaveLength(0);
  await press('Tonsu Drive Settings');
  await press('Dashboard');
  expect(button('Analog').props.accessibilityState.checked).toBe(true);
  const beforeReset = write.mock.calls.length;
  await press('Reset dashboard personalization');
  await press('Cancel reset');
  expect(write).toHaveBeenCalledTimes(beforeReset);
  await press('Reset dashboard personalization');
  await press('Confirm reset');
  expect(write).toHaveBeenCalledTimes(beforeReset + 1);
  expect(decodeLauncherSnapshot(write.mock.lastCall![0])).toEqual({
    setup: 'complete',
    preferences: existing,
  });
});

test('old snapshots and invalid personalization values use the original appearance', () => {
  const legacy = { version: 1, theme: 'light', setup: 'complete' };
  const expected = { ...defaultPreferences, theme: 'light' };
  expect(decodePreferences(JSON.stringify(legacy))).toEqual(expected);
  expect(
    decodePreferences(
      JSON.stringify({
        ...legacy,
        dashboardLayout: 'driving',
        speedometerStyle: 'retro',
        accentColor: 'orange',
        dockIconSize: 44,
        dockLabelsVisible: 'yes',
      }),
    ),
  ).toEqual(expected);
});
