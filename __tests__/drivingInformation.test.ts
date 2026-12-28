import {
  cardinalDirection,
  shortestTurn,
  noDrivingInformation,
  updateDrivingInformation,
} from '../src/features/driving/drivingInformation';
import {
  decodePreferences,
  defaultPreferences,
  encodePreferences,
} from '../src/features/settings/preferences';

test.each([
  [359, 0, 1],
  [0, 359, -1],
  [350, 20, 30],
  [20, 350, -30],
  [719, 1, 2],
  [-1, 5, 6],
])(
  'turning from %i to %i uses the short path of %i degrees',
  (from, to, turn) => {
    expect(shortestTurn(from, to)).toBe(turn);
  },
);

test('course labels cover the eight directions and wrap at north', () => {
  expect(
    [0, 45, 90, 135, 180, 225, 270, 315, 359].map(cardinalDirection),
  ).toEqual(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'N']);
});

test('existing snapshots enable driving information and explicit choices round-trip', () => {
  expect(decodePreferences('{"version":1}')).toMatchObject({
    showCompass: true,
    showElevation: true,
    showGpsStatus: true,
  });
  const customized = {
    ...defaultPreferences,
    showCompass: false,
    showElevation: false,
    showGpsStatus: false,
  };
  expect(decodePreferences(encodePreferences(customized))).toEqual(customized);
});

test.each([0, -10, 10])(
  'keeps signed GPS elevation %s with unknown vertical accuracy',
  altitudeM => {
    const result = updateDrivingInformation(noDrivingInformation, 'available', {
      altitudeM,
      horizontalAccuracyM: 7,
    });
    expect(result).toMatchObject({
      elevationM: altitudeM,
      elevationAccuracyUnknown: true,
    });
  },
);

test('a poor reported vertical accuracy or nonfinite altitude cannot use the fallback', () => {
  for (const fix of [
    { altitudeM: 5, verticalAccuracyM: 21 },
    { altitudeM: 5, verticalAccuracyM: NaN },
    { altitudeM: Infinity },
  ]) {
    expect(
      updateDrivingInformation(noDrivingInformation, 'available', fix)
        .elevationM,
    ).toBeUndefined();
  }
});
