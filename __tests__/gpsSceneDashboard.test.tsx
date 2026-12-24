import { Animated } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import { DashboardScreen } from '../src/features/dashboard/screens/DashboardScreen';
import { AdaptivePanel } from '../src/features/dashboard/components/AdaptivePanel';
import { VehicleStage } from '../src/features/dashboard/components/VehicleStage';
import { DockBar } from '../src/features/dashboard/components/DockBar';
import { ConnectedMediaPanel } from '../src/features/media/ConnectedMediaPanel';
import { Speedometer } from '../src/features/dashboard/components/Speedometer';
import { noDrivingInformation } from '../src/features/driving/drivingInformation';
import { useGpsSpeed } from '../src/features/speed/useGpsSpeed';
import { monotonicNow } from '../src/features/speed/monotonicTime';

jest.mock('../src/features/speed/useGpsSpeed');
const gps = jest.mocked(useGpsSpeed);
const screen = () => (
  <SafeAreaInsetsContext.Provider
    value={{ top: 0, bottom: 24, left: 0, right: 0 }}
  >
    <ThemeProvider>
      <DashboardScreen />
    </ThemeProvider>
  </SafeAreaInsetsContext.Provider>
);

test('GPS switches both directions repeatedly while startup, media, dock and theme stay mounted', async () => {
  jest.useFakeTimers();
  // Test renderer has no Fabric host nodes for the native animation driver.
  const timing = Animated.timing;
  jest
    .spyOn(Animated, 'timing')
    .mockImplementation((value, config) =>
      timing(value, { ...config, useNativeDriver: false }),
    );
  let tree: ReactTestRenderer | undefined;
  const source: ReturnType<typeof useGpsSpeed> = {
    status: 'unavailable',
    reading: null,
    sample: null,
    drivingInformation: noDrivingInformation,
    action: undefined,
    actionLabel: 'Enable precise location',
  };
  gps.mockImplementation(() => source);
  const advance = async (ms: number) => {
    await act(async () => jest.advanceTimersByTime(ms));
  };
  const fix = async (kmh: number) => {
    await advance(1000);
    const receivedAt = monotonicNow();
    source.status = 'available';
    source.reading = { kind: 'verified', kmh, source: 'GPS speed' };
    source.sample = { kmh, receivedAt, validUntil: receivedAt + 3000 };
    await act(async () => tree!.update(screen()));
  };
  try {
    await act(async () => {
      tree = create(screen());
    });
    await act(async () =>
      tree!.root.findByProps({ testID: 'skip-startup' }).props.onPress(),
    );
    const stage = tree!.root.findByType(VehicleStage);
    const introProgress = stage.props.introProgress;
    const panel = tree!.root.findByType(AdaptivePanel);
    const progress = panel.props.sceneProgress as Animated.Value;
    const frames: number[] = [];
    progress.addListener(({ value }) => frames.push(value));
    const dock = tree!.root.findByType(DockBar);
    const media = tree!.root.findByType(ConnectedMediaPanel);
    const information = () =>
      tree!.root.findAllByProps({ testID: 'driving-information' });
    for (let cycle = 0; cycle < 2; cycle++) {
      expect(stage.props.scene.phase).toBe('showroom');
      expect(information()).toHaveLength(0);
      await fix(3);
      await fix(3);
      frames.length = 0;
      await fix(3);
      expect(stage.props.scene.phase).toBe('transitioning');
      await advance(3000);
      expect(stage.props.scene.phase).toBe('driving');
      expect(information()[0].props.importantForAccessibility).toBe('auto');
      expect(frames.some(value => value > 0 && value < 1)).toBe(true);
      frames.length = 0;
      expect(
        tree!.root.findByType(Speedometer).props.previewStart,
      ).toBeUndefined();
      for (let second = 0; second <= 60; second++) await fix(0);
      expect(stage.props.scene.phase).toBe('returning');
      expect(information()[0].props.importantForAccessibility).toBe(
        'no-hide-descendants',
      );
      await advance(1000);
      expect(stage.props.scene.phase).toBe('showroom');
      expect(information()).toHaveLength(0);
      expect(frames.some(value => value > 0 && value < 1)).toBe(true);
      expect(panel.props.sceneProgress).toBe(progress);
      expect(tree!.root.findByType(DockBar)).toBe(dock);
      expect(tree!.root.findByType(ConnectedMediaPanel)).toBe(media);
      expect(stage.props.introProgress).toBe(introProgress);
      expect(stage.props.revealing).toBe(false);
      expect(
        tree!.root.findAllByProps({ testID: 'skip-startup' }),
      ).toHaveLength(0);
    }
  } finally {
    await act(() => tree?.unmount());
    jest.restoreAllMocks();
    jest.useRealTimers();
  }
});
