import {
  AccessibilityInfo,
  Animated,
  AppState,
  type AppStateStatus,
} from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import {
  useDeparture,
  type Departure,
} from '../src/features/dashboard/hooks/useDeparture';

import { getVehicle } from '../src/features/dashboard/scene/sceneArtwork';
import type { DepartureTransition } from '../src/features/dashboard/scene/vehicleProfile';
import type { SceneState } from '../src/features/dashboard/state/sceneMachine';

const rush = getVehicle('toyota-rush');
const departureDuration = rush.departure!.duration;
let departure: Departure;
let tree: ReactTestRenderer;
const complete = jest.fn();

function Probe({
  light = false,
  force = false,
  vehicle = rush,
  phase = 'transitioning',
}: {
  light?: boolean;
  force?: boolean;
  vehicle?: { id: string; departure?: DepartureTransition };
  phase?: SceneState['phase'];
}) {
  departure = useDeparture(
    vehicle.departure,
    vehicle.id,
    phase,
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
    departure.onLoad('atlas');
    departure.onRoadLoad();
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
    departure.onLoad('atlas');
    departure.onLoad('atlas');
    departure.onLoad('lake');
    departure.onRoadLoad();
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

const crossfade = {
  id: 'fixture',
  departure: { kind: 'crossfade', duration: 420 },
} as const;

test('a crossfade waits for the driving image alone', async () => {
  await act(async () => {
    tree = create(<Probe vehicle={crossfade} />);
  });
  await act(async () => departure.onLoad('atlas'));
  expect(Animated.timing).not.toHaveBeenCalled();
  await act(async () => departure.onRoadLoad());
  expect(Animated.timing).toHaveBeenCalledWith(
    departure.progress,
    expect.objectContaining({ duration: 420 }),
  );
  await advance(460);
  expect(complete).toHaveBeenCalledTimes(1);
});

test('a profile without a departure transition settles without waiting for artwork', async () => {
  await act(async () => {
    tree = create(<Probe vehicle={{ id: 'fixture' }} />);
  });
  expect(complete).toHaveBeenCalledTimes(1);
  expect(Animated.timing).not.toHaveBeenCalled();
});

test('changing profiles mid-departure settles once and ignores old texture callbacks', async () => {
  await mount();
  const oldDeparture = departure;
  await act(async () => tree.update(<Probe vehicle={crossfade} />));
  await act(async () => oldDeparture.onRoadLoad());
  await act(async () => oldDeparture.onError());
  await advance(2500);
  expect(complete).toHaveBeenCalledTimes(1);
  expect(Animated.timing).not.toHaveBeenCalled();
});

test('a second Rush departure waits for remounted layers and reuses the road load', async () => {
  await mount();
  await loadAssets();
  await advance(departureDuration + 50);
  expect(complete).toHaveBeenCalledTimes(1);
  const firstStageLoad = departure.onLoad;
  await act(async () => tree.update(<Probe phase="driving" />));
  await act(async () => tree.update(<Probe phase="showroom" />));
  await act(async () => tree.update(<Probe />));
  await act(async () => {
    firstStageLoad('lake');
    firstStageLoad('asphalt');
    firstStageLoad('atlas');
  });
  expect(Animated.timing).toHaveBeenCalledTimes(1);
  await act(async () => {
    departure.onLoad('lake');
    departure.onLoad('asphalt');
    departure.onLoad('atlas');
  });
  expect(Animated.timing).toHaveBeenCalledTimes(2);
  await advance(departureDuration + 50);
  expect(complete).toHaveBeenCalledTimes(2);
});
