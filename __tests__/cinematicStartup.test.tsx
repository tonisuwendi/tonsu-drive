import { AccessibilityInfo, Animated, AppState } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useStartupAnimation } from '../src/features/dashboard/hooks/useStartupAnimation';
import type { StartupPlaybackEvent } from '../src/features/dashboard/native/dashboardViews';
import {
  getVehicle,
  type VehicleId,
} from '../src/features/dashboard/scene/sceneArtwork';
import { resolveCinematicAsset } from '../src/features/dashboard/scene/vehicleProfile';
import { resolveTheme } from '../src/features/settings/preferences';
import type { ThemeMode } from '../src/design-system/themes';

const bmw = getVehicle('bmw-m4-f82');
let intro: ReturnType<typeof useStartupAnimation>;
let tree: ReactTestRenderer | undefined;

function Probe({
  vehicle = bmw.id,
  mode = 'dark',
  decorative = true,
  enabled = true,
  replayOnMount = true,
  force = false,
  supported = true,
  visible = true,
}: {
  vehicle?: VehicleId;
  mode?: ThemeMode;
  decorative?: boolean;
  enabled?: boolean;
  replayOnMount?: boolean;
  force?: boolean;
  supported?: boolean;
  visible?: boolean;
}) {
  const config = getVehicle(vehicle).startup;
  const asset = resolveCinematicAsset(config, mode, decorative);
  intro = useStartupAnimation(
    config,
    `${vehicle}:${mode}`,
    enabled,
    replayOnMount,
    force,
    visible,
    asset ? { asset, supported, showroomLoop: decorative } : undefined,
  );
  return null;
}

async function mount(props: Parameters<typeof Probe>[0] = {}) {
  await act(async () => {
    tree = create(<Probe {...props} />);
  });
  await act(async () => intro.assetReady('showroom'));
}

async function event(nativeEvent: StartupPlaybackEvent['nativeEvent']) {
  await act(async () =>
    intro.onStartupPlayback({ nativeEvent } as StartupPlaybackEvent),
  );
}

const id = () => intro.cinematicRun!.id;

beforeEach(() => {
  jest.useFakeTimers();
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(false);
  const timing = Animated.timing;
  jest
    .spyOn(Animated, 'timing')
    .mockImplementation((value, config) =>
      timing(value, { ...config, useNativeDriver: false }),
    );
});

afterEach(async () => {
  await act(() => tree?.unmount());
  tree = undefined;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test.each([
  ['dark', true, 'bmw_startup_night_on'],
  ['dark', false, 'bmw_startup_night_off'],
  ['light', true, 'bmw_startup_day_on'],
  ['light', false, 'bmw_startup_day_off'],
] as const)(
  'snapshots the %s decorative=%s startup',
  async (mode, decorative, asset) => {
    await mount({ mode, decorative });
    expect(intro.cinematicRun).toMatchObject({
      asset,
      awaitingShowroom: false,
    });
    expect(intro.status.result).toBe('Preparing');
  },
);

test.each([
  [12, 'bmw_startup_day_on'],
  [22, 'bmw_startup_night_on'],
] as const)('uses the effective Auto theme at local hour %s', (hour, asset) => {
  const mode = resolveTheme('auto', new Date(2027, 0, 1, hour));
  expect(resolveCinematicAsset(bmw.startup, mode, true)).toBe(asset);
});

test('Toyota Rush stays on the turn and mask readiness path for all theme and lighting choices', async () => {
  const rush = getVehicle('toyota-rush');
  for (const mode of ['dark', 'light'] as const) {
    for (const decorative of [false, true]) {
      expect(
        resolveCinematicAsset(rush.startup, mode, decorative),
      ).toBeUndefined();
    }
  }
  expect(rush.startup).toMatchObject({ kind: 'rush-turn', duration: 4240 });
  await mount({ vehicle: rush.id });
  expect(intro.cinematicRun).toBeUndefined();
  await act(async () => {
    intro.assetReady('mask');
    intro.assetReady('turn');
  });
  expect(intro.status.result).toBe('Playing');
});

test('disabled startup waits for an explicit replay even with Force enabled', async () => {
  await mount({ enabled: false, replayOnMount: false, force: true });
  expect(intro.isPlaying).toBe(false);
  expect(intro.cinematicRun).toBeUndefined();
  await act(async () => intro.replay());
  expect(intro.cinematicRun).toBeDefined();
});

test('Reduce Motion bypasses the player unless Force Startup Animation is enabled', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  await mount();
  expect(intro.status.result).toContain('Reduce motion');
  expect(intro.cinematicRun).toBeUndefined();
  await act(async () => tree!.update(<Probe force />));
  await act(async () => intro.replay());
  expect(intro.cinematicRun).toBeDefined();
});

test('unsupported playback opens the dashboard', async () => {
  await mount({ supported: false });
  expect(intro.status.result).toContain('unavailable');
  expect(intro.isPlaying).toBe(false);
  expect(intro.cinematicRun).toBeUndefined();
});

test('waits for the first frame, then uses the native playback clock independently of the preparation timeout', async () => {
  await mount();
  await act(async () => jest.advanceTimersByTime(7800));
  expect(Animated.timing).not.toHaveBeenCalled();
  const runId = id();
  await event({ runId, kind: 'ready' });
  await event({
    runId,
    kind: 'clock',
    positionMs: 0,
    sampledAtMs: Date.now(),
    advancing: true,
  });
  await act(async () => jest.advanceTimersByTime(9000));
  expect(intro.status.result).toBe('Playing');
  expect(intro.isPlaying).toBe(true);
  await event({
    runId,
    kind: 'clock',
    positionMs: 9000,
    sampledAtMs: Date.now(),
    advancing: false,
  });
  const animate = jest.mocked(Animated.timing);
  expect(animate).toHaveBeenCalledTimes(1);
  await event({
    runId,
    kind: 'clock',
    positionMs: 9050,
    sampledAtMs: Date.now(),
    advancing: true,
  });
  expect(animate.mock.calls[1][1]).toMatchObject({ duration: 900 });
});

test('times out if the first frame never arrives or playback never completes', async () => {
  await mount();
  await act(async () => jest.advanceTimersByTime(8000));
  expect(intro.status.result).toContain('first frame timed out');
  expect(intro.cinematicRun).toBeUndefined();
  await act(async () => intro.replay());
  await event({ runId: id(), kind: 'ready' });
  await act(async () => jest.advanceTimersByTime(13950));
  expect(intro.status.result).toContain('playback timed out');
  expect(intro.isPlaying).toBe(false);
});

test.each(['preparation', 'early playback', 'Showroom arrival'] as const)(
  'skip during %s releases the run and ignores its late callbacks after replay',
  async step => {
    await mount();
    const old = id();
    if (step !== 'preparation') await event({ runId: old, kind: 'ready' });
    if (step === 'Showroom arrival') {
      await event({
        runId: old,
        kind: 'clock',
        positionMs: 8600,
        sampledAtMs: Date.now(),
        advancing: true,
      });
    }
    await act(async () => intro.skip());
    expect(intro.cinematicRun).toBeUndefined();
    for (let index = 0; index < 3; index++)
      await act(async () => intro.replay());
    expect(id()).toBeGreaterThan(old);
    for (const kind of ['ready', 'ended', 'showroom-ready'] as const) {
      await event({ runId: old, kind });
    }
    await event({ runId: old, kind: 'error', reason: 'decoder failed' });
    expect(intro.status.result).toBe('Preparing');
  },
);

test('a native playback error clears the view and reports its reason', async () => {
  await mount();
  const runId = id();
  await event({ runId, kind: 'ready' });
  await event({ runId, kind: 'error', reason: 'cinematic playback failed' });
  expect(intro.status.result).toContain('cinematic playback failed');
  expect(intro.cinematicRun).toBeUndefined();
  expect(intro.isPlaying).toBe(false);
});

test.each([true, false])(
  'Showroom handoff with Decorative Lighting=%s',
  async decorative => {
    await mount({ decorative });
    const runId = id();
    await event({ runId, kind: 'ready' });
    await event({ runId, kind: 'ended' });
    if (decorative) {
      expect(intro.cinematicRun).toMatchObject({
        id: runId,
        awaitingShowroom: true,
      });
      expect(intro.isPlaying).toBe(true);
      await event({ runId, kind: 'showroom-ready' });
    }
    expect(intro.isPlaying).toBe(false);
    expect(intro.cinematicRun).toBeUndefined();
    expect(intro.status.result).toBe('Completed');
    expect(jest.mocked(Animated.timing).mock.calls.at(-1)?.[1]).toMatchObject({
      duration: 90,
      toValue: 10040,
    });
  },
);

test('a stalled Showroom handoff releases the held frame', async () => {
  await mount();
  const runId = id();
  await event({ runId, kind: 'ready' });
  await event({ runId, kind: 'ended' });
  await act(async () => jest.advanceTimersByTime(1500));
  expect(intro.status.result).toContain('Showroom frame timed out');
  expect(intro.cinematicRun).toBeUndefined();
});

test.each([
  { mode: 'light' },
  { decorative: false },
  { vehicle: 'toyota-rush' },
  { visible: false },
] as const)('cancels a playing cinematic after %j changes', async props => {
  await mount();
  await event({ runId: id(), kind: 'ready' });
  await act(async () => tree!.update(<Probe {...props} />));
  expect(intro.cinematicRun).toBeUndefined();
  expect(intro.isPlaying).toBe(false);
});

test('backgrounding and activity recreation do not restart the cinematic', async () => {
  const subscription = jest.spyOn(AppState, 'addEventListener').mockClear();
  await mount();
  const onAppState = subscription.mock.calls.find(
    ([name]) => name === 'change',
  )![1];
  await act(async () => onAppState('background'));
  expect(intro.cinematicRun).toBeUndefined();
  await act(async () => onAppState('active'));
  expect(intro.isPlaying).toBe(false);
  await act(async () => tree!.unmount());
  await mount({ replayOnMount: false });
  expect(intro.cinematicRun).toBeUndefined();
  expect(intro.isPlaying).toBe(false);
});

test('known movement interrupts BMW without taking control of the scene', async () => {
  await mount();
  await act(async () => intro.interruptForMotion());
  expect(intro.status.result).toContain('vehicle is moving');
  expect(intro.cinematicRun).toBeUndefined();
});

test('BMW wake respects Reduce Motion and uses the configured cinematic on a forced wake', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  await mount({
    enabled: false,
    replayOnMount: false,
    mode: 'light',
    decorative: false,
  });
  const skipped = jest.fn();
  await act(async () => {
    expect(intro.startWake(skipped)).toBe(true);
  });
  expect(intro.status.result).toContain('Reduce motion');
  expect(intro.cinematicRun).toBeUndefined();
  expect(skipped).toHaveBeenCalledTimes(1);

  await act(async () =>
    tree!.update(
      <Probe
        enabled={false}
        replayOnMount={false}
        mode="light"
        decorative={false}
        force
      />,
    ),
  );
  const released = jest.fn();
  await act(async () => {
    expect(intro.startWake(released)).toBe(true);
  });
  expect(intro.cinematicRun?.asset).toBe('bmw_startup_day_off');
  const runId = id();
  await event({ runId, kind: 'ready' });
  await event({ runId, kind: 'ended' });
  expect(intro.status).toMatchObject({ trigger: 'wake', result: 'Completed' });
  expect(released).toHaveBeenCalledTimes(1);
});
