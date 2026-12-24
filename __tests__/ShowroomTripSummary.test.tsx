import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import { ShowroomTripSummary } from '../src/features/trip/ShowroomTripSummary';
import { standby, tripComputer, type Trip } from '../src/features/trip/trips';

jest.mock('../src/features/trip/trips', () => ({
  ...jest.requireActual('../src/features/trip/trips'),
  tripComputer: { getHistory: jest.fn() },
}));

const history = jest.mocked(tripComputer!.getHistory);
const completed: Trip = {
  id: 'latest',
  startedAt: 1_760_000_000_000,
  endedAt: 1_760_000_100_000,
  elapsedMs: 100_000,
  movingMs: 93_000,
  stoppedMs: 7_000,
  distanceMeters: 1250,
  maxKmh: 59,
  positionGaps: false,
};

let tree: ReactTestRenderer | undefined;
const open = jest.fn();
const summary = (snapshot = standby) => (
  <ThemeProvider>
    <ShowroomTripSummary snapshot={snapshot} enabled compact onOpen={open} />
  </ThemeProvider>
);
const widget = () =>
  tree!.root.findAllByProps({ testID: 'showroom-trip-summary' })[0];
beforeEach(() => {
  history.mockReset();
  open.mockClear();
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = undefined;
});

test('shows the newest completed trip and opens history from the whole summary', async () => {
  history.mockResolvedValue(
    JSON.stringify([
      completed,
      {
        ...completed,
        id: 'older',
        startedAt: completed.startedAt - 500_000,
        distanceMeters: 8000,
      },
    ]),
  );
  await act(async () => {
    tree = create(summary());
  });
  expect(widget().props.accessibilityLabel).toBe(
    'Last Trip, 1.25 kilometers, 01:40 elapsed',
  );
  await act(async () => widget().props.onPress());
  expect(open).toHaveBeenCalledWith('history');
});

test('a real active trip takes precedence over completed history and opens the current tab', async () => {
  history.mockResolvedValue(JSON.stringify([completed]));
  await act(async () => {
    tree = create(summary());
  });
  await act(async () =>
    tree!.update(
      summary({
        ...standby,
        phase: 'recording',
        active: { ...completed, endedAt: undefined, distanceMeters: 3250 },
      }),
    ),
  );
  expect(widget().props.accessibilityLabel).toBe(
    'Current Trip, 3.25 kilometers, 01:40 elapsed',
  );
  expect(history).toHaveBeenCalledTimes(1);
  await act(async () => widget().props.onPress());
  expect(open).toHaveBeenCalledWith('current');
});

test('clearing history discards a stale read and shows the empty state without invented metrics', async () => {
  let finishOldRead!: (data: string) => void;
  history.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        finishOldRead = resolve;
      }),
  );
  history.mockResolvedValueOnce('[]');
  await act(async () => {
    tree = create(summary());
  });
  await act(async () =>
    tree!.update(summary({ ...standby, historyRevision: 1 })),
  );
  await act(async () => finishOldRead(JSON.stringify([completed])));
  expect(widget().props.accessibilityLabel).toBe(
    'Trip Computer, No trips recorded',
  );
  expect(JSON.stringify(tree!.toJSON())).not.toContain('00:00');
  await act(async () => widget().props.onPress());
  expect(open).toHaveBeenCalledWith('current');
});
