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
  addTracksToPlaylistRecord,
  addTrackToPlaylistRecord,
  createPlaylistRecord,
  decodeCollections,
  deletePlaylistRecord,
  EMPTY_COLLECTIONS,
  encodeCollections,
  isTrackFavorited,
  renamePlaylistRecord,
  removeTrackFromPlaylistRecord,
  reorderPlaylistItems,
  snapshotFromMediaEntry,
  toggleFavoriteTrack,
} from '../src/features/music/collectionsModel';
import { clearArtworkMemoryCache } from '../src/features/music/useTrackArtwork';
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

const trackOffline: MediaEntry = {
  id: 'track-offline',
  sourceId: 'usb-offline',
  uri: 'content://usb-offline/track-offline',
  filename: '03_road_home.mp3',
  title: 'Road Home',
  artist: 'Highway Band',
  album: null,
  kind: 'audio',
  mime: 'audio/mpeg',
  duration: 240000,
  size: 9000000,
  modified: 1700000002000,
  folderId: 'root',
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
  queueSize: 3,
  queueRevision: 1,
  shuffle: true,
  repeat: 1,
  canSeek: true,
  hasNext: true,
  hasPrevious: true,
  audioSelected: true,
  videoDisabled: true,
  videoSelected: false,
  restoredPlayIntent: false,
};

const sampleQueuePage: QueuePage = {
  entries: [
    {
      entryId: 'entry-1',
      mediaId: trackA.id,
      sourceId: trackA.sourceId,
      title: trackA.title,
      artist: trackA.artist,
      album: trackA.album,
      kind: 'audio',
    },
    {
      entryId: 'entry-2',
      mediaId: trackB.id,
      sourceId: trackB.sourceId,
      title: trackB.title,
      artist: trackB.artist,
      album: null,
      kind: 'audio',
    },
    {
      // Duplicate mediaId with distinct entryId
      entryId: 'entry-3',
      mediaId: trackB.id,
      sourceId: trackB.sourceId,
      title: trackB.title,
      artist: trackB.artist,
      album: null,
      kind: 'audio',
    },
  ],
  total: 3,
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

function wrap() {
  return (
    <SafeAreaInsetsContext.Provider
      value={{ top: 0, bottom: 0, left: 0, right: 0 }}
    >
      <ThemeProvider>
        <TonsuMusicScreen onClose={jest.fn()} />
      </ThemeProvider>
    </SafeAreaInsetsContext.Provider>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  clearArtworkMemoryCache();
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
    .mockResolvedValue([{ id: 'jazz', parent: '', name: 'Jazz' }]);
  jest.mocked(nativeLib.getMedia).mockResolvedValue([trackA, trackB]);
  jest
    .mocked(nativeLib.resolveArtwork!)
    .mockResolvedValue({ uri: null, palette: null });
  jest
    .mocked(nativeLib.readCollections!)
    .mockResolvedValue(encodeCollections(EMPTY_COLLECTIONS));
  jest.mocked(nativeLib.writeCollections!).mockResolvedValue(undefined);
  jest.mocked(nativeLib.resolveEntries!).mockResolvedValue([]);
  jest.mocked(playback.getState).mockResolvedValue(playingState);
  jest.mocked(playback.getQueue).mockResolvedValue(sampleQueuePage);
  jest.mocked(playback.playQueue).mockResolvedValue(true);
  jest.mocked(playback.setShuffle).mockResolvedValue(true);
  jest.mocked(playback.insertNext).mockResolvedValue(true);
  jest.mocked(playback.append).mockResolvedValue(true);
  jest.mocked(playback.select).mockResolvedValue(true);
  jest.mocked(playback.remove).mockResolvedValue(true);
  jest.mocked(playback.move).mockResolvedValue(true);
  jest.mocked(playback.clearUpcoming).mockResolvedValue(true);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('collectionsModel domain logic', () => {
  test('toggles favorites without duplicates and preserves stable identity', () => {
    const snapA = snapshotFromMediaEntry(trackA, 100);
    const snapB = snapshotFromMediaEntry(trackB, 200);

    const added = toggleFavoriteTrack(EMPTY_COLLECTIONS, snapA);
    expect(added.favorited).toBe(true);
    expect(isTrackFavorited(added.state, trackA.id, trackA.sourceId)).toBe(
      true,
    );

    const withB = toggleFavoriteTrack(added.state, snapB);
    expect(withB.state.favorites.map(f => f.mediaId)).toEqual([
      'track-b',
      'track-a',
    ]);

    const removed = toggleFavoriteTrack(withB.state, snapA);
    expect(removed.favorited).toBe(false);
    expect(removed.state.favorites.map(f => f.mediaId)).toEqual(['track-b']);
  });

  test('manages playlist lifecycle, duplicate prevention, and track reordering', () => {
    const snapA = snapshotFromMediaEntry(trackA, 100);
    const snapB = snapshotFromMediaEntry(trackB, 200);
    const snapC = snapshotFromMediaEntry(trackOffline, 300);

    const created = createPlaylistRecord(
      EMPTY_COLLECTIONS,
      '  Road   Trip  ',
      10,
    );
    expect(created.playlist?.name).toBe('Road Trip');
    const plId = created.playlist!.id;

    // Blank names rejected
    expect(createPlaylistRecord(created.state, '   ').playlist).toBeNull();

    // Add tracks and prevent duplicates
    const r1 = addTrackToPlaylistRecord(created.state, plId, snapA, 11);
    expect(r1.outcome).toBe('added');
    const rDup = addTrackToPlaylistRecord(r1.state, plId, snapA, 12);
    expect(rDup.outcome).toBe('duplicate');
    expect(rDup.state.playlists[0].items).toHaveLength(1);

    const r2 = addTrackToPlaylistRecord(r1.state, plId, snapB, 13);
    const r3 = addTrackToPlaylistRecord(r2.state, plId, snapC, 14);
    expect(r3.state.playlists[0].items.map(i => i.mediaId)).toEqual([
      'track-a',
      'track-b',
      'track-offline',
    ]);

    // Reorder track 2 -> 0
    const reordered = reorderPlaylistItems(r3.state, plId, 2, 0, 15);
    expect(reordered.playlists[0].items.map(i => i.mediaId)).toEqual([
      'track-offline',
      'track-a',
      'track-b',
    ]);

    // Rename
    const renamed = renamePlaylistRecord(reordered, plId, 'Evening Drive', 16);
    expect(renamed.updated).toBe(true);
    expect(renamed.state.playlists[0].name).toBe('Evening Drive');

    // Remove single track
    const removedTrack = removeTrackFromPlaylistRecord(
      renamed.state,
      plId,
      trackA.id,
      trackA.sourceId,
      17,
    );
    expect(removedTrack.playlists[0].items.map(i => i.mediaId)).toEqual([
      'track-offline',
      'track-b',
    ]);

    // Delete playlist
    const deleted = deletePlaylistRecord(removedTrack, plId);
    expect(deleted.playlists).toHaveLength(0);
  });

  test('bulk adds tracks in one atomic operation while skipping duplicates', () => {
    const snapA = snapshotFromMediaEntry(trackA, 100);
    const snapB = snapshotFromMediaEntry(trackB, 200);
    const snapC = snapshotFromMediaEntry(trackOffline, 300);

    const created = createPlaylistRecord(EMPTY_COLLECTIONS, 'Java', 10);
    const plId = created.playlist!.id;
    const seeded = addTrackToPlaylistRecord(created.state, plId, snapA, 11);

    // Batch contains an already-existing track, two new tracks, and an intra-batch duplicate
    const bulk = addTracksToPlaylistRecord(
      seeded.state,
      plId,
      [snapA, snapB, snapC, snapB],
      12,
    );
    expect(bulk.missing).toBe(false);
    expect(bulk.addedCount).toBe(2);
    expect(bulk.duplicateCount).toBe(2);
    expect(bulk.state.playlists[0].items.map(i => i.mediaId)).toEqual([
      'track-a',
      'track-b',
      'track-offline',
    ]);

    // Missing playlist returns missing=true without mutating state
    const missing = addTracksToPlaylistRecord(bulk.state, 'nope', [snapB], 13);
    expect(missing.missing).toBe(true);
    expect(missing.addedCount).toBe(0);
  });

  test('encodes/decodes versioned JSON safely and recovers from corrupted data', () => {
    const snapA = snapshotFromMediaEntry(trackA, 100);
    let state = toggleFavoriteTrack(EMPTY_COLLECTIONS, snapA).state;
    const created = createPlaylistRecord(state, 'Night Mix', 200);
    state = addTrackToPlaylistRecord(
      created.state,
      created.playlist!.id,
      snapA,
      201,
    ).state;

    const decoded = decodeCollections(encodeCollections(state));
    expect(decoded.favorites).toHaveLength(1);
    expect(decoded.playlists).toHaveLength(1);
    expect(decoded.playlists[0].name).toBe('Night Mix');
    expect(decoded.playlists[0].items[0].mediaId).toBe('track-a');

    // Corrupted / unsupported versions fall back cleanly
    expect(decodeCollections('{broken json')).toEqual(EMPTY_COLLECTIONS);
    expect(
      decodeCollections('{"version":99,"favorites":[],"playlists":[]}'),
    ).toEqual(EMPTY_COLLECTIONS);
    // Deduplicates duplicate entries on load
    const dupRaw = JSON.stringify({
      version: 1,
      favorites: [snapA, snapA],
      playlists: [
        {
          id: 'p1',
          name: 'Dupes',
          createdAt: 1,
          updatedAt: 1,
          items: [snapA, snapA],
        },
      ],
    });
    const cleaned = decodeCollections(dupRaw);
    expect(cleaned.favorites).toHaveLength(1);
    expect(cleaned.playlists[0].items).toHaveLength(1);
  });
});

describe('M4 UI & native synchronization', () => {
  test('toggles favorite from Now Playing and persists through CollectionsStore bridge', async () => {
    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(wrap());
      });

      const favBtn = tree.root.findByProps({ testID: 'np-favorite' });
      expect(favBtn.props.accessibilityState.selected).toBe(false);

      await act(async () => {
        await favBtn.props.onPress();
      });

      expect(nativeLib.writeCollections).toHaveBeenCalledTimes(1);
      const written = decodeCollections(
        jest.mocked(nativeLib.writeCollections!).mock.calls[0][0],
      );
      expect(written.favorites).toHaveLength(1);
      expect(written.favorites[0].mediaId).toBe(trackA.id);
      expect(
        tree.root.findByProps({ testID: 'np-favorite' }).props
          .accessibilityState.selected,
      ).toBe(true);
    } finally {
      await act(async () => {
        tree.unmount();
      });
    }
  });

  test('opens Split Player queue in effective shuffled order and dispatches queue mutations', async () => {
    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(wrap());
      });

      // Open Split Player
      await act(async () => {
        tree.root.findByProps({ testID: 'np-queue-toggle' }).props.onPress();
      });

      expect(playback.getQueue).toHaveBeenCalledWith(0, true);
      expect(
        tree.root.findByProps({ testID: 'split-queue-panel' }),
      ).toBeDefined();
      const text = collectText(tree);
      expect(text).toContain('Repeat one active');
      expect(text).toContain('City Lights');

      // Duplicate occurrences have distinct entryIds
      expect(
        tree.root.findByProps({ testID: 'queue-item-entry-2' }),
      ).toBeDefined();
      expect(
        tree.root.findByProps({ testID: 'queue-item-entry-3' }),
      ).toBeDefined();

      // Select entry-2
      await act(async () => {
        tree.root.findByProps({ testID: 'queue-item-entry-2' }).props.onPress();
      });
      expect(playback.select).toHaveBeenCalledWith('entry-2');

      // Remove only duplicate entry-3
      await act(async () => {
        tree.root
          .findByProps({ testID: 'queue-remove-entry-3' })
          .props.onPress();
      });
      expect(playback.remove).toHaveBeenCalledWith('entry-3');

      // Move via accessibility action (Move Down on entry-2 -> effectiveIndex 2)
      await act(async () => {
        tree.root
          .findByProps({ testID: 'queue-item-entry-2' })
          .props.onAccessibilityAction({
            nativeEvent: { actionName: 'moveDown' },
          });
      });
      expect(playback.move).toHaveBeenCalledWith('entry-2', 2);

      // Redundant Queue toggle is hidden while Split Player is open
      expect(
        tree.root.findAllByProps({ testID: 'np-queue-toggle' }),
      ).toHaveLength(0);

      // Clear upcoming asks for confirmation first
      await act(async () => {
        tree.root
          .findByProps({ testID: 'queue-clear-upcoming' })
          .props.onPress();
      });
      expect(playback.clearUpcoming).not.toHaveBeenCalled();
      expect(
        tree.root.findByProps({ testID: 'clear-upcoming-dialog' }),
      ).toBeDefined();

      // Cancelling leaves queue untouched
      await act(async () => {
        tree.root
          .findByProps({ testID: 'clear-upcoming-dialog-cancel' })
          .props.onPress();
      });
      expect(playback.clearUpcoming).not.toHaveBeenCalled();

      // Confirming invokes clearUpcoming once
      await act(async () => {
        tree.root
          .findByProps({ testID: 'queue-clear-upcoming' })
          .props.onPress();
      });
      await act(async () => {
        tree.root
          .findByProps({ testID: 'clear-upcoming-dialog-confirm' })
          .props.onPress();
      });
      expect(playback.clearUpcoming).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => {
        tree.unmount();
      });
    }
  });

  test('reflects paused state accurately in Split Player queue banner', async () => {
    jest.mocked(playback.getState).mockResolvedValue({
      ...playingState,
      status: 'paused',
      playing: false,
      togglePauses: false,
    });
    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(wrap());
      });
      await act(async () => {
        tree.root.findByProps({ testID: 'np-queue-toggle' }).props.onPress();
      });
      const text = collectText(tree);
      expect(text).toContain('Paused');
      expect(text).not.toContain('Now playing');
    } finally {
      await act(async () => {
        tree.unmount();
      });
    }
  });

  test('bulk adds songs to a playlist in a single write without affecting active playback', async () => {
    const created = createPlaylistRecord(EMPTY_COLLECTIONS, 'Java', 100);
    const plId = created.playlist!.id;
    const seeded = addTrackToPlaylistRecord(
      created.state,
      plId,
      snapshotFromMediaEntry(trackA, 101),
      101,
    ).state;

    jest
      .mocked(nativeLib.readCollections!)
      .mockResolvedValue(encodeCollections(seeded));
    jest.mocked(nativeLib.resolveEntries!).mockResolvedValue([
      {
        mediaId: trackA.id,
        sourceId: trackA.sourceId,
        status: 'available',
        entry: trackA,
      },
    ]);

    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(wrap());
      });

      // Open Collections -> Java playlist
      await act(async () => {
        tree.root
          .findByProps({ testID: 'music-tab-collections' })
          .props.onPress();
      });
      await act(async () => {
        tree.root
          .findByProps({ testID: `collections-playlist-${plId}` })
          .props.onPress();
      });

      // Open Add Songs modal
      await act(async () => {
        tree.root
          .findByProps({ testID: 'playlist-add-songs-button' })
          .props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'bulk-add-songs-modal' }),
      ).toBeDefined();

      // Existing trackA is marked In playlist & disabled; confirm disabled until selection
      expect(
        tree.root.findByProps({ testID: 'bulk-track-row-track-a' }).props
          .disabled,
      ).toBe(true);
      expect(
        tree.root.findByProps({ testID: 'bulk-add-confirm' }).props.disabled,
      ).toBe(true);

      // Select trackB via Select All
      await act(async () => {
        tree.root
          .findByProps({ testID: 'bulk-add-select-all' })
          .props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'bulk-add-confirm' }).props.disabled,
      ).toBe(false);

      // Confirm adds trackB in a single write without mutating active playback
      await act(async () => {
        await tree.root
          .findByProps({ testID: 'bulk-add-confirm' })
          .props.onPress();
      });

      expect(playback.playQueue).not.toHaveBeenCalled();
      expect(nativeLib.writeCollections).toHaveBeenCalledTimes(1);
      const persisted = decodeCollections(
        jest.mocked(nativeLib.writeCollections!).mock.calls[0][0],
      );
      expect(persisted.playlists[0].items.map(i => i.mediaId)).toEqual([
        'track-a',
        'track-b',
      ]);
    } finally {
      await act(async () => {
        tree.unmount();
      });
    }
  });

  test('retains offline USB favorites in Collections detail while playing only available tracks', async () => {
    const initial = toggleFavoriteTrack(
      toggleFavoriteTrack(
        EMPTY_COLLECTIONS,
        snapshotFromMediaEntry(trackOffline, 100),
      ).state,
      snapshotFromMediaEntry(trackA, 200),
    ).state;

    jest
      .mocked(nativeLib.readCollections!)
      .mockResolvedValue(encodeCollections(initial));
    jest.mocked(nativeLib.resolveEntries!).mockResolvedValue([
      {
        mediaId: trackA.id,
        sourceId: trackA.sourceId,
        status: 'available',
        entry: trackA,
      },
      {
        mediaId: trackOffline.id,
        sourceId: trackOffline.sourceId,
        status: 'offline',
        entry: null,
      },
    ]);

    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(wrap());
      });

      // Navigate to Collections tab -> Favorites
      await act(async () => {
        tree.root
          .findByProps({ testID: 'music-tab-collections' })
          .props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'collections-screen' }),
      ).toBeDefined();

      await act(async () => {
        tree.root
          .findByProps({ testID: 'collections-favorites-entry' })
          .props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'collection-detail-favorites' }),
      ).toBeDefined();

      const text = collectText(tree);
      expect(text).toContain('Midnight Drive');
      expect(text).toContain('Road Home');
      expect(text).toContain('1 unavailable');
      expect(text).toContain('Offline');

      // Play All should only queue the available track without crashing or skipping forever
      await act(async () => {
        tree.root
          .findByProps({ testID: 'collection-play-all' })
          .props.onPress();
      });
      expect(playback.playQueue).toHaveBeenCalledWith(
        [{ mediaId: trackA.id, sourceId: trackA.sourceId }],
        0,
      );
    } finally {
      await act(async () => {
        tree.unmount();
      });
    }
  });

  test('opens contextual track action sheet from Songs without starting playback', async () => {
    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(wrap());
      });

      await act(async () => {
        tree.root.findByProps({ testID: 'music-tab-songs' }).props.onPress();
      });

      await act(async () => {
        tree.root.findByProps({ testID: 'track-more-track-b' }).props.onPress();
      });

      expect(playback.playQueue).not.toHaveBeenCalled();
      expect(
        tree.root.findByProps({ testID: 'track-action-sheet' }),
      ).toBeDefined();

      await act(async () => {
        tree.root
          .findByProps({ testID: 'track-action-play-next' })
          .props.onPress();
      });
      expect(playback.insertNext).toHaveBeenCalledWith([
        { mediaId: trackB.id, sourceId: trackB.sourceId },
      ]);
    } finally {
      await act(async () => {
        tree.unmount();
      });
    }
  });
});
