import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { AppState, type AppStateStatus } from 'react-native';
import { launcher, discoverApps } from '../src/features/dock/applications';
import {
  addApp,
  appKey,
  builtInApps,
  moveApp,
  removeApp,
  type ExternalInstalledApp,
} from '../src/features/dock/model';
import { useDock } from '../src/features/dock/useDock';
jest.mock('../src/features/dock/applications', () => ({
  discoverApps: jest.fn(),
  launcher: { readPreferences: jest.fn(), writePreferences: jest.fn() },
}));
const maps: ExternalInstalledApp = {
  kind: 'app',
  packageName: 'com.google.android.apps.maps',
  componentName: 'com.google.android.apps.maps/.Main',
  label: 'Maps',
  oemMusic: false,
  oemVideo: false,
  videoRestricted: false,
};
const other = {
  ...maps,
  packageName: 'device.other',
  componentName: 'device.other/.Main',
  label: 'Other',
};
let current: ReturnType<typeof useDock>;
function Harness() {
  current = useDock(true);
  return null;
}
test('initializes once, serializes rapid edits, restores customization on restart and refreshes missing apps', async () => {
  let saved: string | null = null;
  jest.mocked(discoverApps).mockResolvedValue([maps, other]);
  jest.mocked(launcher!.readPreferences).mockImplementation(async () => saved);
  jest.mocked(launcher!.writePreferences).mockImplementation(async value => {
    saved = value;
  });
  let onForeground: ((state: AppStateStatus) => void) | undefined;
  const subscription = jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((_type, callback) => {
      onForeground = callback;
      return { remove: jest.fn() };
    });
  let tree: ReactTestRenderer | undefined;
  try {
    await act(async () => {
      tree = create(<Harness />);
    });
    expect(current!.pins.map(appKey)).toEqual([maps.componentName]);
    await act(async () => {
      current.update(pins => addApp(pins, other));
      current.update(pins => removeApp(pins, maps.componentName));
    });
    expect(current!.pins.map(appKey)).toEqual([other.componentName]);
    await act(async () => {
      tree!.unmount();
    });
    await act(async () => {
      tree = create(<Harness />);
    });
    expect(current!.pins.map(appKey)).toEqual([other.componentName]);
    jest.mocked(discoverApps).mockResolvedValue([maps]);
    await act(async () => {
      onForeground!('active');
    });
    expect(current!.apps).toEqual([maps]);
    expect(current!.pins.map(appKey)).toEqual([other.componentName]);
    await act(async () => {
      current.restore();
    });
    expect(current!.pins.map(appKey)).toEqual([maps.componentName]);
    jest
      .mocked(launcher!.writePreferences)
      .mockRejectedValueOnce(new Error('Disk full'));
    await act(async () => {
      current.update(() => []);
    });
    expect(current!.error).toBe('Disk full');
    expect(current!.pins.map(appKey)).toEqual([maps.componentName]);
  } finally {
    await act(async () => tree?.unmount());
    subscription.mockRestore();
  }
});

test('reloads legacy pins and persists Video pinning, reordering and removal with the same schema', async () => {
  let saved = JSON.stringify({
    version: 1,
    pins: [other, { kind: 'builtin', id: 'tonsu-music' }],
  });
  jest.mocked(discoverApps).mockResolvedValue([maps, other, ...builtInApps]);
  jest.mocked(launcher!.readPreferences).mockImplementation(async () => saved);
  jest.mocked(launcher!.writePreferences).mockImplementation(async value => {
    saved = value;
  });
  jest.mocked(launcher!.writePreferences).mockClear();
  const subscription = jest
    .spyOn(AppState, 'addEventListener')
    .mockReturnValue({ remove: jest.fn() });
  let tree: ReactTestRenderer | undefined;
  try {
    await act(async () => {
      tree = create(<Harness />);
    });
    expect(current.pins.map(appKey)).toEqual([
      other.componentName,
      'builtin:tonsu-music',
    ]);
    expect(launcher!.writePreferences).not.toHaveBeenCalled();
    const video = builtInApps.find(app => app.id === 'tonsu-video')!;
    await act(async () => {
      current.update(pins => addApp(pins, video));
      current.update(pins => moveApp(pins, appKey(video), -2));
    });
    expect(JSON.parse(saved).pins[0]).toEqual({
      kind: 'builtin',
      id: 'tonsu-video',
    });
    await act(async () => tree!.unmount());
    await act(async () => {
      tree = create(<Harness />);
    });
    expect(current.pins.map(appKey)).toEqual([
      'builtin:tonsu-video',
      other.componentName,
      'builtin:tonsu-music',
    ]);
    await act(async () =>
      current.update(pins => removeApp(pins, appKey(video))),
    );
    expect(current.pins.map(appKey)).toEqual([
      other.componentName,
      'builtin:tonsu-music',
    ]);
    await act(async () => {
      current.update(pins => addApp(pins, video));
      current.restore();
    });
    expect(current.pins.map(appKey)).toEqual([
      maps.componentName,
      'builtin:tonsu-music',
    ]);
  } finally {
    await act(async () => tree?.unmount());
    subscription.mockRestore();
  }
});
