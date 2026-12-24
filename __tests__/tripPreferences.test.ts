import {
  decodePreferences,
  defaultPreferences,
  encodePreferences,
} from '../src/features/settings/preferences';

test('existing launcher snapshots receive trip defaults and preserve dashboard preferences', () => {
  const old = JSON.stringify({
    version: 1,
    dashboardLayout: 'media-focus',
    speedometerStyle: 'analog',
    automaticDriving: false,
    showroomDelaySeconds: 300,
  });
  expect(decodePreferences(old)).toMatchObject({
    dashboardLayout: 'media-focus',
    speedometerStyle: 'analog',
    automaticDriving: false,
    showroomDelaySeconds: 300,
    showTripOnDashboard: true,
    automaticTripRecording: true,
    tripCompletionDelayMinutes: 30,
  });
});

test.each([15, 30, 60] as const)(
  'trip settings survive a launcher preferences round trip with a %i minute delay',
  tripCompletionDelayMinutes => {
    const preferences = {
      ...defaultPreferences,
      showTripOnDashboard: false,
      automaticTripRecording: false,
      tripCompletionDelayMinutes,
    };
    expect(decodePreferences(encodePreferences(preferences))).toEqual(
      preferences,
    );
  },
);

test('invalid completion delays fall back to 30 minutes', () => {
  expect(
    decodePreferences('{"version":1,"tripCompletionDelayMinutes":45}')
      .tripCompletionDelayMinutes,
  ).toBe(30);
});
