import {
  AccessibilityInfo,
  Animated,
  AppState,
  type AppStateStatus,
} from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import {
  departureDuration,
  useDeparture,
  type Departure,
} from '../src/features/dashboard/hooks/useDeparture';

let departure: Departure;
let tree: ReactTestRenderer;
const complete = jest.fn();

function Probe({
  light = false,
  force = false,
}: {
  light?: boolean;
  force?: boolean;
}) {
  departure = useDeparture(
    'transitioning',
    light ? 'light' : 'dark',
    false,
    complete,
    undefined,
    force,
  );
  return null;
}

async function mount(force = false) {
  await act(async () => {
    tree = create(<Probe force={force} />);
  });
}
async function loadAssets() {
  await act(async () => {
    departure.onLoad('lake');
    departure.onLoad('asphalt');
    departure.onLoad('rush');
    departure.onLoad('road');
  });
}
async function advance(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}
beforeEach(() => {
  jest.useFakeTimers();
  complete.mockClear();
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
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('waits for distinct images, then completes a single departure', async () => {
  await mount();
  await act(async () => {
    departure.onLoad('rush');
    departure.onLoad('rush');
    departure.onLoad('lake');
    departure.onLoad('road');
  });
  await advance(500);
  expect(Animated.timing).not.toHaveBeenCalled();
  await loadAssets();
  await advance(departureDuration - 100);
  expect(complete).not.toHaveBeenCalled();
  await advance(200);
  expect(Animated.timing).toHaveBeenCalledTimes(1);
  expect(complete).toHaveBeenCalledTimes(1);
});

test('backgrounding settles on the road once and does not replay on return', async () => {
  const listeners = jest.spyOn(AppState, 'addEventListener').mockClear();
  await mount();
  const change = listeners.mock.calls.find(
    ([name]) => name === 'change',
  )![1] as (state: AppStateStatus) => void;
  await loadAssets();
  await advance(950);
  await act(() => change('background'));
  expect(departure.active).toBe(false);
  expect(complete).toHaveBeenCalledTimes(1);
  await act(() => change('active'));
  expect(departure.active).toBe(true);
  await advance(3000);
  expect(complete).toHaveBeenCalledTimes(1);
  expect(Animated.timing).toHaveBeenCalledTimes(1);
});

test('reduced motion skips the sequence without waiting for the atlas', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  await mount();
  expect(complete).toHaveBeenCalledTimes(1);
  expect(Animated.timing).not.toHaveBeenCalled();
});

test('force dashboard animations plays the full departure sequence when reduced motion is enabled', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  await mount(true);
  expect(complete).not.toHaveBeenCalled();
  expect(departure.reduced).toBe(false);
  await loadAssets();
  await advance(departureDuration - 100);
  expect(complete).not.toHaveBeenCalled();
  await advance(200);
  expect(Animated.timing).toHaveBeenCalledTimes(1);
  expect(complete).toHaveBeenCalledTimes(1);
});

test('a theme change mid-turn finishes instead of mixing image sets', async () => {
  await mount();
  await loadAssets();
  await advance(800);
  await act(() => tree.update(<Probe light />));
  expect(complete).toHaveBeenCalledTimes(1);
});

test('an unavailable image cannot leave the preview disabled', async () => {
  await mount();
  await advance(1600);
  expect(complete).toHaveBeenCalledTimes(1);
  await loadAssets();
  expect(Animated.timing).not.toHaveBeenCalled();
});

test('unmount stops the animation without dispatching after disposal', async () => {
  await mount();
  await loadAssets();
  await advance(500);
  await act(() => tree.unmount());
  await advance(departureDuration);
  expect(complete).not.toHaveBeenCalled();
});
