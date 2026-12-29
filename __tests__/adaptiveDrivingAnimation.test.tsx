import {
  AccessibilityInfo,
  Animated,
  AppState,
  Modal,
  Switch,
} from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import { DashboardScreen } from '../src/features/dashboard/screens/DashboardScreen';
import { VehicleStage } from '../src/features/dashboard/components/VehicleStage';
import { EnvironmentLayer } from '../src/features/dashboard/scene/EnvironmentLayer';
import { DepartureScene } from '../src/features/dashboard/scene/DepartureScene';
import { DrivingInformationPanel } from '../src/features/driving/DrivingInformationPanel';
import { LauncherPreferencesProvider } from '../src/features/settings/LauncherPreferencesProvider';
import { dashboardDevice } from '../src/features/dashboard/native/dashboardDevice';
import {
  defaultPreferences,
  encodePreferences,
} from '../src/features/settings/preferences';
import { noDrivingInformation } from '../src/features/driving/drivingInformation';
import { useGpsSpeed } from '../src/features/speed/useGpsSpeed';
import { monotonicNow } from '../src/features/speed/monotonicTime';

jest.mock('../src/features/speed/useGpsSpeed');
jest.mock('../src/features/dashboard/native/dashboardDevice', () => ({
  dashboardDevice: {
    readLauncherPreferences: jest.fn(),
    writeLauncherPreferences: jest.fn().mockResolvedValue(undefined),
    getDeviceStatus: jest.fn().mockResolvedValue({
      wifi: 'In use',
      bluetooth: 'Off',
      location: 'Off',
    }),
    setWindowBarMode: jest.fn(),
    setWindowBarAppearance: jest.fn(),
  },
}));
const gps = jest.mocked(useGpsSpeed);
const readPrefs = jest.mocked(dashboardDevice!.readLauncherPreferences!);
const writePrefs = jest.mocked(dashboardDevice!.writeLauncherPreferences!);

const screen = (
  developmentMode = false,
  startup: 'normal' | 'skip' | 'replay' = 'skip',
) => (
  <SafeAreaInsetsContext.Provider
    value={{ top: 0, bottom: 24, left: 0, right: 0 }}
  >
    <LauncherPreferencesProvider>
      <ThemeProvider>
        <DashboardScreen developmentMode={developmentMode} startup={startup} />
      </ThemeProvider>
    </LauncherPreferencesProvider>
  </SafeAreaInsetsContext.Provider>
);

const RoadScene = (
  EnvironmentLayer as unknown as { type: typeof EnvironmentLayer }
).type;
const DrivingInstrument = (
  DrivingInformationPanel as unknown as { type: typeof DrivingInformationPanel }
).type;

describe('Adaptive driving animation integration', () => {
  let tree: ReactTestRenderer | undefined;
  let source: ReturnType<typeof useGpsSpeed>;

  beforeEach(() => {
    jest.useFakeTimers();
    readPrefs.mockResolvedValue(encodePreferences(defaultPreferences));
    writePrefs.mockClear();
    jest
      .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
      .mockResolvedValue(false);
    const timing = Animated.timing;
    jest
      .spyOn(Animated, 'timing')
      .mockImplementation((value, config) =>
        timing(value, { ...config, useNativeDriver: false }),
      );
    source = {
      status: 'unavailable',
      reading: null,
      sample: null,
      drivingInformation: noDrivingInformation,
      action: undefined,
      actionLabel: 'Enable precise location',
    };
    gps.mockImplementation(() => source);
  });

  afterEach(async () => {
    await act(() => tree?.unmount());
    tree = undefined;
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  const advance = async (ms: number) => {
    await act(async () => {
      jest.advanceTimersByTime(ms);
    });
  };

  const emitFix = async (kmh: number | null) => {
    await advance(1000);
    const receivedAt = monotonicNow();
    if (kmh === null) {
      source.status = 'unavailable';
      source.reading = null;
      source.sample = null;
    } else {
      source.status = 'available';
      source.reading = { kind: 'verified', kmh, source: 'GPS speed' };
      source.sample = { kmh, receivedAt, validUntil: receivedAt + 3000 };
    }
    await act(async () => {
      tree!.update(screen());
    });
  };

  test('passes speed updates in Driving, stops on 0 or stale GPS, stays null in Showroom, and handles return', async () => {
    await act(async () => {
      tree = create(screen());
    });

    const stage = () => tree!.root.findByType(VehicleStage);
    const env = () => tree!.root.findByType(RoadScene);

    // In Showroom: inactive and speedKmh is null even as GPS fixes arrive.
    expect(stage().props.scene.phase).toBe('showroom');
    expect(stage().props.speedKmh).toBeNull();
    expect(env().props.active).toBe(false);

    // 2s of >= 3 km/h confirms movement and enters transitioning -> driving.
    await emitFix(10);
    expect(stage().props.speedKmh).toBeNull();
    await emitFix(10);
    await emitFix(10);
    expect(stage().props.scene.phase).toBe('transitioning');
    expect(stage().props.speedKmh).toBe(10);
    expect(env().props.active).toBe(true);

    await advance(3000);
    expect(stage().props.scene.phase).toBe('driving');
    expect(stage().props.speedKmh).toBe(10);

    // Representative speed changes propagate to EnvironmentLayer without unmounting it.
    const envInstance = env();
    for (const kmh of [20, 40, 80, 120, 60, 15]) {
      await emitFix(kmh);
      expect(env()).toBe(envInstance);
      expect(env().props.speedKmh).toBe(kmh);
      expect(env().props.active).toBe(true);
    }

    // Stale / unavailable GPS while remaining in Driving clears road speed target.
    await emitFix(null);
    expect(stage().props.scene.phase).toBe('driving');
    expect(env().props.speedKmh).toBeNull();

    // Fresh movement resumes speed updates.
    await emitFix(40);
    await emitFix(40);
    await emitFix(40);
    expect(env().props.speedKmh).toBe(40);

    // Stationary vehicle while remaining in Driving mode clears road speed target.
    await emitFix(0);
    expect(stage().props.scene).toEqual({
      phase: 'driving',
      motion: 'stopped',
    });
    expect(env().props.speedKmh).toBeNull();

    // Continuous 60s stop returns to Showroom and deactivates road animation.
    for (let s = 0; s < 60; s++) await emitFix(0);
    expect(stage().props.scene.phase).toBe('returning');
    expect(env().props.speedKmh).toBeNull();

    await advance(1000);
    expect(stage().props.scene.phase).toBe('showroom');
    expect(env().props.active).toBe(false);
    expect(env().props.speedKmh).toBeNull();
  });

  test('propagates dashboard visibility and reduced-motion changes to EnvironmentLayer', async () => {
    const reduceMotionListeners: Array<(enabled: boolean) => void> = [];
    const appStateListeners: Array<(state: string) => void> = [];
    jest
      .spyOn(AccessibilityInfo, 'addEventListener')
      .mockImplementation((_event, handler) => {
        const fn = handler as (enabled: boolean) => void;
        reduceMotionListeners.push(fn);
        return {
          remove: () => {
            const index = reduceMotionListeners.indexOf(fn);
            if (index >= 0) reduceMotionListeners.splice(index, 1);
          },
        };
      });
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_event, handler) => {
        const fn = handler as (state: string) => void;
        appStateListeners.push(fn);
        return {
          remove: () => {
            const index = appStateListeners.indexOf(fn);
            if (index >= 0) appStateListeners.splice(index, 1);
          },
        };
      });

    await act(async () => {
      tree = create(screen());
    });

    await emitFix(40);
    await emitFix(40);
    await emitFix(40);
    await advance(3000);

    const env = () => tree!.root.findByType(RoadScene);
    expect(env().props.visible).toBe(true);
    expect(env().props.reducedMotion).toBe(false);

    // App background suspends EnvironmentLayer visibility.
    await act(async () => {
      [...appStateListeners].forEach(fn => fn('background'));
    });
    expect(env().props.visible).toBe(false);

    await act(async () => {
      [...appStateListeners].forEach(fn => fn('active'));
    });
    expect(env().props.visible).toBe(true);

    // Reduced motion updates even while already in Driving mode.
    await act(async () => {
      [...reduceMotionListeners].forEach(fn => fn(true));
    });
    expect(env().props.reducedMotion).toBe(true);

    await act(async () => {
      [...reduceMotionListeners].forEach(fn => fn(false));
    });
    expect(env().props.reducedMotion).toBe(false);
  });

  test('keeps Preview Drive isolated from GPS speed updates', async () => {
    await act(async () => {
      tree = create(screen(true));
    });
    await act(async () => {
      tree!.root
        .findByProps({ testID: 'start-driving-preview' })
        .props.onPress();
    });
    await advance(3000);

    const env = tree!.root.findByType(RoadScene);
    expect(env.props.previewStart).toEqual(expect.any(Number));
    expect(env.props.active).toBe(true);
    expect(env.props.speedKmh).toBeNull();
  });

  test('fallback road loop speeds up proportionally, preserves phase, and stops when idle or hidden', async () => {
    const departure = {
      progress: new Animated.Value(2500),
      active: true,
      reduced: false,
      onLoad: jest.fn(),
      onError: jest.fn(),
    };
    const renderEnv = (props: {
      active: boolean;
      speedKmh: number | null;
      visible?: boolean;
      reducedMotion?: boolean;
    }) => (
      <ThemeProvider>
        <EnvironmentLayer
          width={1280}
          height={720}
          departure={departure}
          driving
          visible={props.visible ?? true}
          active={props.active}
          speedKmh={props.speedKmh}
          reducedMotion={props.reducedMotion ?? false}
        />
      </ThemeProvider>
    );

    const rafSpy = jest.spyOn(globalThis, 'requestAnimationFrame');

    await act(async () => {
      tree = create(renderEnv({ active: true, speedKmh: 20 }));
    });
    const framesAtStart = rafSpy.mock.calls.length;
    expect(framesAtStart).toBeGreaterThan(0);

    await advance(1500);
    const framesAfter20 = rafSpy.mock.calls.length;
    expect(framesAfter20).toBeGreaterThan(framesAtStart);

    // Changing speed keeps the existing rAF loop running without restarting it.
    await act(async () => {
      tree!.update(renderEnv({ active: true, speedKmh: 80 }));
    });
    expect(rafSpy.mock.calls.length).toBe(framesAfter20);
    await advance(1000);

    // Hiding the dashboard stops scheduling frames immediately.
    await act(async () => {
      tree!.update(renderEnv({ active: true, speedKmh: 80, visible: false }));
    });
    const framesWhenHidden = rafSpy.mock.calls.length;
    await advance(1000);
    expect(rafSpy.mock.calls.length).toBe(framesWhenHidden);

    // Returning to visible resumes, then stale/null GPS decelerates to 0 and halts frames.
    await act(async () => {
      tree!.update(renderEnv({ active: true, speedKmh: 80, visible: true }));
    });
    await advance(200);
    await act(async () => {
      tree!.update(renderEnv({ active: true, speedKmh: null, visible: true }));
    });
    await advance(3000);
    const framesAfterStop = rafSpy.mock.calls.length;
    await advance(1000);
    expect(rafSpy.mock.calls.length).toBe(framesAfterStop);
  });

  test.each<{
    label: string;
    systemReduced: boolean;
    forceDashboard: boolean;
    expectDepartureScene: boolean;
    expectSceneDuration: number;
    expectReturnDuration: number;
    expectRoadRuns: boolean;
  }>([
    {
      label: 'Reduce Motion OFF, Force dashboard animations OFF',
      systemReduced: false,
      forceDashboard: false,
      expectDepartureScene: true,
      expectSceneDuration: 600,
      expectReturnDuration: 700,
      expectRoadRuns: true,
    },
    {
      label: 'Reduce Motion ON, Force dashboard animations OFF',
      systemReduced: true,
      forceDashboard: false,
      expectDepartureScene: false,
      expectSceneDuration: 0,
      expectReturnDuration: 0,
      expectRoadRuns: false,
    },
    {
      label: 'Reduce Motion ON, Force dashboard animations ON',
      systemReduced: true,
      forceDashboard: true,
      expectDepartureScene: true,
      expectSceneDuration: 600,
      expectReturnDuration: 700,
      expectRoadRuns: true,
    },
  ])(
    'scoped dashboard override: $label',
    async ({
      systemReduced,
      forceDashboard,
      expectDepartureScene,
      expectSceneDuration,
      expectReturnDuration,
      expectRoadRuns,
    }) => {
      jest
        .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
        .mockResolvedValue(systemReduced);
      readPrefs.mockResolvedValue(
        encodePreferences({
          ...defaultPreferences,
          forceDashboardAnimations: forceDashboard,
        }),
      );
      const timingSpy = jest.mocked(Animated.timing);
      const rafSpy = jest.spyOn(globalThis, 'requestAnimationFrame');

      await act(async () => {
        tree = create(screen());
      });

      // Verify DepartureScene mount eligibility while in Showroom.
      expect(tree!.root.findAllByType(DepartureScene)).toHaveLength(
        expectDepartureScene ? 1 : 0,
      );

      // Trigger Showroom -> Driving via validated GPS speed.
      timingSpy.mockClear();
      rafSpy.mockClear();
      await emitFix(40);
      await emitFix(40);
      await emitFix(40);

      const stage = () => tree!.root.findByType(VehicleStage);
      const env = () => tree!.root.findByType(RoadScene);
      expect(env().props.forceAnimations).toBe(forceDashboard);
      expect(env().props.reducedMotion).toBe(systemReduced);

      // Scene transition HUD timing uses 600ms unless reduced without override.
      const sceneDurations = timingSpy.mock.calls.map(
        ([, config]) => (config as { duration?: number }).duration,
      );
      expect(sceneDurations).toContain(expectSceneDuration);

      if (expectDepartureScene) {
        expect(stage().props.scene.phase).toBe('transitioning');
        await advance(3000);
      }
      expect(stage().props.scene.phase).toBe('driving');

      // Adaptive road loop runs only when allowed; unrelated DrivingInformationPanel
      // keeps system reducedMotion (not forced).
      expect(tree!.root.findByType(DrivingInstrument).props.reducedMotion).toBe(
        systemReduced,
      );
      const framesBeforeCruise = rafSpy.mock.calls.length;
      await advance(500);
      if (expectRoadRuns) {
        expect(rafSpy.mock.calls.length).toBeGreaterThan(framesBeforeCruise);
      } else {
        expect(rafSpy.mock.calls.length).toBe(framesBeforeCruise);
      }

      // Stationary stop + stale GPS still stop road animation even when override is ON.
      await emitFix(null);
      await advance(3000);
      const framesAfterStale = rafSpy.mock.calls.length;
      await advance(500);
      expect(rafSpy.mock.calls.length).toBe(framesAfterStale);

      // Return to Showroom uses 700ms fade when allowed, 0ms when reduced without override.
      timingSpy.mockClear();
      for (let s = 0; s <= 60; s++) await emitFix(0);
      const returnDurations = timingSpy.mock.calls.map(
        ([, config]) => (config as { duration?: number }).duration,
      );
      expect(returnDurations).toContain(expectReturnDuration);
      await advance(1000);
      expect(stage().props.scene.phase).toBe('showroom');
    },
  );

  test.each([
    { forceStartup: false, forceDashboard: false },
    { forceStartup: true, forceDashboard: false },
    { forceStartup: false, forceDashboard: true },
    { forceStartup: true, forceDashboard: true },
  ])(
    'Reduce Motion ON keeps startup ($forceStartup) and dashboard ($forceDashboard) overrides independent',
    async ({ forceStartup, forceDashboard }) => {
      jest
        .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
        .mockResolvedValue(true);
      readPrefs.mockResolvedValue(
        encodePreferences({
          ...defaultPreferences,
          startupAnimation: true,
          forceStartupAnimation: forceStartup,
          forceDashboardAnimations: forceDashboard,
        }),
      );

      await act(async () => {
        tree = create(screen(false, 'replay'));
      });

      const stage = () => tree!.root.findByType(VehicleStage);
      // Startup plays ONLY when forceStartupAnimation is enabled.
      expect(stage().props.revealing).toBe(forceStartup);

      if (forceStartup) {
        await act(async () => {
          tree!.root.findByProps({ testID: 'skip-startup' }).props.onPress();
        });
      }

      // Settings modal still respects system Reduce Motion (not overridden by either flag).
      await act(async () => {
        tree!.root
          .findByProps({ accessibilityLabel: 'Tonsu Drive Settings' })
          .props.onPress();
      });
      const settingsModal = tree!.root
        .findAllByType(Modal)
        .find(node => node.props.visible)!;
      expect(settingsModal.props.animationType).toBe('none');
      await act(async () => {
        tree!.root
          .findByProps({ accessibilityLabel: 'Startup & Driving' })
          .props.onPress();
      });
      const switches = tree!.root.findAllByType(Switch);
      const startupSwitch = switches.find(
        node => node.props.accessibilityLabel === 'Force startup animation',
      )!;
      const dashboardSwitch = switches.find(
        node => node.props.accessibilityLabel === 'Force dashboard animations',
      )!;
      expect(startupSwitch.props.value).toBe(forceStartup);
      expect(dashboardSwitch.props.value).toBe(forceDashboard);
      await act(async () => settingsModal.props.onRequestClose());

      // Dashboard departure & road override follows ONLY forceDashboardAnimations.
      const env = tree!.root.findByType(RoadScene);
      expect(env.props.forceAnimations).toBe(forceDashboard);
      expect(tree!.root.findAllByType(DepartureScene)).toHaveLength(
        forceDashboard ? 1 : 0,
      );
    },
  );

  test.each<{
    label: string;
    systemReduced: boolean;
    forceDashboard: boolean;
    expectDepartureScene: boolean;
    expectSceneDuration: number;
    expectReturnDuration: number;
    expectRoadRuns: boolean;
  }>([
    {
      label: 'Reduce Motion OFF, Force dashboard animations OFF',
      systemReduced: false,
      forceDashboard: false,
      expectDepartureScene: true,
      expectSceneDuration: 600,
      expectReturnDuration: 700,
      expectRoadRuns: true,
    },
    {
      label: 'Reduce Motion ON, Force dashboard animations OFF',
      systemReduced: true,
      forceDashboard: false,
      expectDepartureScene: false,
      expectSceneDuration: 0,
      expectReturnDuration: 0,
      expectRoadRuns: false,
    },
    {
      label: 'Reduce Motion ON, Force dashboard animations ON',
      systemReduced: true,
      forceDashboard: true,
      expectDepartureScene: true,
      expectSceneDuration: 600,
      expectReturnDuration: 700,
      expectRoadRuns: true,
    },
  ])(
    'scoped dashboard override: $label',
    async ({
      systemReduced,
      forceDashboard,
      expectDepartureScene,
      expectSceneDuration,
      expectReturnDuration,
      expectRoadRuns,
    }) => {
      jest
        .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
        .mockResolvedValue(systemReduced);
      readPrefs.mockResolvedValue(
        encodePreferences({
          ...defaultPreferences,
          forceDashboardAnimations: forceDashboard,
        }),
      );
      const timingSpy = jest.mocked(Animated.timing);
      const rafSpy = jest.spyOn(globalThis, 'requestAnimationFrame');

      await act(async () => {
        tree = create(screen());
      });

      // Verify DepartureScene mount eligibility while in Showroom.
      expect(tree!.root.findAllByType(DepartureScene)).toHaveLength(
        expectDepartureScene ? 1 : 0,
      );

      // Trigger Showroom -> Driving via validated GPS speed.
      timingSpy.mockClear();
      rafSpy.mockClear();
      await emitFix(40);
      await emitFix(40);
      await emitFix(40);

      const stage = () => tree!.root.findByType(VehicleStage);
      const env = () => tree!.root.findByType(RoadScene);
      expect(env().props.forceAnimations).toBe(forceDashboard);
      expect(env().props.reducedMotion).toBe(systemReduced);

      // Scene transition HUD timing uses 600ms unless reduced without override.
      const sceneDurations = timingSpy.mock.calls.map(
        ([, config]) => (config as { duration?: number }).duration,
      );
      expect(sceneDurations).toContain(expectSceneDuration);

      if (expectDepartureScene) {
        expect(stage().props.scene.phase).toBe('transitioning');
        await advance(3000);
      }
      expect(stage().props.scene.phase).toBe('driving');

      // Adaptive road loop runs only when allowed; unrelated DrivingInformationPanel
      // keeps system reducedMotion (not forced).
      expect(tree!.root.findByType(DrivingInstrument).props.reducedMotion).toBe(
        systemReduced,
      );
      const framesBeforeCruise = rafSpy.mock.calls.length;
      await advance(500);
      if (expectRoadRuns) {
        expect(rafSpy.mock.calls.length).toBeGreaterThan(framesBeforeCruise);
      } else {
        expect(rafSpy.mock.calls.length).toBe(framesBeforeCruise);
      }

      // Stationary stop + stale GPS still stop road animation even when override is ON.
      await emitFix(null);
      await advance(3000);
      const framesAfterStale = rafSpy.mock.calls.length;
      await advance(500);
      expect(rafSpy.mock.calls.length).toBe(framesAfterStale);

      // Return to Showroom uses 700ms fade when allowed, 0ms when reduced without override.
      timingSpy.mockClear();
      for (let s = 0; s <= 60; s++) await emitFix(0);
      const returnDurations = timingSpy.mock.calls.map(
        ([, config]) => (config as { duration?: number }).duration,
      );
      expect(returnDurations).toContain(expectReturnDuration);
      await advance(1000);
      expect(stage().props.scene.phase).toBe('showroom');
    },
  );

  test.each([
    { forceStartup: false, forceDashboard: false },
    { forceStartup: true, forceDashboard: false },
    { forceStartup: false, forceDashboard: true },
    { forceStartup: true, forceDashboard: true },
  ])(
    'Reduce Motion ON keeps startup ($forceStartup) and dashboard ($forceDashboard) overrides independent',
    async ({ forceStartup, forceDashboard }) => {
      jest
        .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
        .mockResolvedValue(true);
      readPrefs.mockResolvedValue(
        encodePreferences({
          ...defaultPreferences,
          startupAnimation: true,
          forceStartupAnimation: forceStartup,
          forceDashboardAnimations: forceDashboard,
        }),
      );

      await act(async () => {
        tree = create(screen(false, 'replay'));
      });

      const stage = () => tree!.root.findByType(VehicleStage);
      // Startup plays ONLY when forceStartupAnimation is enabled.
      expect(stage().props.revealing).toBe(forceStartup);

      if (forceStartup) {
        await act(async () => {
          tree!.root.findByProps({ testID: 'skip-startup' }).props.onPress();
        });
      }

      // Settings modal still respects system Reduce Motion (not overridden by either flag).
      await act(async () => {
        tree!.root
          .findByProps({ accessibilityLabel: 'Tonsu Drive Settings' })
          .props.onPress();
      });
      const settingsModal = tree!.root
        .findAllByType(Modal)
        .find(node => node.props.visible)!;
      expect(settingsModal.props.animationType).toBe('none');
      await act(async () => {
        tree!.root
          .findByProps({ accessibilityLabel: 'Startup & Driving' })
          .props.onPress();
      });
      const switches = tree!.root.findAllByType(Switch);
      const startupSwitch = switches.find(
        node => node.props.accessibilityLabel === 'Force startup animation',
      )!;
      const dashboardSwitch = switches.find(
        node => node.props.accessibilityLabel === 'Force dashboard animations',
      )!;
      expect(startupSwitch.props.value).toBe(forceStartup);
      expect(dashboardSwitch.props.value).toBe(forceDashboard);
      await act(async () => settingsModal.props.onRequestClose());

      // Dashboard departure & road override follows ONLY forceDashboardAnimations.
      const env = tree!.root.findByType(RoadScene);
      expect(env.props.forceAnimations).toBe(forceDashboard);
      expect(tree!.root.findAllByType(DepartureScene)).toHaveLength(
        forceDashboard ? 1 : 0,
      );
    },
  );
});
