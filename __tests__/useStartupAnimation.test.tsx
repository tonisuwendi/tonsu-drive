import {
  AccessibilityInfo,
  Animated,
  AppState,
  type AppStateStatus,
} from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useStartupAnimation } from '../src/features/dashboard/hooks/useStartupAnimation';
import * as lifecycleDiagnostics from '../src/features/settings/lifecycleDiagnostics';
import { startupDuration } from '../src/features/dashboard/scene/startupTiming';

import { getVehicle } from '../src/features/dashboard/scene/sceneArtwork';
import type { StartupTransition } from '../src/features/dashboard/scene/vehicleProfile';

const rush = getVehicle('toyota-rush');
let intro: ReturnType<typeof useStartupAnimation>;
let tree: ReactTestRenderer;

function Probe({
  enabled = true,
  replayOnMount = false,
  force = false,
  vehicle = rush,
}: {
  enabled?: boolean;
  replayOnMount?: boolean;
  force?: boolean;
  vehicle?: { id: string; startup?: StartupTransition };
}) {
  intro = useStartupAnimation(
    vehicle.startup,
    vehicle.id,
    enabled,
    replayOnMount,
    force,
  );
  return null;
}
async function mount(
  props: {
    enabled?: boolean;
    replayOnMount?: boolean;
    ready?: boolean;
    force?: boolean;
  } = {},
) {
  await act(async () => {
    tree = create(<Probe {...props} />);
  });
  if (props.ready !== false)
    await act(async () => {
      intro.assetReady('showroom');
      intro.assetReady('mask');
      intro.assetReady('turn');
    });
}

beforeEach(() => {
  jest.useFakeTimers();
  // Use the JS driver so fake time can advance the same timeline in Jest.
  const timing = Animated.timing;
  jest
    .spyOn(Animated, 'timing')
    .mockImplementation((value, config) =>
      timing(value, { ...config, useNativeDriver: false }),
    );
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(false);
});
afterEach(async () => {
  await act(() => tree?.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('a forced fresh startup with reduced motion plays once and settles after the dock arrives', async () => {
  const record = jest.spyOn(lifecycleDiagnostics, 'recordAnimation');
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  await mount({ force: true });
  expect(intro.status.reducedMotion).toBe(true);
  expect(intro.isPlaying).toBe(true);
  await act(() => {
    jest.advanceTimersByTime(startupDuration - 300);
  });
  expect(intro.isPlaying).toBe(true);
  await act(() => {
    jest.advanceTimersByTime(400);
  });
  expect(intro.isPlaying).toBe(false);
  await act(() => tree.unmount());
  await mount();
  expect(intro.isPlaying).toBe(false);
  expect(intro.status.result).toBe('Completed');
  expect(record.mock.calls.filter(([, , trigger]) => trigger)).toEqual([
    [undefined, 'requested', 'startup'],
    [undefined, 'playing', 'startup'],
    [undefined, 'result', 'startup', 'Completed'],
  ]);
});

test('backgrounding during a manual replay finishes the intro without replaying on return', async () => {
  const record = jest.spyOn(lifecycleDiagnostics, 'recordAnimation');
  const listener = jest.spyOn(AppState, 'addEventListener').mockClear();
  await mount();
  const change = listener.mock.calls.find(
    ([type]) => type === 'change',
  )![1] as (state: AppStateStatus) => void;
  await act(async () => intro.replay());
  expect(intro.isPlaying).toBe(true);
  await act(() => {
    jest.advanceTimersByTime(1550);
    change('background');
  });
  expect(intro.isPlaying).toBe(false);
  await act(() => change('active'));
  expect(intro.isPlaying).toBe(false);
  expect(record.mock.calls.filter(([, , trigger]) => trigger)).toEqual([
    [undefined, 'requested', 'replay'],
    [undefined, 'result', 'replay', 'Skipped: app left foreground'],
  ]);
});

test('skip cancels an active sweep without completing a later replay', async () => {
  await mount();
  await act(async () => intro.replay());
  await act(() => {
    jest.advanceTimersByTime(2500);
    intro.skip();
  });
  expect(intro.isPlaying).toBe(false);
  await act(async () => intro.replay());
  await act(() => {
    jest.advanceTimersByTime(2050);
  });
  expect(intro.isPlaying).toBe(true);
  await act(async () => intro.skip());
  expect(intro.isPlaying).toBe(false);
});

test('reduced motion bypasses manual replay', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  await mount();
  await act(async () => intro.replay());
  expect(intro.isPlaying).toBe(false);
  expect(intro.status.result).toContain('Reduce motion');
});

test('waits for startup assets before starting the native timeline', async () => {
  const animation = jest.spyOn(Animated, 'timing');
  await mount({ ready: false, replayOnMount: true });
  expect(intro.isPlaying).toBe(true);
  expect(intro.status.result).toBe('Preparing');
  expect(animation).not.toHaveBeenCalled();
  await act(async () => {
    intro.assetReady('showroom');
    intro.assetReady('mask');
    expect(animation).not.toHaveBeenCalled();
    intro.assetReady('turn');
  });
  expect(animation).toHaveBeenCalledTimes(1);
  expect(intro.status.result).toBe('Playing');
});

test('disabled startup opens directly and repeated replay starts fresh runs', async () => {
  await mount({ enabled: false });
  expect(intro.isPlaying).toBe(false);
  await act(async () => intro.replay());
  expect(intro.isPlaying).toBe(true);
  await act(async () => intro.replay());
  expect(intro.status.trigger).toBe('replay');
  expect(intro.isPlaying).toBe(true);
  await act(async () => intro.skip());
  expect(intro.status.result).toBe('Skipped by user');
});

test('reduced motion skips a replay-on-mount after the preference resolves', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  await mount({ replayOnMount: true });
  expect(intro.isPlaying).toBe(false);
  expect(intro.status.result).toContain('Reduce motion');
});

test('unmount cancels a run waiting for images', async () => {
  const scheduled = jest.spyOn(globalThis, 'setTimeout');
  const cleared = jest.spyOn(globalThis, 'clearTimeout');
  await mount({ ready: false, replayOnMount: true });
  expect(intro.isPlaying).toBe(true);
  const index = scheduled.mock.calls.findIndex(([, delay]) => delay === 8000);
  expect(index).toBeGreaterThanOrEqual(0);
  const timer = scheduled.mock.results[index].value;
  await act(async () => tree.unmount());
  expect(cleared).toHaveBeenCalledWith(timer);
});

test('force does not enable automatic startup and can be changed without replaying', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  const motion = jest.spyOn(AccessibilityInfo, 'addEventListener');
  await mount({ enabled: false, force: true });
  expect(intro.isPlaying).toBe(false);
  await act(async () => intro.replay());
  await act(async () => {
    intro.assetReady('mask');
    intro.assetReady('turn');
    const onReduced = motion.mock.calls.find(
      ([event]) => event === 'reduceMotionChanged',
    )![1];
    onReduced(true);
  });
  expect(intro.isPlaying).toBe(true);
  await act(() => {
    jest.advanceTimersByTime(startupDuration + 100);
  });
  expect(intro.status.result).toBe('Completed');
  await act(async () => tree.update(<Probe enabled={false} force={false} />));
  expect(intro.isPlaying).toBe(false);
  await act(async () => intro.replay());
  expect(intro.status.result).toContain('Reduce motion');
});

test('forced replay on mount remains eligible when automatic startup is disabled', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  await mount({ enabled: false, replayOnMount: true, force: true });
  expect(intro.status).toMatchObject({
    reducedMotion: true,
    trigger: 'replay',
    result: 'Playing',
  });
});

const fade = {
  id: 'fixture',
  startup: { kind: 'fade', duration: 800, revealAt: 400, hudAt: 600 },
} as const;

test('a fade starts with showroom artwork alone', async () => {
  await act(async () => {
    tree = create(<Probe vehicle={fade} replayOnMount />);
  });
  expect(intro.status.result).toBe('Preparing');
  await act(async () => intro.assetReady('showroom'));
  expect(intro.status.result).toBe('Playing');
  await act(async () => jest.advanceTimersByTime(850));
  expect(intro.status.result).toBe('Completed');
});

test('switching profiles clears readiness and ignores callbacks from old artwork', async () => {
  await mount({ replayOnMount: true });
  const prior = intro;
  await act(async () => tree.update(<Probe vehicle={fade} />));
  expect(intro.isPlaying).toBe(false);
  await act(async () => intro.replay());
  await act(async () => {
    prior.assetReady('showroom');
    prior.assetFailed();
  });
  expect(intro.status.result).toBe('Preparing');
  await act(async () => intro.assetReady('showroom'));
  expect(intro.status.result).toBe('Playing');
});

test('a showroom remount requires fresh image readiness and a known error skips replay', async () => {
  await act(async () => {
    tree = create(<Probe vehicle={fade} enabled={false} />);
  });
  await act(async () => intro.assetReady('showroom'));
  await act(async () => {
    intro.assetUnready('showroom');
    intro.replay();
  });
  expect(intro.status.result).toBe('Preparing');
  await act(async () => intro.assetFailed('showroom'));
  expect(intro.status.result).toBe('Skipped: startup image failed to load');
  await act(async () => intro.replay());
  expect(intro.status.result).toBe('Skipped: startup image failed to load');
  await act(async () => {
    intro.assetUnready('showroom');
    intro.replay();
  });
  expect(intro.status.result).toBe('Preparing');
  await act(async () => intro.assetReady('showroom'));
  expect(intro.status.result).toBe('Playing');
});

test('a vehicle without startup capability opens and replays without waiting', async () => {
  await act(async () => {
    tree = create(<Probe vehicle={{ id: 'fixture' }} replayOnMount />);
  });
  await act(async () => intro.replay());
  expect(intro.isPlaying).toBe(false);
  expect(Animated.timing).not.toHaveBeenCalled();
});

test('Toyota Rush wake uses its artwork readiness and skip, then manual replay still works', async () => {
  await mount({ enabled: false, ready: false });
  const release = jest.fn();
  await act(async () => {
    expect(intro.startWake(release)).toBe(true);
  });
  expect(intro.status).toMatchObject({ trigger: 'wake', result: 'Preparing' });
  await act(async () => {
    intro.assetReady('showroom');
    intro.assetReady('mask');
    intro.assetReady('turn');
  });
  expect(intro.status.result).toBe('Playing');
  await act(async () => intro.skip());
  expect(intro.status.result).toBe('Skipped by user');
  expect(release).toHaveBeenCalledTimes(1);
  await act(async () => intro.replay());
  expect(intro.status.trigger).toBe('replay');
});

test('wake refuses to supersede an active startup or manual replay', async () => {
  await mount({ replayOnMount: true, ready: false });
  await act(async () => expect(intro.startWake(jest.fn())).toBe(false));
  expect(intro.status.trigger).toBe('replay');
});
