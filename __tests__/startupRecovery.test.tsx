import {
  AccessibilityInfo,
  Animated,
  AppState,
  DeviceEventEmitter,
} from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useStartupAnimation } from '../src/features/dashboard/hooks/useStartupAnimation';
import { ActivityWindowContext } from '../src/features/dashboard/hooks/useVisualVisibility';
import type { StartupPlaybackEvent } from '../src/features/dashboard/native/dashboardViews';
import { getVehicle } from '../src/features/dashboard/scene/sceneArtwork';
import {
  lifecycleDiagnostics,
  recordAnimation,
} from '../src/features/settings/lifecycleDiagnostics';

jest.mock('../src/features/settings/lifecycleDiagnostics', () => ({
  lifecycleDiagnostics: {
    armStartupRecovery: jest.fn(),
    finishStartupRecovery: jest.fn(),
    startupRecoveryPending: jest.fn(),
    claimStartupRecovery: jest.fn(),
  },
  recordAnimation: jest.fn(),
}));

const native = lifecycleDiagnostics!;
const windowId = 4;
const rush = getVehicle('toyota-rush');
const bmw = getVehicle('bmw-m4-f82');
let intro: ReturnType<typeof useStartupAnimation>;
let tree: ReactTestRenderer | undefined;

function Probe({ video }: { video: boolean }) {
  const vehicle = video ? bmw : rush;
  intro = useStartupAnimation(
    vehicle.startup,
    vehicle.id,
    false,
    true,
    false,
    true,
    video
      ? { asset: 'bmw_startup_night_on', supported: true, showroomLoop: false }
      : undefined,
  );
  return null;
}

async function mount(video = false) {
  await act(async () => {
    tree = create(
      <ActivityWindowContext.Provider value={windowId}>
        <Probe video={video} />
      </ActivityWindowContext.Provider>,
    );
  });
  await act(async () => {
    intro.assetReady('showroom');
    intro.assetReady('turn');
    intro.assetReady('mask');
  });
}

const emit = (kind: string, positionMs?: number, reason?: string) =>
  DeviceEventEmitter.emit('TonsuStartupRecovery', {
    windowId,
    id: 1,
    kind,
    positionMs,
    reason,
  });

async function videoEvent(nativeEvent: StartupPlaybackEvent['nativeEvent']) {
  await act(async () =>
    intro.onStartupPlayback({ nativeEvent } as StartupPlaybackEvent),
  );
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  AppState.currentState = 'active';
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(false);
  const timing = Animated.timing;
  jest
    .spyOn(Animated, 'timing')
    .mockImplementation((value, config) =>
      timing(value, { ...config, useNativeDriver: false }),
    );
  jest.mocked(native.claimStartupRecovery).mockResolvedValue(true);
  jest.mocked(native.startupRecoveryPending).mockResolvedValue(false);
});

afterEach(async () => {
  await act(async () => tree?.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('Toyota Rush freezes its timeline and completes only the remaining duration', async () => {
  await mount();
  expect(native.armStartupRecovery).toHaveBeenCalledWith(windowId, 1, false);
  await act(async () => jest.advanceTimersByTime(1200));
  await act(async () => emit('interrupted'));
  expect(intro.status.result).toBe('Interrupted');
  expect(recordAnimation).toHaveBeenCalledWith(
    windowId,
    'recovery saved',
    'replay',
    expect.stringMatching(/Position (11\d\d|1200) ms/),
  );
  await act(async () => jest.advanceTimersByTime(700));
  expect(intro.status.result).toBe('Interrupted');
  await act(async () => emit('eligible'));
  const last = jest.mocked(Animated.timing).mock.lastCall?.[1];
  expect(last?.duration).toBeGreaterThan(2900);
  expect(last?.duration).toBeLessThan(3200);
  expect(native.claimStartupRecovery).toHaveBeenCalledTimes(1);
  await act(async () => jest.advanceTimersByTime(3300));
  expect(intro.status.result).toBe('Completed');
  expect(recordAnimation).toHaveBeenCalledWith(
    windowId,
    'recovery completed',
    'replay',
    'Completed',
  );
});

test('BMW recovers the native position in the same view and completes the same run', async () => {
  await mount(true);
  await videoEvent({ runId: 1, kind: 'ready' });
  expect(native.armStartupRecovery).toHaveBeenCalledWith(windowId, 1, true);
  await act(async () => emit('interrupted', 2780));
  expect(intro.cinematicRun?.id).toBe(1);
  expect(intro.status.result).toBe('Interrupted');
  await act(async () => emit('eligible'));
  expect(intro.status.result).toBe('Recovering');
  expect(native.claimStartupRecovery).toHaveBeenCalledWith(windowId, 1);
  await videoEvent({ runId: 1, kind: 'ready' });
  expect(intro.status.result).toBe('Playing');
  expect(native.armStartupRecovery).toHaveBeenCalledTimes(1);
  expect(recordAnimation).toHaveBeenCalledWith(
    windowId,
    'recovery resumed',
    'replay',
    'Position 2780 ms',
  );
  await videoEvent({ runId: 1, kind: 'ended' });
  expect(intro.status.result).toBe('Completed');
  expect(recordAnimation).toHaveBeenCalledWith(
    windowId,
    'recovery completed',
    'replay',
    'Completed',
  );
});

test('manual Skip and detected driving discard the saved playback', async () => {
  await mount(true);
  await videoEvent({ runId: 1, kind: 'ready' });
  await act(async () => emit('interrupted', 1700));
  await act(async () => intro.skip());
  await act(async () => emit('eligible'));
  expect(intro.status.result).toBe('Skipped by user');
  expect(native.claimStartupRecovery).not.toHaveBeenCalled();

  await act(async () => intro.replay());
  const runId = intro.cinematicRun!.id;
  await videoEvent({ runId, kind: 'ready' });
  await act(async () => intro.setRecoveryAllowed(false));
  await act(async () =>
    DeviceEventEmitter.emit('TonsuStartupRecovery', {
      windowId,
      id: runId,
      kind: 'interrupted',
      positionMs: 1700,
    }),
  );
  expect(intro.status.result).toContain('Skipped');
  expect(native.claimStartupRecovery).not.toHaveBeenCalled();
});

test('ordinary AppState foreground loss ends the run with no native interruption proof', async () => {
  const subscribe = jest.spyOn(AppState, 'addEventListener');
  await mount();
  const change = subscribe.mock.calls.find(([event]) => event === 'change')![1];
  await act(async () => change('background'));
  expect(intro.status.result).toBe('Skipped: app left foreground');
  await act(async () => emit('eligible'));
  expect(native.claimStartupRecovery).not.toHaveBeenCalled();
});

test('an early foreground offer waits for the Rush checkpoint and excludes post-off progress', async () => {
  await mount();
  const stop = intro.progress.stopAnimation.bind(intro.progress);
  let checkpoint: ((value: number) => void) | undefined;
  jest.spyOn(intro.progress, 'stopAnimation').mockImplementation(callback => {
    stop();
    checkpoint = callback ?? undefined;
  });
  await act(async () => {
    DeviceEventEmitter.emit('TonsuStartupRecovery', {
      windowId,
      id: 1,
      kind: 'interrupted',
      timelineLimitMs: 900,
    });
    emit('eligible');
  });
  expect(native.claimStartupRecovery).not.toHaveBeenCalled();
  await act(async () => checkpoint?.(1100));
  expect(native.claimStartupRecovery).toHaveBeenCalledTimes(1);
  expect(recordAnimation).toHaveBeenCalledWith(
    windowId,
    'recovery resumed',
    'replay',
    'Position 900 ms',
  );
});
