import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import {
  AppState,
  Linking,
  NativeEventEmitter,
  PermissionsAndroid,
  type AppStateStatus,
  type PermissionStatus,
} from 'react-native';
import {
  gpsSpeed,
  type GpsEvent,
  type GpsStatus,
} from '../src/features/speed/gpsSpeed';
import { useGpsSpeed } from '../src/features/speed/useGpsSpeed';

jest.mock('../src/features/speed/gpsSpeed', () => ({
  ...jest.requireActual('../src/features/speed/gpsSpeed'),
  gpsSpeed: {
    start: jest.fn(),
    stop: jest.fn(),
    addListener: jest.fn(),
    removeListeners: jest.fn(),
  },
}));

let current: ReturnType<typeof useGpsSpeed>;
let emit: (event: GpsEvent) => void;
let lifecycle: (state: AppStateStatus) => void;
let tree: ReactTestRenderer;
const remove = jest.fn();
const permissionResult = (status: PermissionStatus) =>
  Object.fromEntries(
    Object.values(PermissionsAndroid.PERMISSIONS).map(permission => [
      permission,
      status,
    ]),
  ) as Awaited<ReturnType<typeof PermissionsAndroid.requestMultiple>>;
function Harness({ enabled = true }: { enabled?: boolean }) {
  current = useGpsSpeed(enabled);
  return null;
}
const event = (
  status: GpsStatus,
  kmh?: number,
  extra: Partial<GpsEvent> = {},
): GpsEvent => ({
  status,
  kmh,
  expiresInMs: 3000,
  emittedAt: Date.now(),
  ...extra,
});
beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest
    .spyOn(NativeEventEmitter.prototype, 'addListener')
    .mockImplementation((_name, callback) => {
      emit = callback;
      return { remove };
    });
  jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((_name, callback) => {
      lifecycle = callback;
      return { remove };
    });
  await act(async () => {
    tree = create(<Harness />);
  });
});
afterEach(async () => {
  await act(() => tree.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test.each<GpsStatus>([
  'permissionRequired',
  'disabled',
  'waiting',
  'unavailable',
])(
  '%s clears the old reading without requesting permission automatically',
  async status => {
    const request = jest.spyOn(PermissionsAndroid, 'requestMultiple');
    await act(async () => emit(event('available', 60)));
    await act(async () => emit(event(status)));
    expect(current.status).toBe(status);
    expect(current.reading).toBeNull();
    expect(request).not.toHaveBeenCalled();
  },
);
test('accepts zero and sudden acceleration/deceleration without a JS animation backlog', async () => {
  for (const kmh of [0, 6, 100, 15, 0]) {
    await act(async () => emit(event('available', kmh)));
    expect(current.reading).toEqual({
      kind: 'verified',
      kmh,
      source: 'GPS speed',
    });
  }
});
test('expires unchanged speeds from the newest sample and rejects delayed/invalid samples', async () => {
  await act(async () => emit(event('available', 50)));
  const firstSample = current.sample;
  const timerCount = jest.getTimerCount();
  await act(async () => jest.advanceTimersByTime(2000));
  await act(async () => emit(event('available', 50)));
  expect(current.sample).not.toBe(firstSample);
  expect(jest.getTimerCount()).toBe(timerCount);
  await act(async () => jest.advanceTimersByTime(2000));
  expect(current.reading?.kmh).toBe(50);
  await act(async () => jest.advanceTimersByTime(1000));
  expect(current.reading).toBeNull();
  for (const sample of [
    event('available', -1),
    event('available', NaN),
    event('available', 20, { emittedAt: Date.now() - 4000 }),
  ]) {
    await act(async () => emit(sample));
    expect(current.reading).toBeNull();
  }
});
test('background clears speed and stops updates; returning starts a fresh subscription', async () => {
  await act(async () => emit(event('available', 50)));
  await act(async () => lifecycle('background'));
  expect(current.reading).toBeNull();
  expect(gpsSpeed!.stop).toHaveBeenCalled();
  await act(async () => emit(event('available', 99)));
  expect(current.reading).toBeNull();
  await act(async () => lifecycle('active'));
  expect(gpsSpeed!.start).toHaveBeenCalledTimes(2);
  expect(current.reading).toBeNull();
  await act(async () => tree.update(<Harness enabled={false} />));
  expect(remove).toHaveBeenCalled();
  expect(gpsSpeed!.stop).toHaveBeenCalledTimes(2);
});
test('permission denial and permanent denial only prompt on an explicit action', async () => {
  const request = jest
    .spyOn(PermissionsAndroid, 'requestMultiple')
    .mockResolvedValue(permissionResult(PermissionsAndroid.RESULTS.DENIED));
  await act(async () => emit(event('permissionRequired')));
  await act(async () => current.action?.());
  expect(request).toHaveBeenCalledWith([
    PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
  ]);
  expect(current.reading).toBeNull();
  request.mockResolvedValue(
    permissionResult(PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN),
  );
  await act(async () => current.action?.());
  const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  await act(async () => current.action?.());
  expect(settings).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledTimes(2);
});
test('permission grant starts GPS and mock samples remain labeled simulated', async () => {
  jest
    .spyOn(PermissionsAndroid, 'requestMultiple')
    .mockResolvedValue(permissionResult(PermissionsAndroid.RESULTS.GRANTED));
  await act(async () => emit(event('permissionRequired')));
  await act(async () => current.action?.());
  expect(gpsSpeed!.start).toHaveBeenCalledTimes(2);
  await act(async () => emit(event('available', 36, { simulated: true })));
  expect(current.reading).toEqual({ kind: 'simulation', kmh: 36 });
  expect(current.sample).toBeNull();
});

test('position remains available without trusted speed, expires, and recovers independently', async () => {
  await act(async () =>
    emit(
      event('unavailable', undefined, {
        positionStatus: 'available',
        horizontalAccuracyM: 8.2,
        altitudeM: 113,
        verticalAccuracyM: 8,
      }),
    ),
  );
  expect(current.reading).toBeNull();
  expect(current.drivingInformation).toEqual({
    status: 'available',
    course: null,
    elevationM: 110,
    horizontalAccuracyM: 9,
  });
  await act(async () => jest.advanceTimersByTime(3000));
  expect(current.drivingInformation).toEqual({
    status: 'unavailable',
    course: null,
  });
  await act(async () => emit(event('waiting')));
  expect(current.drivingInformation.status).toBe('waiting');
  await act(async () =>
    emit(
      event('available', 40, {
        positionStatus: 'available',
        courseDegrees: 359,
        horizontalAccuracyM: 5,
      }),
    ),
  );
  expect(current.drivingInformation).toMatchObject({
    status: 'available',
    course: { degrees: 359, live: true },
    horizontalAccuracyM: 5,
  });
});

test('a stop or signal loss holds course, simulated fixes cannot replace it, and permission loss clears it', async () => {
  const courseFix = {
    positionStatus: 'available',
    courseDegrees: 0,
    courseAccuracyUnknown: true,
  } as const;
  await act(async () => emit(event('available', 50, courseFix)));
  await act(async () =>
    emit(
      event('available', 0, {
        positionStatus: 'available',
        horizontalAccuracyM: 5,
        altitudeM: 64,
      }),
    ),
  );
  expect(current.drivingInformation).toMatchObject({
    status: 'available',
    course: { degrees: 0, live: false, accuracyUnknown: true },
    elevationM: 60,
    elevationAccuracyUnknown: true,
  });
  await act(async () =>
    emit(
      event('available', 45, {
        ...courseFix,
        courseDegrees: 180,
        simulated: true,
      }),
    ),
  );
  expect(current.drivingInformation).toEqual({
    status: 'unavailable',
    course: { degrees: 0, live: false, accuracyUnknown: true },
  });
  await act(async () =>
    emit(
      event('available', 45, {
        ...courseFix,
        courseDegrees: 180,
        altitudeM: -20,
        emittedAt: Date.now() - 4000,
      }),
    ),
  );
  expect(current.drivingInformation.course).toEqual({
    degrees: 0,
    live: false,
    accuracyUnknown: true,
  });
  expect(current.drivingInformation.elevationM).toBeUndefined();
  await act(async () => emit(event('permissionRequired')));
  expect(current.drivingInformation).toEqual({
    status: 'permissionRequired',
    course: null,
  });
});
