import {
  Alert,
  Animated,
  AppState,
  BackHandler,
  Linking,
  PermissionsAndroid,
} from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import {
  SafeAreaProvider,
  SafeAreaInsetsContext,
} from 'react-native-safe-area-context';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import { VehicleStage } from '../src/features/dashboard/components/VehicleStage';
import { dashboardDevice } from '../src/features/dashboard/native/dashboardDevice';
import { DashboardScreen } from '../src/features/dashboard/screens/DashboardScreen';
import { launcher } from '../src/features/dock/applications';
import { activeMedia } from '../src/features/media/activeMedia';
import { LauncherRoot } from '../src/features/onboarding/LauncherRoot';
import { OnboardingScreen } from '../src/features/onboarding/OnboardingScreen';
import {
  decodeLauncherSnapshot,
  defaultPreferences,
  encodePreferences,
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
    hasNotificationAccess: jest.fn(),
    openAccessSettings: jest.fn().mockResolvedValue(true),
    start: jest.fn(),
    stop: jest.fn(),
    addListener: jest.fn(),
    removeListeners: jest.fn(),
  },
}));

jest.mock('../src/features/dock/applications', () => ({
  launcher: {
    readPreferences: jest.fn().mockResolvedValue('{"version":1,"pins":[]}'),
    writePreferences: jest.fn().mockResolvedValue(undefined),
  },
  discoverApps: jest.fn().mockResolvedValue([]),
}));

const read = jest.mocked(dashboardDevice!.readLauncherPreferences);
const write = jest.mocked(dashboardDevice!.writeLauncherPreferences);
const launcherStatus = jest.mocked(dashboardDevice!.getLauncherStatus);
let saved: string | null;
let tree: ReactTestRenderer | undefined;
const insets = { top: 0, bottom: 0, left: 0, right: 0 };

async function launch() {
  await act(async () => {
    tree = create(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 1280, height: 720 },
          insets,
        }}
      >
        <SafeAreaInsetsContext.Provider value={insets}>
          <ThemeProvider>
            <LauncherRoot />
          </ThemeProvider>
        </SafeAreaInsetsContext.Provider>
      </SafeAreaProvider>,
    );
  });
}

function button(label: string) {
  return tree!.root.findAll(
    node =>
      node.props.accessibilityLabel === label &&
      typeof node.props.onPress === 'function',
  )[0];
}

const press = (label: string) => act(async () => button(label).props.onPress());
const unmount = () =>
  act(async () => {
    tree?.unmount();
    tree = undefined;
  });
const screen = () => JSON.stringify(tree!.toJSON());

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  saved = null;
  read.mockImplementation(async () => saved);
  write.mockImplementation(async value => {
    saved = value;
  });
  launcherStatus.mockResolvedValue({
    location: 'denied',
    defaultHome: 'unknown',
    version: '1.0',
  });
  jest.mocked(activeMedia!.hasNotificationAccess).mockResolvedValue(false);
  const timing = Animated.timing;
  jest
    .spyOn(Animated, 'timing')
    .mockImplementation((value, config) =>
      timing(value, { ...config, useNativeDriver: false }),
    );
});

afterEach(async () => {
  await unmount();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('saved startup preference is applied only after hydration', async () => {
  let resolveRead!: (value: string) => void;
  read.mockReturnValueOnce(
    new Promise(resolve => {
      resolveRead = resolve;
    }),
  );
  await launch();
  expect(tree!.root.findAllByType(DashboardScreen)).toHaveLength(0);
  await act(async () =>
    resolveRead(
      encodePreferences({ ...defaultPreferences, startupAnimation: true }),
    ),
  );
  expect(tree!.root.findByType(VehicleStage).props.revealing).toBe(true);
  await press('Skip startup animation');
});

test('waits for hydration and loads the dashboard for a legacy preference snapshot', async () => {
  let resolveRead!: (value: string) => void;
  read.mockReturnValueOnce(
    new Promise(resolve => {
      resolveRead = resolve;
    }),
  );
  await launch();
  expect(tree!.root.findAllByType(DashboardScreen)).toHaveLength(0);
  expect(tree!.root.findAllByType(OnboardingScreen)).toHaveLength(0);

  await act(async () =>
    resolveRead(
      JSON.stringify({
        version: 1,
        theme: 'light',
        clockFormat: '12-hour',
        startupAnimation: false,
      }),
    ),
  );
  expect(tree!.root.findAllByType(OnboardingScreen)).toHaveLength(0);
  expect(tree!.root.findByType(VehicleStage).props.revealing).toBe(false);
  expect(write).not.toHaveBeenCalled();
});

test('resumes fresh setup with selections, accepts skipped permissions and starts the existing intro only after saving', async () => {
  const back = jest.spyOn(BackHandler, 'addEventListener');
  await launch();
  expect(tree!.root.findAllByType(DashboardScreen)).toHaveLength(0);
  await press('Get started');
  expect(button('Toyota Rush').props.accessibilityState.checked).toBe(true);
  expect(button('BMW M4 F82').props.accessibilityState.checked).toBe(false);
  await press('BMW M4 F82');
  expect(button('BMW M4 F82').props.accessibilityState.checked).toBe(true);
  await press('Toyota Rush');
  expect(button('Toyota Rush').props.accessibilityState.checked).toBe(true);
  await press('Continue');
  await press('Light');
  await press('12-hour');
  await act(async () => {
    expect(
      back.mock.lastCall![1]({ type: 'hardwareBackPress', timeStamp: 0 }),
    ).toBe(true);
  });
  expect(screen()).toContain('Select your vehicle');
  await press('Continue');
  await unmount();
  await launch();
  expect(button('Light').props.accessibilityState.checked).toBe(true);
  expect(button('12-hour').props.accessibilityState.checked).toBe(true);

  await press('Continue');
  expect(screen()).toContain('Permission not granted');
  expect(screen()).toContain('Notification access not granted');
  await press('Continue');
  expect(screen()).toContain('Default could not be determined');
  await press('Skip for now');
  const finish = button("Let's drive").props.onPress;
  write.mockRejectedValueOnce(new Error('write failed'));
  await act(async () => finish());
  expect(screen()).toContain('Unable to save setup.');
  expect(tree!.root.findAllByType(DashboardScreen)).toHaveLength(0);
  expect(decodeLauncherSnapshot(saved).setup).toEqual({
    kind: 'initial',
    step: 'ready',
  });

  const accountedWrites = write.mock.calls.length;
  await act(async () => {
    finish();
    finish();
  });
  expect(write).toHaveBeenCalledTimes(accountedWrites + 1);
  expect(decodeLauncherSnapshot(saved)).toEqual({
    setup: 'complete',
    preferences: {
      ...defaultPreferences,
      theme: 'light',
      clockFormat: '12-hour',
    },
  });
  expect(tree!.root.findByType(VehicleStage).props.revealing).toBe(true);

  await unmount();
  await launch();
  expect(tree!.root.findAllByType(OnboardingScreen)).toHaveLength(0);
  expect(tree!.root.findAllByType(DashboardScreen)).toHaveLength(1);
});

test('handles a blocked location prompt and refreshes actual media and home status on foreground', async () => {
  saved = encodePreferences(defaultPreferences, {
    kind: 'initial',
    step: 'permissions',
  });
  const lifecycle = jest.spyOn(AppState, 'addEventListener');
  const { ACCESS_FINE_LOCATION } = PermissionsAndroid.PERMISSIONS;
  const request = jest
    .spyOn(PermissionsAndroid, 'requestMultiple')
    .mockResolvedValue({
      [ACCESS_FINE_LOCATION]: PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN,
    } as Awaited<ReturnType<typeof PermissionsAndroid.requestMultiple>>);
  const openAppSettings = jest
    .spyOn(Linking, 'openSettings')
    .mockResolvedValue(undefined);
  const appState = (state: 'active' | 'background') =>
    act(async () =>
      lifecycle.mock.calls.forEach(([event, listener]) => {
        if (event === 'change') listener(state);
      }),
    );

  await launch();
  expect(request).not.toHaveBeenCalled();
  await press('Allow precise location');
  await press('Manage permission');
  expect(request).toHaveBeenCalledTimes(1);
  expect(openAppSettings).toHaveBeenCalledTimes(2);
  await press('Notification access');
  expect(activeMedia!.openAccessSettings).toHaveBeenCalledTimes(1);
  await appState('background');
  jest.mocked(activeMedia!.hasNotificationAccess).mockResolvedValue(true);
  launcherStatus.mockResolvedValue({
    location: 'precise',
    defaultHome: 'other',
    version: '1.0',
  });
  await appState('active');
  expect(screen()).toContain('Notification access allowed');
  expect(screen()).toContain('Precise location allowed');

  await press('Continue');
  expect(screen()).toContain('Another launcher is the default');
  await press('Choose home app');
  expect(dashboardDevice!.openDeviceSettings).toHaveBeenCalledWith('home');
  await appState('background');
  launcherStatus.mockResolvedValue({
    location: 'precise',
    defaultHome: 'selected',
    version: '1.0',
  });
  await appState('active');
  expect(screen()).toContain('Tonsu Drive is the default');
  expect(button('Continue')).toBeDefined();
});

test('confirmed setup reruns prepopulate current settings and exiting preserves launcher and dock preferences', async () => {
  const preferences = {
    ...defaultPreferences,
    startupAnimation: false,
    automaticDriving: false,
    showroomDelaySeconds: 180,
    theme: 'auto',
    clockFormat: '12-hour',
  } as const;
  saved = encodePreferences(preferences);
  const confirm = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await launch();
  await press('Tonsu Drive Settings');
  await press('System');
  await press('Run setup again');
  expect(tree!.root.findAllByType(OnboardingScreen)).toHaveLength(0);
  expect(write).not.toHaveBeenCalled();
  await act(async () => confirm.mock.lastCall![2]![1].onPress?.());
  await press('Get started');
  await press('Continue');
  expect(button('Auto').props.accessibilityState.checked).toBe(true);
  expect(button('12-hour').props.accessibilityState.checked).toBe(true);

  await unmount();
  await launch();
  expect(screen()).toContain('Appearance');
  await press('Exit setup');
  expect(decodeLauncherSnapshot(saved)).toEqual({
    setup: 'complete',
    preferences,
  });
  expect(tree!.root.findByType(VehicleStage).props.revealing).toBe(false);
  expect(launcher!.writePreferences).not.toHaveBeenCalled();
});
