import { DeviceEventEmitter } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import { DockBar } from '../src/features/dashboard/components/DockBar';
import { DashboardScreen } from '../src/features/dashboard/screens/DashboardScreen';
import { dashboardDevice } from '../src/features/dashboard/native/dashboardDevice';
import { MediaTaskRoot } from '../src/features/media/MediaTaskRoot';
import {
  playback,
  type PlaybackState,
} from '../src/features/playback/playback';
import { TonsuMusicScreen } from '../src/features/music/TonsuMusicScreen';
import { TonsuVideoScreen } from '../src/features/video/TonsuVideoScreen';

jest.mock('../src/features/dashboard/native/dashboardDevice', () => ({
  dashboardDevice: {
    openMediaTask: jest.fn().mockResolvedValue(true),
    closeMediaTask: jest.fn(),
    getDeviceStatus: jest.fn().mockResolvedValue({
      wifi: 'unavailable',
      bluetooth: 'unavailable',
      location: 'unavailable',
    }),
    getShortcut: jest.fn().mockResolvedValue(null),
    getLauncherStatus: jest.fn().mockResolvedValue({
      version: 'test',
      defaultHome: 'unknown',
      location: 'denied',
    }),
  },
}));
jest.mock('../src/features/music/TonsuMusicScreen', () => ({
  TonsuMusicScreen: () => null,
}));
jest.mock('../src/features/video/TonsuVideoScreen', () => ({
  TonsuVideoScreen: () => null,
}));

const device = dashboardDevice!;

test('dashboard routes Music and Video into distinct native tasks', async () => {
  let tree: ReactTestRenderer | undefined;
  try {
    await act(async () => {
      tree = create(
        <SafeAreaInsetsContext.Provider
          value={{ top: 0, bottom: 24, left: 0, right: 0 }}
        >
          <ThemeProvider>
            <DashboardScreen startup="skip" />
          </ThemeProvider>
        </SafeAreaInsetsContext.Provider>,
      );
    });
    const dock = tree!.root.findByType(DockBar);
    await act(async () => dock.props.onOpenBuiltIn('tonsu-music'));
    await act(async () => dock.props.onOpenBuiltIn('tonsu-video'));
    expect(device.openMediaTask).toHaveBeenNthCalledWith(
      1,
      'music',
      null,
      false,
      false,
      null,
    );
    expect(device.openMediaTask).toHaveBeenNthCalledWith(
      2,
      'video',
      null,
      false,
      false,
      null,
    );
    expect(tree!.root.findAllByType(TonsuMusicScreen)).toHaveLength(0);
    expect(tree!.root.findAllByType(TonsuVideoScreen)).toHaveLength(0);
  } finally {
    await act(async () => tree?.unmount());
  }
});

test('video task preserves same-mode navigation and resets stale player routes on a normal cross-mode launch', async () => {
  let tree: ReactTestRenderer | undefined;
  try {
    await act(async () => {
      tree = create(<MediaTaskRoot route={{ kind: 'video' }} />);
    });
    const first = tree!.root.findByType(TonsuVideoScreen);
    expect(first.props.initialPlayerOpen).toBeUndefined();
    expect(first.props.playbackRequest).toBeUndefined();
    await act(async () =>
      DeviceEventEmitter.emit('TonsuMediaRoute', {
        kind: 'music',
        initialTab: 'nowPlaying',
      }),
    );
    expect(tree!.root.findByType(TonsuVideoScreen)).toBe(first);
    const getState = jest.spyOn(playback, 'getState');
    await act(async () =>
      DeviceEventEmitter.emit('TonsuMediaRoute', {
        kind: 'video',
        player: true,
        currentEntryId: 'entry-1',
      }),
    );
    expect(
      tree!.root.findByType(TonsuVideoScreen).props.playbackRequest,
    ).toEqual({ currentEntryId: 'entry-1' });
    await act(async () =>
      DeviceEventEmitter.emit('TonsuMediaRoute', {
        kind: 'video',
        player: true,
        currentEntryId: 'entry-2',
      }),
    );
    expect(
      tree!.root.findByType(TonsuVideoScreen).props.playbackRequest,
    ).toEqual({ currentEntryId: 'entry-2' });
    getState.mockResolvedValue({
      requestedMode: 'video',
      current: { entryId: 'entry-2' },
    } as PlaybackState);
    const sameMode = tree!.root.findByType(TonsuVideoScreen);
    await act(async () =>
      DeviceEventEmitter.emit('TonsuMediaRoute', { kind: 'video' }),
    );
    expect(tree!.root.findByType(TonsuVideoScreen)).toBe(sameMode);

    getState.mockResolvedValue({
      requestedMode: 'audioOnly',
      current: { entryId: 'entry-2' },
    } as PlaybackState);
    await act(async () =>
      DeviceEventEmitter.emit('TonsuMediaRoute', { kind: 'video' }),
    );
    expect(
      tree!.root.findByType(TonsuVideoScreen).props.initialPlayerOpen,
    ).toBeUndefined();
    expect(
      tree!.root.findByType(TonsuVideoScreen).props.playbackRequest,
    ).toBeUndefined();
    getState.mockRestore();
    await act(async () =>
      tree!.root.findByType(TonsuVideoScreen).props.onOpenMusicNowPlaying(),
    );
    expect(device.openMediaTask).toHaveBeenCalledWith(
      'music',
      'nowPlaying',
      false,
      false,
      null,
    );
  } finally {
    await act(async () => tree?.unmount());
  }
});
