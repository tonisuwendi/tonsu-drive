import {
  AppState,
  FlatList,
  Pressable,
  ScrollView,
  type AppStateStatus,
} from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import { VideoPlaybackTest } from '../src/features/playback/VideoPlaybackTest';
import { VideoSurfaceView } from '../src/features/playback/VideoSurfaceView';
import {
  playback,
  type PlaybackState,
} from '../src/features/playback/playback';
import * as playbackHook from '../src/features/playback/usePlaybackState';
import * as mediaLibraryHook from '../src/features/media-library/useMediaLibrary';
import * as catalogPageHook from '../src/features/media-library/useCatalogPage';
import { friendlyPlaybackError } from '../src/features/music/musicFormat';

beforeAll(() => {
  expect([FlatList, Pressable, ScrollView]).toHaveLength(3);
});

jest.mock('../src/features/playback/playback', () => ({
  ...jest.requireActual('../src/features/playback/playback'),
  playback: {
    getState: jest.fn(),
    playEntry: jest.fn().mockResolvedValue(true),
    playQueue: jest.fn().mockResolvedValue(true),
    playVideoEntry: jest.fn().mockResolvedValue(true),
    playVideoQueue: jest.fn().mockResolvedValue(true),
    playVideoCatalog: jest.fn().mockResolvedValue(true),
    setMode: jest.fn().mockResolvedValue(true),
    suspendVideo: jest.fn().mockResolvedValue(true),
    play: jest.fn().mockResolvedValue(true),
    pause: jest.fn().mockResolvedValue(true),
    toggle: jest.fn().mockResolvedValue(true),
    seek: jest.fn().mockResolvedValue(true),
    previous: jest.fn().mockResolvedValue(true),
    next: jest.fn().mockResolvedValue(true),
    subscribe: jest.fn(() => ({ remove: jest.fn() })),
  },
}));

const sampleVideos = [
  {
    id: 'vid-1',
    sourceId: 'primary',
    folderId: 'Movies',
    filename: 'colorbars-with-audio.mp4',
    uri: 'content://media/external/video/media/1',
    kind: 'video' as const,
    mime: 'video/mp4',
    title: 'Color Bars With Audio',
    artist: null,
    album: null,
    duration: 24000,
    size: 102400,
    modified: 1700000000,
    hasAudio: true,
    artwork: false,
  },
  {
    id: 'vid-2',
    sourceId: 'primary',
    folderId: 'Movies',
    filename: 'silent-video.mp4',
    uri: 'content://media/external/video/media/2',
    kind: 'video' as const,
    mime: 'video/mp4',
    title: 'Silent Video',
    artist: null,
    album: null,
    duration: 12000,
    size: 64000,
    modified: 1700000001,
    hasAudio: false,
    artwork: false,
  },
];

const videoPlayingState: PlaybackState = {
  status: 'playing',
  mode: 'video',
  requestedMode: 'video',
  surfaceReady: true,
  current: {
    entryId: 'entry-v1',
    mediaId: 'vid-1',
    sourceId: 'primary',
    title: 'Color Bars With Audio',
    artist: null,
    album: null,
    kind: 'video',
  },
  playing: true,
  playIntent: true,
  togglePauses: true,
  buffering: false,
  position: 8000,
  duration: 24000,
  index: 0,
  effectiveIndex: 0,
  queueSize: 2,
  queueRevision: 1,
  shuffle: false,
  repeat: 0,
  canSeek: true,
  hasNext: true,
  hasPrevious: true,
  hasAudio: true,
  hasVideo: true,
  audioSelected: true,
  videoDisabled: false,
  videoSelected: true,
  videoWidth: 1280,
  videoHeight: 720,
  canWatchVideo: true,
  canListenAsAudio: true,
  restoredPlayIntent: false,
};

function collectText(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(collectText).join('');
  if (node && typeof node === 'object' && 'children' in node) {
    return collectText((node as { children?: unknown }).children);
  }
  return '';
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(mediaLibraryHook, 'useMediaLibrary').mockReturnValue({
    snapshot: {
      sources: [
        {
          id: 'primary',
          name: 'Internal Storage',
          storageType: 'primary',
          strategy: 'mediaStore',
          availability: 'ready',
          access: 'granted',
          readable: true,
          removable: false,
          lastScan: 1700000000,
          audioCount: 1,
          videoCount: 2,
        },
      ],
      audioPermission: 'granted',
      videoPermission: 'granted',
    },
    counts: { audio: 1, video: 2 },
    revision: 1,
    loading: false,
    busy: false,
    blocked: false,
    error: undefined,
    notice: undefined,
    progress: undefined,
    scanning: undefined,
    result: undefined,
    refresh: jest.fn(),
    requestPermissions: jest.fn(),
    addFolder: jest.fn(),
    removeSource: jest.fn(),
    scan: jest.fn(),
    cancelScan: jest.fn(),
    openSettings: jest.fn(),
  } as unknown as ReturnType<typeof mediaLibraryHook.useMediaLibrary>);

  jest.spyOn(catalogPageHook, 'useCatalogPage').mockReturnValue({
    rows: sampleVideos.map(media => ({ type: 'media', media })),
    loading: false,
    error: undefined,
    loadMore: jest.fn(),
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('M6.1 Shared Video Playback Foundation', () => {
  test('VideoSurfaceView renders safely when native view manager is absent in Jest', async () => {
    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(<VideoSurfaceView testID="surface-check" active />);
      });
      expect(tree.root.findByProps({ testID: 'surface-check' })).toBeDefined();
    } finally {
      await act(async () => tree.unmount());
    }
  });

  test('starts video playback, switches Video <-> Audio-only preserving queue, and suspends video on background/unmount', async () => {
    let appListener: ((state: AppStateStatus) => void) | undefined;
    const appRemove = jest.fn();
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_event, listener) => {
        appListener = listener;
        return { remove: appRemove };
      });

    const stateSpy = jest
      .spyOn(playbackHook, 'usePlaybackState')
      .mockReturnValue({ state: videoPlayingState, error: undefined });

    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(
          <ThemeProvider>
            <VideoPlaybackTest />
          </ThemeProvider>,
        );
      });

      // Selecting a local video starts video queue through shared engine
      await act(async () => {
        tree.root
          .findByProps({ testID: 'video-test-item-vid-1' })
          .props.onPress();
      });
      expect(playback.playQueue).toHaveBeenCalledWith(
        [
          { mediaId: 'vid-1', sourceId: 'primary' },
          { mediaId: 'vid-2', sourceId: 'primary' },
        ],
        0,
        'video',
      );

      // Diagnostic section displays real track & surface state
      const diagText = collectText(
        tree.root.findByProps({ testID: 'video-test-diagnostics' }),
      );
      expect(diagText).toContain('video');
      expect(diagText).toContain('ready');
      expect(diagText).toContain('1280×720');
      expect(diagText).toContain('entry-v1');

      // Switch Video -> Listen as Audio (mode = audioOnly)
      const listenButton = tree.root.findByProps({ label: 'Listen as Audio' });
      await act(async () => {
        await listenButton.props.onPress();
      });
      expect(playback.setMode).toHaveBeenCalledWith('audioOnly');

      // Simulate audio-only paused state -> switch Audio-only -> Watch Video while paused
      stateSpy.mockReturnValue({
        state: {
          ...videoPlayingState,
          status: 'paused',
          mode: 'audioOnly',
          requestedMode: 'audioOnly',
          playing: false,
          playIntent: false,
          togglePauses: false,
          videoDisabled: true,
          videoSelected: false,
          canWatchVideo: true,
          canListenAsAudio: true,
        },
        error: undefined,
      });
      await act(async () => {
        tree.update(
          <ThemeProvider>
            <VideoPlaybackTest />
          </ThemeProvider>,
        );
      });

      const watchButton = tree.root.findByProps({ label: 'Watch Video' });
      await act(async () => {
        await watchButton.props.onPress();
      });
      expect(playback.setMode).toHaveBeenCalledWith('video');

      // Backgrounding suspends video presentation without touching audioOnly
      await act(async () => {
        appListener?.('background');
      });
      expect(playback.suspendVideo).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => tree.unmount());
    }
    // Unmount also calls suspendVideo cleanly
    expect(playback.suspendVideo).toHaveBeenCalledTimes(2);
    expect(appRemove).toHaveBeenCalledTimes(1);
  });

  test('disables Listen as Audio clearly for silent videos without an audio track', async () => {
    jest.spyOn(playbackHook, 'usePlaybackState').mockReturnValue({
      state: {
        ...videoPlayingState,
        current: {
          entryId: 'entry-v2',
          mediaId: 'vid-2',
          sourceId: 'primary',
          title: 'Silent Video',
          artist: null,
          album: null,
          kind: 'video',
        },
        hasAudio: false,
        audioSelected: false,
        hasVideo: true,
        videoSelected: true,
        canWatchVideo: true,
        canListenAsAudio: false,
      },
      error: undefined,
    });

    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(
          <ThemeProvider>
            <VideoPlaybackTest />
          </ThemeProvider>,
        );
      });

      const listenButton = tree.root.findByProps({ label: 'Listen as Audio' });
      expect(listenButton.props.disabled).toBe(true);
      expect(collectText(tree.root)).toContain('Listen as Audio unavailable');
    } finally {
      await act(async () => tree.unmount());
    }
  });

  test('displays structured errors for corrupt/unsupported videos and USB source disconnection', async () => {
    expect(
      friendlyPlaybackError({
        code: 'noPlayableVideoTrack',
        message: 'missing',
      }),
    ).toContain('playable video track');
    expect(
      friendlyPlaybackError({
        code: 'videoDecoderError',
        message: 'decoder',
      }),
    ).toBe('A video decoder error interrupted playback.');
    expect(
      friendlyPlaybackError({
        code: 'surfaceUnavailable',
        message: 'surface',
      }),
    ).toContain('video player');

    jest.spyOn(playbackHook, 'usePlaybackState').mockReturnValue({
      state: {
        ...videoPlayingState,
        status: 'sourceUnavailable',
        playing: false,
        canWatchVideo: false,
        canListenAsAudio: false,
        error: {
          code: 'sourceUnavailable',
          message: 'Reconnect the original storage source, then press Play.',
        },
      },
      error: undefined,
    });

    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(
          <ThemeProvider>
            <VideoPlaybackTest />
          </ThemeProvider>,
        );
      });

      expect(
        collectText(tree.root.findByProps({ testID: 'video-test-error' })),
      ).toContain('Reconnect the original storage source');
    } finally {
      await act(async () => tree.unmount());
    }
  });
});
