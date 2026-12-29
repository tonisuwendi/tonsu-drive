import { Animated, Dimensions, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import {
  mediaLibrary,
  type MediaEntry,
  type MediaSource,
} from '../src/features/media-library/mediaLibrary';
import {
  playback,
  type PlaybackState,
  type QueuePage,
} from '../src/features/playback/playback';
import {
  encodeCollections,
  EMPTY_COLLECTIONS,
  snapshotFromMediaEntry,
} from '../src/features/music/collectionsModel';
import {
  MUSIC_BREAKPOINTS,
  resolveMusicLayout,
  resolveMusicLayoutCategory,
} from '../src/features/music/musicLayout';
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
  filename: '01_very_long_midnight_coastal_drive_extended_mix.flac',
  title: 'Very Long Midnight Coastal Drive Extended Edition (Live Remaster)',
  artist: 'Tonsu Quartet Featuring Orchestra',
  album: 'Coastal Highway Sessions',
  kind: 'audio',
  mime: 'audio/flac',
  duration: 214000,
  size: 12000000,
  modified: 1700000000000,
  folderId: 'jazz',
  artwork: false,
  hasAudio: true,
};

const trackB: MediaEntry = {
  id: 'track-b',
  sourceId: 'usb-1',
  uri: 'content://usb/track-b',
  filename: '02_city_lights.mp3',
  title: 'City Lights',
  artist: 'Night Cruiser',
  album: null,
  kind: 'audio',
  mime: 'audio/mpeg',
  duration: 192000,
  size: 8000000,
  modified: 1700000001000,
  folderId: 'jazz',
  artwork: false,
  hasAudio: true,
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
  effectiveIndex: 0,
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

const queuePage: QueuePage = {
  entries: [
    playingState.current!,
    {
      entryId: 'entry-2',
      mediaId: trackB.id,
      sourceId: trackB.sourceId,
      title: trackB.title,
      artist: trackB.artist,
      album: null,
      kind: 'audio',
    },
  ],
  total: 2,
  revision: 1,
};

function collectText(tree: ReactTestRenderer): string {
  return tree.root
    .findAllByType(Text)
    .map(node => {
      const c = node.props.children;
      return Array.isArray(c) ? c.join('') : String(c ?? '');
    })
    .join(' | ');
}

function resizeContainer(tree: ReactTestRenderer, width: number, height = 720) {
  const rootView = tree.root.findByProps({ testID: 'tonsu-music-screen' });
  rootView.props.onLayout({
    nativeEvent: { layout: { x: 0, y: 0, width, height } },
  });
}

function renderMusic(
  insets = { top: 24, bottom: 32, left: 0, right: 0 },
  onClose = jest.fn(),
) {
  return (
    <SafeAreaInsetsContext.Provider value={insets}>
      <ThemeProvider>
        <TonsuMusicScreen onClose={onClose} />
      </ThemeProvider>
    </SafeAreaInsetsContext.Provider>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Dimensions, 'get').mockReturnValue({
    width: 1280,
    height: 720,
    scale: 1,
    fontScale: 1,
  });
  const timing = Animated.timing;
  jest
    .spyOn(Animated, 'timing')
    .mockImplementation((value, config) =>
      timing(value, { ...config, useNativeDriver: false }),
    );
  const spring = Animated.spring;
  jest
    .spyOn(Animated, 'spring')
    .mockImplementation((value, config) =>
      spring(value, { ...config, useNativeDriver: false }),
    );
  jest.mocked(nativeLib.getSources).mockResolvedValue({
    sources: [usbSource],
    audioPermission: 'granted',
    videoPermission: 'granted',
  });
  jest.mocked(nativeLib.getCounts).mockResolvedValue({ audio: 2, video: 0 });
  jest
    .mocked(nativeLib.getFolders)
    .mockImplementation(async (_source, parent) =>
      parent === '' ? [{ id: 'jazz', parent: '', name: 'Jazz Classics' }] : [],
    );
  jest.mocked(nativeLib.getMedia).mockResolvedValue([trackA, trackB]);
  jest
    .mocked(nativeLib.resolveArtwork!)
    .mockResolvedValue({ uri: null, palette: null });
  jest.mocked(nativeLib.readCollections!).mockResolvedValue(
    encodeCollections({
      ...EMPTY_COLLECTIONS,
      playlists: [
        {
          id: 'pl-1',
          name: 'Highway Favorites',
          createdAt: 1,
          updatedAt: 1,
          items: [snapshotFromMediaEntry(trackA)],
        },
      ],
    }),
  );
  jest.mocked(nativeLib.writeCollections!).mockResolvedValue(undefined);
  jest.mocked(nativeLib.resolveEntries!).mockResolvedValue([
    {
      mediaId: trackA.id,
      sourceId: trackA.sourceId,
      status: 'available',
      entry: trackA,
    },
  ]);
  jest.mocked(playback.getState).mockResolvedValue(playingState);
  jest.mocked(playback.getQueue).mockResolvedValue(queuePage);
  jest.mocked(playback.toggle).mockResolvedValue(true);
  jest.mocked(playback.next).mockResolvedValue(true);
  jest.mocked(playback.previous).mockResolvedValue(true);
  jest.mocked(playback.setShuffle).mockResolvedValue(true);
  jest.mocked(playback.setRepeat).mockResolvedValue(true);
  jest.mocked(playback.playQueue).mockResolvedValue(true);
  jest.mocked(playback.seek).mockResolvedValue(true);
  jest.mocked(playback.clearUpcoming).mockResolvedValue(true);
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('selects expanded, compact, and narrow categories from available width after safe-area insets', () => {
  expect(MUSIC_BREAKPOINTS).toEqual({
    expandedMinWidth: 960,
    compactMinWidth: 480,
  });
  expect(resolveMusicLayoutCategory(1280)).toBe('expanded');
  expect(resolveMusicLayoutCategory(960)).toBe('expanded');
  expect(resolveMusicLayoutCategory(959)).toBe('compact');
  expect(resolveMusicLayoutCategory(838)).toBe('compact');
  expect(resolveMusicLayoutCategory(635)).toBe('compact');
  expect(resolveMusicLayoutCategory(480)).toBe('compact');
  expect(resolveMusicLayoutCategory(479)).toBe('narrow');
  expect(resolveMusicLayoutCategory(432)).toBe('narrow');

  // Horizontal safe-area insets reduce available content width and affect category selection
  const insetNarrow = resolveMusicLayout(500, 720, {
    top: 24,
    bottom: 32,
    left: 24,
    right: 24,
  });
  expect(insetNarrow.contentWidth).toBe(452);
  expect(insetNarrow.category).toBe('narrow');
  expect(insetNarrow.isNarrow).toBe(true);

  const compactTight = resolveMusicLayout(635, 720, {
    top: 24,
    bottom: 32,
    left: 0,
    right: 0,
  });
  expect(compactTight.category).toBe('compact');
  expect(compactTight.isTightCompact).toBe(true);
  expect(compactTight.isUltraNarrow).toBe(false);

  const ultraNarrow = resolveMusicLayout(320, 480, {
    top: 24,
    bottom: 32,
    left: 0,
    right: 0,
  });
  expect(ultraNarrow.category).toBe('narrow');
  expect(ultraNarrow.isUltraNarrow).toBe(true);
  expect(ultraNarrow.isShortHeight).toBe(true);
});

test('keeps navigation and Home/Back accessible across expanded, compact, narrow, and ultra-narrow widths', async () => {
  let tree!: ReactTestRenderer;
  try {
    await act(async () => {
      tree = create(renderMusic());
    });

    // Expanded (1280dp): brand label + all 4 tabs visible
    expect(collectText(tree)).toContain('Tonsu Music');
    for (const id of ['nowPlaying', 'songs', 'folders', 'collections']) {
      expect(
        tree.root.findByProps({ testID: `music-tab-${id}` }),
      ).toBeDefined();
    }

    // Equal split-screen Compact (635dp): hides brand label to prevent overflow, keeps all 4 tabs
    await act(async () => resizeContainer(tree, 635, 720));
    expect(collectText(tree)).not.toContain('Tonsu Music');
    expect(
      tree.root.findByProps({ testID: 'music-close-button' }),
    ).toBeDefined();
    for (const id of ['nowPlaying', 'songs', 'folders', 'collections']) {
      expect(
        tree.root.findByProps({ testID: `music-tab-${id}` }),
      ).toBeDefined();
    }

    // Smallest Android 13 split-screen Narrow (432dp): all 4 tabs remain directly accessible
    await act(async () => resizeContainer(tree, 432, 720));
    expect(
      tree.root.findByProps({ testID: 'music-close-button' }),
    ).toBeDefined();
    for (const id of ['nowPlaying', 'songs', 'folders', 'collections']) {
      const tab = tree.root.findByProps({ testID: `music-tab-${id}` });
      expect(tab.props.accessibilityLabel).toBeTruthy();
    }
    await act(async () => {
      tree.root.findByProps({ testID: 'music-tab-folders' }).props.onPress();
    });
    expect(tree.root.findByProps({ testID: 'folders-screen' })).toBeDefined();

    // Ultra-narrow (< 360dp): switches to accessible navigation overflow menu
    await act(async () => resizeContainer(tree, 320, 720));
    const trigger = tree.root.findByProps({ testID: 'music-nav-overflow' });
    await act(async () => trigger.props.onPress());
    expect(
      tree.root.findByProps({ testID: 'music-nav-overflow-menu' }),
    ).toBeDefined();
    await act(async () => {
      tree.root
        .findByProps({ testID: 'music-tab-collections' })
        .props.onPress();
    });
    expect(
      tree.root.findByProps({ testID: 'collections-screen' }),
    ).toBeDefined();
    // Active tab survives resizing back to expanded fullscreen
    await act(async () => resizeContainer(tree, 1280, 720));
    expect(
      tree.root.findByProps({ testID: 'collections-screen' }),
    ).toBeDefined();
    expect(
      tree.root.findByProps({ testID: 'music-tab-collections' }).props
        .accessibilityState.selected,
    ).toBe(true);
  } finally {
    await act(async () => tree?.unmount());
  }
});

test('keeps Now Playing and Mini Player playback controls accessible across all layout categories', async () => {
  let tree!: ReactTestRenderer;
  try {
    await act(async () => {
      tree = create(renderMusic());
    });

    // Test Now Playing controls at Compact (635dp) and Narrow (432dp)
    for (const width of [635, 432]) {
      await act(async () => resizeContainer(tree, width, 720));
      expect(tree.root.findByProps({ testID: 'np-previous' })).toBeDefined();
      expect(tree.root.findByProps({ testID: 'np-toggle' })).toBeDefined();
      expect(tree.root.findByProps({ testID: 'np-next' })).toBeDefined();
      expect(tree.root.findByProps({ testID: 'np-shuffle' })).toBeDefined();
      expect(tree.root.findByProps({ testID: 'np-repeat' })).toBeDefined();
      expect(tree.root.findByProps({ testID: 'np-favorite' })).toBeDefined();
      expect(
        tree.root.findByProps({ testID: 'np-queue-toggle' }),
      ).toBeDefined();
    }

    // Trigger playback controls at narrow 432dp
    await act(async () => {
      tree.root.findByProps({ testID: 'np-toggle' }).props.onPress();
      tree.root.findByProps({ testID: 'np-next' }).props.onPress();
      tree.root.findByProps({ testID: 'np-shuffle' }).props.onPress();
      tree.root.findByProps({ testID: 'np-repeat' }).props.onPress();
    });
    expect(playback.toggle).toHaveBeenCalledTimes(1);
    expect(playback.next).toHaveBeenCalledTimes(1);
    expect(playback.setShuffle).toHaveBeenCalledWith(true);
    expect(playback.setRepeat).toHaveBeenCalledWith(2);

    // Ultra-narrow (< 360dp): keeps primary transport and moves shuffle/repeat into secondary menu
    await act(async () => resizeContainer(tree, 320, 720));
    expect(tree.root.findByProps({ testID: 'np-previous' })).toBeDefined();
    expect(tree.root.findByProps({ testID: 'np-toggle' })).toBeDefined();
    expect(tree.root.findByProps({ testID: 'np-next' })).toBeDefined();
    expect(tree.root.findAllByProps({ testID: 'np-shuffle' })).toHaveLength(0);
    await act(async () => {
      tree.root.findByProps({ testID: 'np-more-actions' }).props.onPress();
    });
    expect(
      tree.root.findByProps({ testID: 'np-secondary-menu' }),
    ).toBeDefined();
    expect(tree.root.findByProps({ testID: 'np-shuffle' })).toBeDefined();
    expect(tree.root.findByProps({ testID: 'np-repeat' })).toBeDefined();

    // Switch to Songs at narrow 432dp and verify Mini Player accessibility & bottom inset
    await act(async () => resizeContainer(tree, 432, 720));
    await act(async () => {
      tree.root.findByProps({ testID: 'music-tab-songs' }).props.onPress();
    });
    const mini = tree.root.findByProps({ testID: 'music-mini-player' });
    expect(mini).toBeDefined();
    expect(collectText(tree)).toContain('Very Long Midnight Coastal Drive');
    expect(tree.root.findByProps({ testID: 'mini-player-prev' })).toBeDefined();
    expect(
      tree.root.findByProps({ testID: 'mini-player-toggle' }),
    ).toBeDefined();
    expect(tree.root.findByProps({ testID: 'mini-player-next' })).toBeDefined();

    await act(async () => {
      tree.root.findByProps({ testID: 'mini-player-toggle' }).props.onPress();
    });
    expect(playback.toggle).toHaveBeenCalledTimes(2);
    expect(tree.root.findByProps({ testID: 'songs-screen' })).toBeDefined();

    await act(async () => {
      tree.root.findByProps({ testID: 'mini-player-open' }).props.onPress();
    });
    expect(
      tree.root.findByProps({ testID: 'now-playing-screen' }),
    ).toBeDefined();
  } finally {
    await act(async () => tree?.unmount());
  }
});

test('preserves Songs search/filter/sort state, Folders trail, Collection detail, and playback continuity across resizes', async () => {
  let tree!: ReactTestRenderer;
  try {
    await act(async () => {
      tree = create(renderMusic());
    });

    const initialSubscribeCalls = jest.mocked(playback.subscribe).mock.calls
      .length;
    const initialLibrarySubscribeCalls = jest.mocked(mediaLibrary!.subscribe)
      .mock.calls.length;

    // 1. Songs tab: set search query, audio filter, and sort order in Expanded
    await act(async () => {
      tree.root.findByProps({ testID: 'music-tab-songs' }).props.onPress();
    });
    await act(async () => {
      tree.root
        .findByProps({ testID: 'songs-search-input' })
        .props.onChangeText('Midnight');
      tree.root.findByProps({ testID: 'songs-filter-audio' }).props.onPress();
      tree.root.findByProps({ testID: 'songs-sort-button' }).props.onPress();
    });

    // Resize Expanded (1280) -> Compact (635) -> Narrow (432) -> Wide Compact (838) -> Expanded (1280)
    await act(async () => resizeContainer(tree, 635, 720));
    expect(
      tree.root.findByProps({ testID: 'songs-search-input' }).props.value,
    ).toBe('Midnight');
    expect(
      tree.root.findByProps({ testID: 'songs-filter-audio' }).props
        .accessibilityState.selected,
    ).toBe(true);
    expect(tree.root.findByProps({ testID: 'songs-play-all' })).toBeDefined();
    expect(
      tree.root.findByProps({ testID: 'songs-shuffle-all' }),
    ).toBeDefined();

    await act(async () => resizeContainer(tree, 432, 720));
    expect(
      tree.root.findByProps({ testID: 'songs-search-input' }).props.value,
    ).toBe('Midnight');
    // Narrow mode shows Filters toggle reflecting active filter count and opens tray with preserved state
    const filtersToggle = tree.root.findByProps({
      testID: 'songs-filters-toggle',
    });
    expect(filtersToggle.props.accessibilityLabel).toContain('2 active');
    await act(async () => filtersToggle.props.onPress());
    expect(
      tree.root.findByProps({ testID: 'songs-filter-audio' }).props
        .accessibilityState.selected,
    ).toBe(true);
    expect(
      tree.root.findByProps({ testID: 'songs-sort-button' }).props
        .accessibilityLabel,
    ).toContain('Recent');

    await act(async () => resizeContainer(tree, 838, 720));
    await act(async () => resizeContainer(tree, 1280, 720));
    expect(
      tree.root.findByProps({ testID: 'songs-search-input' }).props.value,
    ).toBe('Midnight');

    // 2. Folders tab: navigate into subfolder, resize across categories, verify trail + Rescan/Play/Shuffle stay intact
    await act(async () => {
      tree.root.findByProps({ testID: 'music-tab-folders' }).props.onPress();
    });
    await act(async () => {
      tree.root
        .findByProps({ accessibilityLabel: 'Open folder Jazz Classics' })
        .props.onPress();
    });
    expect(tree.root.findByProps({ testID: 'folders-back' })).toBeDefined();

    await act(async () => resizeContainer(tree, 635, 720));
    expect(tree.root.findByProps({ testID: 'folders-back' })).toBeDefined();
    expect(
      tree.root.findByProps({ testID: 'folders-scan-source' }),
    ).toBeDefined();
    expect(
      tree.root.findByProps({ testID: 'folders-play-folder' }),
    ).toBeDefined();
    expect(
      tree.root.findByProps({ testID: 'folders-shuffle-folder' }),
    ).toBeDefined();

    await act(async () => resizeContainer(tree, 432, 720));
    expect(tree.root.findByProps({ testID: 'folders-back' })).toBeDefined();
    expect(
      tree.root.findByProps({ testID: 'folders-scan-source' }),
    ).toBeDefined();
    expect(
      tree.root.findByProps({ testID: 'folders-play-folder' }),
    ).toBeDefined();
    expect(
      tree.root.findByProps({ testID: 'folders-shuffle-folder' }),
    ).toBeDefined();

    // 3. Collections tab: open playlist detail and resize across categories
    await act(async () => {
      tree.root
        .findByProps({ testID: 'music-tab-collections' })
        .props.onPress();
    });
    await act(async () => {
      tree.root
        .findByProps({ testID: 'collections-playlist-pl-1' })
        .props.onPress();
    });
    expect(
      tree.root.findByProps({ testID: 'collection-detail-playlist' }),
    ).toBeDefined();
    await act(async () => resizeContainer(tree, 635, 720));
    expect(
      tree.root.findByProps({ testID: 'collection-detail-playlist' }),
    ).toBeDefined();
    expect(
      tree.root.findByProps({ testID: 'collection-play-all' }),
    ).toBeDefined();
    expect(
      tree.root.findByProps({ testID: 'collection-shuffle-all' }),
    ).toBeDefined();
    expect(
      tree.root.findByProps({ testID: 'playlist-add-songs-button' }),
    ).toBeDefined();

    // 4. Continuity assertions: resizing never restarted playback, sought, rescanned, or duplicated listeners
    expect(playback.play).not.toHaveBeenCalled();
    expect(playback.playQueue).not.toHaveBeenCalled();
    expect(playback.seek).not.toHaveBeenCalled();
    expect(playback.stop).not.toHaveBeenCalled();
    expect(nativeLib.scanSource).not.toHaveBeenCalled();
    expect(jest.mocked(playback.subscribe).mock.calls.length).toBe(
      initialSubscribeCalls,
    );
    expect(jest.mocked(mediaLibrary!.subscribe).mock.calls.length).toBe(
      initialLibrarySubscribeCalls,
    );
  } finally {
    await act(async () => tree?.unmount());
  }
});
