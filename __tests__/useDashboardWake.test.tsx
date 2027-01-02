import { AppState, DeviceEventEmitter } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useDashboardWake } from '../src/features/dashboard/hooks/useDashboardWake';
import { ActivityWindowContext } from '../src/features/dashboard/hooks/useVisualVisibility';
import {
  lifecycleDiagnostics,
  recordAnimation,
} from '../src/features/settings/lifecycleDiagnostics';

jest.mock('../src/features/settings/lifecycleDiagnostics', () => ({
  lifecycleDiagnostics: {
    setWakeDashboard: jest.fn(),
    claimDashboardWake: jest.fn(),
    finishDashboardWake: jest.fn(),
  },
  recordAnimation: jest.fn(),
}));

const native = lifecycleDiagnostics!;
const startWake = jest.fn(() => true);
const cancelWake = jest.fn();
const windowId = 12;

function Probe({
  overrides,
}: {
  overrides: Partial<Parameters<typeof useDashboardWake>[0]>;
}) {
  useDashboardWake({
    uncovered: true,
    recoveryUncovered: true,
    visible: true,
    enabled: true,
    startupEnabled: true,
    supported: true,
    showroom: true,
    detectedDriving: false,
    startWake,
    cancelWake,
    ...overrides,
  });
  return null;
}

let tree: ReactTestRenderer | undefined;
const dashboard = (
  overrides: Parameters<typeof Probe>[0]['overrides'] = {},
) => (
  <ActivityWindowContext.Provider value={windowId}>
    <Probe overrides={overrides} />
  </ActivityWindowContext.Provider>
);
const emit = (cancelReason: string | null = null, target = windowId) =>
  DeviceEventEmitter.emit('TonsuDashboardWake', {
    windowId: target,
    id: 100,
    cancelReason,
  });

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  AppState.currentState = 'active';
  jest.mocked(native.claimDashboardWake).mockResolvedValue(true);
});

afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = undefined;
  jest.useRealTimers();
});

test.each([
  [{ enabled: false }, 'Startup Animation on Wake is disabled'],
  [{ startupEnabled: false }, 'Startup animation is disabled'],
  [{ uncovered: false }, 'Dashboard was covered'],
  [{ detectedDriving: true }, 'vehicle is moving'],
] as const)(
  'discards ineligible wake evidence (%j)',
  async (overrides, reason) => {
    await act(async () => {
      tree = create(dashboard(overrides));
    });
    await act(async () => emit());
    expect(recordAnimation).toHaveBeenCalledWith(
      windowId,
      'rejected',
      'wake',
      reason,
    );
    expect(native.finishDashboardWake).toHaveBeenCalledWith(windowId, 100);
    expect(native.claimDashboardWake).not.toHaveBeenCalled();
    expect(startWake).not.toHaveBeenCalled();
  },
);

test('ignores other windows and cancels an accepted wake on focus loss', async () => {
  await act(async () => {
    tree = create(dashboard());
  });
  await act(async () => emit(null, 44));
  expect(startWake).not.toHaveBeenCalled();
  await act(async () => emit());
  expect(startWake).toHaveBeenCalledTimes(1);
  await act(async () => emit('Dashboard lost focus'));
  expect(cancelWake).toHaveBeenCalledWith('Dashboard lost focus');
});

test('does not start after the native offer is revoked while the claim is in flight', async () => {
  let claim!: (value: boolean) => void;
  jest.mocked(native.claimDashboardWake).mockReturnValueOnce(
    new Promise(resolve => {
      claim = resolve;
    }),
  );
  await act(async () => {
    tree = create(dashboard());
  });
  await act(async () => emit());
  await act(async () => emit('Home navigation discarded the wake'));
  await act(async () => claim(true));
  expect(startWake).not.toHaveBeenCalled();
  expect(native.finishDashboardWake).toHaveBeenCalledWith(windowId, 100);
});

test('does not start if the claim response expires', async () => {
  let claim!: (value: boolean) => void;
  jest.mocked(native.claimDashboardWake).mockReturnValueOnce(
    new Promise(resolve => {
      claim = resolve;
    }),
  );
  await act(async () => {
    tree = create(dashboard());
  });
  await act(async () => emit());
  await act(async () => {
    jest.advanceTimersByTime(501);
    claim(true);
  });
  expect(startWake).not.toHaveBeenCalled();
  expect(recordAnimation).toHaveBeenCalledWith(
    windowId,
    'rejected',
    'wake',
    'Wake presentation response expired',
  );
});

test('cancels running wake startup when driving is detected', async () => {
  await act(async () => {
    tree = create(dashboard());
  });
  await act(async () => emit());
  await act(async () => tree?.update(dashboard({ detectedDriving: true })));
  expect(cancelWake).toHaveBeenCalledWith('vehicle is moving');
});

test('does not start when the native offer is no longer eligible at claim time', async () => {
  jest.mocked(native.claimDashboardWake).mockResolvedValueOnce(false);
  await act(async () => {
    tree = create(dashboard());
  });
  await act(async () => emit());
  expect(native.claimDashboardWake).toHaveBeenCalledWith(windowId, 100);
  expect(startWake).not.toHaveBeenCalled();
});

test('rechecks driving detected while the wake claim is in flight', async () => {
  let claim!: (value: boolean) => void;
  jest.mocked(native.claimDashboardWake).mockReturnValueOnce(
    new Promise(resolve => {
      claim = resolve;
    }),
  );
  await act(async () => {
    tree = create(dashboard());
  });
  await act(async () => emit());
  await act(async () => tree?.update(dashboard({ detectedDriving: true })));
  await act(async () => claim(true));
  expect(startWake).not.toHaveBeenCalled();
  expect(recordAnimation).toHaveBeenCalledWith(
    windowId,
    'rejected',
    'wake',
    'vehicle is moving',
  );
});

test('opts into early native confirmation only when both startup preferences are enabled', async () => {
  await act(async () => {
    tree = create(dashboard({ enabled: false }));
  });
  expect(native.setWakeDashboard).toHaveBeenLastCalledWith(
    windowId,
    true,
    false,
    true,
  );
  await act(async () => tree?.update(dashboard({ startupEnabled: false })));
  expect(native.setWakeDashboard).toHaveBeenLastCalledWith(
    windowId,
    true,
    false,
    true,
  );
  await act(async () => tree?.update(dashboard()));
  expect(native.setWakeDashboard).toHaveBeenLastCalledWith(
    windowId,
    true,
    true,
    true,
  );
});
