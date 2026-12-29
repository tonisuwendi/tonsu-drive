import { Animated, Modal } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import { resolveThemeColors } from '../src/design-system/themes';
import {
  mediaLibrary,
  type MediaEntry,
  type MediaSource,
} from '../src/features/media-library/mediaLibrary';
import {
  playback,
  type PlaybackState,
} from '../src/features/playback/playback';
import {
  fallbackArtworkColors,
  resolveAmbientPalette,
} from '../src/features/music/ambientPalette';
import {
  displayTrackTitle,
  formatDurationMs,
  formatPositionMs,
  friendlyPlaybackError,
  trackSubtitle,
} from '../src/features/music/musicFormat';
import { playCollectionScope } from '../src/features/music/musicActions';
import { TonsuMusicScreen } from '../src/features/music/TonsuMusicScreen';

jest.mock('../src/features/media-library/mediaLibrary', () => ({
  ...jest.requireActual('../src/features/media-library/mediaLibrary'),
  mediaLibrary: {
    native: {
      getSources: jest.fn(),
      getCounts: jest.fn(),
      getFolders: jest.fn(),
      getMedia: jest.fn(),
      getEntry: jest.fn(),
      resolveArtwork: jest.fn(),
      readCollections: jest.fn(),
      writeCollections: jest.fn(),
      resolveEntries: jest.fn(),
      pickFolder: jest.fn(),
      removeSource: jest.fn(),
      scanSource: jest.fn(),
      cancelScan: jest.fn(),
    },
    subscribe: jest.fn(() => ({ remove: jest.fn() })),
  },
}));

jest.mock('../src/features/playback/playback', () => ({
  ...jest.requireActual('../src/features/playback/playback'),
  playback: {
    getState: jest.fn(),
    getQueue: jest.fn(),
    playEntry: jest.fn(),
    playQueue: jest.fn(),
    playCatalog: jest.fn(),
    play: jest.fn(),
    pause: jest.fn(),
    toggle: jest.fn(),
    stop: jest.fn(),
    seek: jest.fn(),
    previous: jest.fn(),
    next: jest.fn(),
    setShuffle: jest.fn(),
    setRepeat: jest.fn(),
    append: jest.fn(),
    insertNext: jest.fn(),
    remove: jest.fn(),
    move: jest.fn(),
    clearUpcoming: jest.fn(),
    select: jest.fn(),
    clear: jest.fn(),
    subscribe: jest.fn(() => ({ remove: jest.fn() })),
  },
}));

const nativeLib = mediaLibrary!.native;
const usbSource: MediaSource = {
  id: 'usb-1',
  name: 'USB Music',
  storageType: 'removable',
  strategy: 'saf',
  availability: 'available',
  access: 'granted',
  rootUri: 'content://usb/tree',
  lastScan: 1700000000000,
};

const trackA: MediaEntry = {
  id: 'track-a',
  sourceId: 'usb-1',
  uri: 'content://usb/track-a',
  filename: '01_midnight_drive.flac',
  title: 'Midnight Drive',
  artist: 'Tonsu Quartet',
  album: 'Coastal Highway',
  kind: 'audio',
  mime: 'audio/flac',
  duration: 214000,
  size: 12000000,
  modified: 1700000000000,
  folderId: 'jazz',
  artwork: true,
  hasAudio: true,
};

const videoTrack: MediaEntry = {
  id: 'track-v',
  sourceId: 'usb-1',
  uri: 'content://usb/track-v',
  filename: 'Live_Session_2026.mp4',
  title: null,
  artist: null,
  album: null,
  kind: 'video',
  mime: 'video/mp4',
  duration: 185000,
  size: 24000000,
  modified: 1700000001000,
  folderId: 'jazz',
  artwork: null,
  hasAudio: null,
};

const playingState: PlaybackState = {
  status: 'playing',
  mode: 'audioOnly',
  current: {
    entryId: 'entry-1',
    mediaId: trackA.id,
    sourceId: trackA.sourceId,
    title: trackA.title,
    artist: trackA.artist,
    album: trackA.album,
    kind: 'audio',
  },
  playing: true,
  playIntent: true,
  togglePauses: true,
  buffering: false,
  position: 42000,
  duration: 214000,
  index: 0,
  queueSize: 2,
  queueRevision: 1,
  shuffle: false,
  repeat: 0,
  canSeek: true,
  hasNext: true,
  hasPrevious: true,
  audioSelected: true,
  videoDisabled: true,
  videoSelected: false,
  restoredPlayIntent: false,
};

const idleState: PlaybackState = {
  status: 'idle',
  mode: 'audioOnly',
  current: null,
  playing: false,
  playIntent: false,
  togglePauses: false,
  buffering: false,
  position: 0,
  index: -1,
  queueSize: 0,
  queueRevision: 0,
  shuffle: false,
  repeat: 0,
  canSeek: false,
  hasNext: false,
  hasPrevious: false,
  audioSelected: false,
  videoDisabled: true,
  videoSelected: false,
  restoredPlayIntent: false,
};

function wrap(onClose = jest.fn()) {
  return (
    <SafeAreaInsetsContext.Provider
      value={{ top: 0, bottom: 0, left: 0, right: 0 }}
    >
      <ThemeProvider>
        <TonsuMusicScreen onClose={onClose} />
      </ThemeProvider>
    </SafeAreaInsetsContext.Provider>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  const timing = Animated.timing;
  jest
    .spyOn(Animated, 'timing')
    .mockImplementation((value, config) =>
      timing(value, { ...config, useNativeDriver: false }),
    );
  jest.mocked(nativeLib.getSources).mockResolvedValue({
    sources: [usbSource],
    audioPermission: 'granted',
    videoPermission: 'granted',
  });
  jest.mocked(nativeLib.getCounts).mockResolvedValue({ audio: 1, video: 1 });
  jest
    .mocked(nativeLib.getFolders)
    .mockResolvedValue([{ id: 'jazz', parent: '', name: 'Jazz' }]);
  jest.mocked(nativeLib.getMedia).mockResolvedValue([trackA, videoTrack]);
  jest
    .mocked(nativeLib.resolveArtwork!)
    .mockResolvedValue({ uri: null, palette: null });
  jest
    .mocked(nativeLib.readCollections!)
    .mockResolvedValue('{"version":1,"favorites":[],"playlists":[]}');
  jest.mocked(nativeLib.writeCollections!).mockResolvedValue(undefined);
  jest.mocked(nativeLib.resolveEntries!).mockResolvedValue([]);
  jest.mocked(playback.getQueue).mockResolvedValue({
    entries: [],
    total: 0,
    revision: 0,
  });
  jest.mocked(playback.toggle).mockResolvedValue(true);
  jest.mocked(playback.next).mockResolvedValue(true);
  jest.mocked(playback.previous).mockResolvedValue(true);
  jest.mocked(playback.setShuffle).mockResolvedValue(true);
  jest.mocked(playback.setRepeat).mockResolvedValue(true);
  jest.mocked(playback.playQueue).mockResolvedValue(true);
  jest.mocked(playback.seek).mockResolvedValue(true);
  jest.mocked(playback.move).mockResolvedValue(true);
  jest.mocked(playback.clearUpcoming).mockResolvedValue(true);
  jest.mocked(playback.insertNext).mockResolvedValue(true);
  jest.mocked(playback.append).mockResolvedValue(true);
  jest.mocked(playback.remove).mockResolvedValue(true);
  jest.mocked(playback.select).mockResolvedValue(true);
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('formatting helpers handle missing metadata, video candidates, and durations cleanly', () => {
  expect(formatDurationMs(214000)).toBe('3:34');
  expect(formatDurationMs(3661000)).toBe('1:01:01');
  expect(formatDurationMs(null)).toBeNull();
  expect(formatDurationMs(0)).toBeNull();
  expect(formatPositionMs(0)).toBe('0:00');
  expect(displayTrackTitle(null, 'Live_Session_2026.mp4')).toBe(
    'Live Session 2026',
  );
  expect(displayTrackTitle('  Midnight Drive  ', 'file.mp3')).toBe(
    'Midnight Drive',
  );
  expect(trackSubtitle(trackA)).toBe('Tonsu Quartet');
  expect(trackSubtitle(videoTrack)).toBe('Video');
  expect(
    friendlyPlaybackError({
      code: 'noPlayableAudioTrack',
      message: 'raw',
    }),
  ).toContain('playable audio track');
});

test('ambient palette generator produces deterministic theme-aware palettes', () => {
  const darkColors = resolveThemeColors('dark', 'blue');
  const lightColors = resolveThemeColors('light', 'amber');
  const fallbackA = fallbackArtworkColors('track-a', 'dark', darkColors);
  const fallbackB = fallbackArtworkColors('track-a', 'dark', darkColors);
  expect(fallbackA).toEqual(fallbackB);

  const darkAmbient = resolveAmbientPalette(
    {
      primary: '#E84A5F',
      secondary: '#2A363B',
      accent: '#FF847C',
      isNeutral: false,
    },
    'track-a',
    'dark',
    darkColors,
  );
  const lightAmbient = resolveAmbientPalette(
    {
      primary: '#E84A5F',
      secondary: '#2A363B',
      accent: '#FF847C',
      isNeutral: false,
    },
    'track-a',
    'light',
    lightColors,
  );
  expect(darkAmbient.canvasGradient).toContain('linear-gradient');
  expect(lightAmbient.canvasGradient).toContain('linear-gradient');
  expect(darkAmbient.canvasGradient).not.toBe(lightAmbient.canvasGradient);
});

test('playCollectionScope supports selected track index, shuffle all, and recursive folder scope', async () => {
  await playCollectionScope(
    { source: 'usb-1', folder: 'jazz', includeSubfolders: true },
    { selected: videoTrack },
  );
  expect(nativeLib.getMedia).toHaveBeenCalledWith(
    expect.objectContaining({
      source: 'usb-1',
      folder: 'jazz',
      includeSubfolders: true,
    }),
  );
  expect(playback.playQueue).toHaveBeenCalledWith(
    [
      { mediaId: 'track-a', sourceId: 'usb-1' },
      { mediaId: 'track-v', sourceId: 'usb-1' },
    ],
    1,
  );

  await playCollectionScope({ source: 'usb-1' }, { shuffle: true });
  expect(playback.setShuffle).toHaveBeenCalledWith(true);
  expect(playback.playQueue).toHaveBeenLastCalledWith(
    [
      { mediaId: 'track-a', sourceId: 'usb-1' },
      { mediaId: 'track-v', sourceId: 'usb-1' },
    ],
    expect.any(Number),
  );
});

test('opens the Songs library when Video owns the shared session', async () => {
  jest.mocked(playback.getState).mockResolvedValue({
    ...playingState,
    mode: 'video',
    requestedMode: 'video',
  });
  let tree!: ReactTestRenderer;
  try {
    await act(async () => {
      tree = create(wrap());
    });
    expect(
      tree.root.findByProps({ testID: 'music-tab-songs' }).props
        .accessibilityState.selected,
    ).toBe(true);
    expect(playback.play).not.toHaveBeenCalled();
    expect(playback.playQueue).not.toHaveBeenCalled();
    expect(playback.seek).not.toHaveBeenCalled();
  } finally {
    await act(async () => tree.unmount());
  }
});

test('opens on Now Playing when an active session exists and wires transport controls', async () => {
  jest.mocked(playback.getState).mockResolvedValue(playingState);
  let tree!: ReactTestRenderer;
  try {
    await act(async () => {
      tree = create(wrap());
    });
    expect(
      tree.root.findByProps({ testID: 'now-playing-screen' }),
    ).toBeDefined();
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('Midnight Drive');
    expect(json).toContain('Tonsu Quartet · Coastal Highway');
    expect(json).toContain('USB');
    expect(
      tree.root.findByProps({ testID: 'vinyl-disc-rotating' }),
    ).toBeDefined();

    await act(async () => {
      tree.root.findByProps({ testID: 'np-toggle' }).props.onPress();
      tree.root.findByProps({ testID: 'np-next' }).props.onPress();
      tree.root.findByProps({ testID: 'np-previous' }).props.onPress();
      tree.root.findByProps({ testID: 'np-shuffle' }).props.onPress();
      tree.root.findByProps({ testID: 'np-repeat' }).props.onPress();
    });

    expect(playback.toggle).toHaveBeenCalledTimes(1);
    expect(playback.next).toHaveBeenCalledTimes(1);
    expect(playback.previous).toHaveBeenCalledTimes(1);
    expect(playback.setShuffle).toHaveBeenCalledWith(true);
    expect(playback.setRepeat).toHaveBeenCalledWith(2);

    // Switch to Songs and verify persistent Mini Player appears and controls don't navigate
    await act(async () => {
      tree.root.findByProps({ testID: 'music-tab-songs' }).props.onPress();
    });
    expect(tree.root.findByProps({ testID: 'songs-screen' })).toBeDefined();
    expect(
      tree.root.findByProps({ testID: 'music-mini-player' }),
    ).toBeDefined();

    await act(async () => {
      tree.root.findByProps({ testID: 'mini-player-toggle' }).props.onPress();
    });
    expect(playback.toggle).toHaveBeenCalledTimes(2);
    // Still on Songs, did not navigate to Now Playing!
    expect(tree.root.findByProps({ testID: 'songs-screen' })).toBeDefined();

    // Tapping mini player artwork/info opens Now Playing
    await act(async () => {
      tree.root.findByProps({ testID: 'mini-player-open' }).props.onPress();
    });
    expect(
      tree.root.findByProps({ testID: 'now-playing-screen' }),
    ).toBeDefined();
  } finally {
    await act(async () => {
      tree.unmount();
    });
  }
});

test('opens on Songs when no playback session exists and supports Folders browsing', async () => {
  jest.mocked(playback.getState).mockResolvedValue(idleState);
  let tree!: ReactTestRenderer;
  try {
    await act(async () => {
      tree = create(wrap());
    });
    expect(tree.root.findByProps({ testID: 'songs-screen' })).toBeDefined();
    expect(
      tree.root.findAllByProps({ testID: 'music-mini-player' }),
    ).toHaveLength(0);

    // Switch to Folders and verify USB source + folder navigation
    await act(async () => {
      tree.root.findByProps({ testID: 'music-tab-folders' }).props.onPress();
    });
    expect(tree.root.findByProps({ testID: 'folders-screen' })).toBeDefined();
    expect(JSON.stringify(tree.toJSON())).toContain('USB');
    expect(JSON.stringify(tree.toJSON())).toContain('Jazz');
  } finally {
    await act(async () => {
      tree.unmount();
    });
  }
});

test('Android Back climbs two folder levels before closing Music', async () => {
  jest.mocked(playback.getState).mockResolvedValue(idleState);
  jest
    .mocked(nativeLib.getFolders)
    .mockImplementation(async (_source, parent) =>
      parent === ''
        ? [{ id: 'one', parent: '', name: 'One' }]
        : parent === 'one'
        ? [{ id: 'two', parent: 'one', name: 'Two' }]
        : [],
    );
  const onClose = jest.fn();
  let tree!: ReactTestRenderer;
  try {
    await act(async () => {
      tree = create(wrap(onClose));
    });
    await act(async () =>
      tree.root.findByProps({ testID: 'music-tab-folders' }).props.onPress(),
    );
    await act(async () =>
      tree.root
        .findByProps({ accessibilityLabel: 'Open folder One' })
        .props.onPress(),
    );
    await act(async () =>
      tree.root
        .findByProps({ accessibilityLabel: 'Open folder Two' })
        .props.onPress(),
    );
    const back = () => tree.root.findAllByType(Modal)[0].props.onRequestClose();
    await act(async () => back());
    expect(
      tree.root.findByProps({ accessibilityLabel: 'Open folder Two' }),
    ).toBeDefined();
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => back());
    expect(
      tree.root.findByProps({ accessibilityLabel: 'Open folder One' }),
    ).toBeDefined();
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => back());
    expect(onClose).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => tree?.unmount());
  }
});
