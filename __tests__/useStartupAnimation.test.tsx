import {
  AccessibilityInfo,
  Animated,
  AppState,
  type AppStateStatus,
} from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useStartupAnimation } from '../src/features/dashboard/hooks/useStartupAnimation';
import { startupDuration } from '../src/features/dashboard/scene/startupTiming';

let intro: ReturnType<typeof useStartupAnimation>;
let tree: ReactTestRenderer;

function Probe() {
  intro = useStartupAnimation();
  return null;
}
async function mount() {
  await act(() => {
    tree = create(<Probe />);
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

test('a fresh session plays once and settles after the dock arrives', async () => {
  await mount();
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
});

test('backgrounding during a manual replay finishes the intro without replaying on return', async () => {
  const listener = jest.spyOn(AppState, 'addEventListener').mockClear();
  await mount();
  const change = listener.mock.calls.find(
    ([type]) => type === 'change',
  )![1] as (state: AppStateStatus) => void;
  await act(() => intro.replay());
  expect(intro.isPlaying).toBe(true);
  await act(() => {
    jest.advanceTimersByTime(1550);
    change('background');
  });
  expect(intro.isPlaying).toBe(false);
  await act(() => change('active'));
  expect(intro.isPlaying).toBe(false);
});

test('skip cancels an active sweep without completing a later replay', async () => {
  await mount();
  await act(() => intro.replay());
  await act(() => {
    jest.advanceTimersByTime(2500);
    intro.skip();
  });
  expect(intro.isPlaying).toBe(false);
  await act(() => intro.replay());
  await act(() => {
    jest.advanceTimersByTime(2050);
  });
  expect(intro.isPlaying).toBe(true);
  await act(() => intro.skip());
  expect(intro.isPlaying).toBe(false);
});

test('reduced motion bypasses manual replay', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  await mount();
  await act(() => intro.replay());
  expect(intro.isPlaying).toBe(false);
});
