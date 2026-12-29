import { DialogSystemBars } from '../src/components/ui/SystemBarsModal';
import {
  ActivityIndicator,
  Animated,
  AppState,
  Dimensions,
  FlatList,
  Image,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  TextInput,
  useWindowDimensions,
} from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import {
  decodePreferences,
  defaultPreferences,
  encodePreferences,
} from '../src/features/settings/preferences';
import { TonsuVideoScreen } from '../src/features/video/TonsuVideoScreen';
import { VideoPlayerView } from '../src/features/video/components/VideoPlayerView';
import { VideoProvider } from '../src/features/video/VideoContext';
import {
  videoCodecLabel,
  videoContainerLabel,
  videoDisplayTitle,
  videoResolutionLabel,
  videoSecondaryMeta,
} from '../src/features/video/videoFormat';
import {
  formatDisplayMetadata,
  formatVideoDisplayMetadata,
} from '../src/features/music/mediaDisplayFormatter';
import { TrackArtwork } from '../src/features/music/components/TrackArtwork';
import {
  playback,
  type PlaybackState,
} from '../src/features/playback/playback';
import * as playbackHook from '../src/features/playback/usePlaybackState';
import * as mediaLibraryHook from '../src/features/media-library/useMediaLibrary';
import * as catalogPageHook from '../src/features/media-library/useCatalogPage';
import * as artworkHook from '../src/features/music/useTrackArtwork';
import { VideoSurfaceView } from '../src/features/playback/VideoSurfaceView';

beforeAll(() => {
  expect([
    ActivityIndicator,
    Animated,
    FlatList,
    Image,
    Modal,
    PanResponder,
    Pressable,
    ScrollView,
    TextInput,
    useWindowDimensions,
  ]).toHaveLength(10);
});

jest.mock('../src/features/playback/playback', () => ({
  ...jest.requireActual('../src/features/playback/playback'),
  playback: {
    getState: jest.fn(),
    getQueue: jest.fn().mockResolvedValue({
      revision: 1,
      total: 2,
      entries: [
        {
          entryId: 've-1',
          mediaId: 'v-1',
          sourceId: 'primary',
          title: 'Road Trip 4K.mp4',
          artist: null,
          album: null,
          kind: 'video',
        },
        {
          entryId: 've-2',
          mediaId: 'v-2',
          sourceId: 'primary',
          title: 'Silent Dashcam.mkv',
          artist: null,
          album: null,
          kind: 'video',
        },
      ],
    }),
    playEntry: jest.fn().mockResolvedValue(true),
    playQueue: jest.fn().mockResolvedValue(true),
    playVideoEntry: jest.fn().mockResolvedValue(true),
    playVideoQueue: jest.fn().mockResolvedValue(true),
    setMode: jest.fn().mockResolvedValue(true),
    setVideoSpeed: jest.fn().mockResolvedValue(true),
    selectVideoTrack: jest.fn().mockResolvedValue(true),
    suspendVideo: jest.fn().mockResolvedValue(true),
    play: jest.fn().mockResolvedValue(true),
    playVisibleVideo: jest.fn().mockResolvedValue(true),
    pause: jest.fn().mockResolvedValue(true),
    toggle: jest.fn().mockResolvedValue(true),
    seek: jest.fn().mockResolvedValue(true),
    previous: jest.fn().mockResolvedValue(true),
    next: jest.fn().mockResolvedValue(true),
    setShuffle: jest.fn().mockResolvedValue(true),
    setRepeat: jest.fn().mockResolvedValue(true),
    insertNext: jest.fn().mockResolvedValue(true),
    append: jest.fn().mockResolvedValue(true),
    select: jest.fn().mockResolvedValue(true),
    remove: jest.fn().mockResolvedValue(true),
    move: jest.fn().mockResolvedValue(true),
    clearUpcoming: jest.fn().mockResolvedValue(true),
    subscribe: jest.fn(() => ({ remove: jest.fn() })),
  },
}));

const safeAreaMetrics = {
  frame: { x: 0, y: 0, width: 1280, height: 720 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function TestProviders({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaProvider initialMetrics={safeAreaMetrics}>
      <ThemeProvider>{children}</ThemeProvider>
    </SafeAreaProvider>
  );
}

const sampleVideos = [
  {
    id: 'v-1',
    sourceId: 'primary',
    folderId: 'Movies',
    filename: 'Road_Trip_4K.mp4',
    uri: 'content://media/external/video/media/1',
    kind: 'video' as const,
    mime: 'video/mp4',
    title: 'Road_Trip_4K.mp4',
    artist: null,
    album: null,
    duration: 180000,
    size: 5000000,
    modified: 1700000000,
    hasAudio: true,
    artwork: true,
  },
  {
    id: 'v-2',
    sourceId: 'primary',
    folderId: 'Movies',
    filename: 'Silent_Dashcam.mkv',
    uri: 'content://media/external/video/media/2',
    kind: 'video' as const,
    mime: 'video/x-matroska',
    title: 'Silent_Dashcam.mkv',
    artist: null,
    album: null,
    duration: 60000,
    size: 2000000,
    modified: 1700000001,
    hasAudio: false,
    artwork: false,
  },
];

const playingVideoState: PlaybackState = {
  status: 'playing',
  mode: 'video',
  requestedMode: 'video',
  surfaceReady: true,
  current: {
    entryId: 've-1',
    mediaId: 'v-1',
    sourceId: 'primary',
    title: 'Road_Trip_4K.mp4',
    artist: null,
    album: null,
    kind: 'video',
  },
  playing: true,
  playIntent: true,
  togglePauses: true,
  buffering: false,
  position: 25000,
  duration: 180000,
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
  videoWidth: 1920,
  videoHeight: 1080,
  canWatchVideo: true,
  canListenAsAudio: true,
  restoredPlayIntent: false,
};

function mockLibraryAndArtwork() {
  jest.spyOn(artworkHook, 'useTrackArtwork').mockReturnValue({
    artwork: { uri: null, palette: null },
    loading: false,
  });
  jest.spyOn(mediaLibraryHook, 'useMediaLibrary').mockReturnValue({
    snapshot: {
      sources: [
        {
          id: 'primary',
          name: 'Internal shared storage',
          storageType: 'primary',
          strategy: 'mediaStore',
          availability: 'available',
          access: 'granted',
          readable: true,
          removable: false,
          lastScan: 1700000000,
          audioCount: 2,
          videoCount: 2,
        },
      ],
      audioPermission: 'granted',
      videoPermission: 'granted',
    },
    counts: { audio: 2, video: 2 },
    revision: 1,
    loading: false,
    busy: false,
    blocked: false,
    error: undefined,
    notice: undefined,
    progress: undefined,
    scanning: undefined,
    result: undefined,
    refreshStorage: jest.fn(),
    requestPermissions: jest.fn(),
    addFolder: jest.fn(),
    removeSource: jest.fn(),
    scanSource: jest.fn(),
    cancelScan: jest.fn(),
    openSettings: jest.fn(),
  } as unknown as ReturnType<typeof mediaLibraryHook.useMediaLibrary>);

  jest.spyOn(catalogPageHook, 'useCatalogPage').mockReturnValue({
    rows: sampleVideos.map(media => ({ type: 'media', media })),
    loading: false,
    error: undefined,
    loadMore: jest.fn(),
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockLibraryAndArtwork();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Tonsu Video formatting and preferences', () => {
  test('formats video titles and real metadata without fabricating unknown fields', () => {
    expect(videoDisplayTitle('Road_Trip_4K.mp4')).toBe('Road Trip 4K');
    expect(videoDisplayTitle(null, 'dash_clip_01.mkv')).toBe('dash clip 01');
    expect(videoDisplayTitle(null, null)).toBe('Untitled video');

    expect(videoContainerLabel('video/mp4', null)).toBe('MP4');
    expect(videoContainerLabel('video/x-matroska', null)).toBe('MKV');
    expect(videoContainerLabel(null, 'clip.webm')).toBe('WEBM');
    expect(videoContainerLabel(null, 'unknown')).toBeNull();

    expect(videoResolutionLabel(1920, 1080)).toBe('1080p');
    expect(videoResolutionLabel(1280, 720)).toBe('720p');
    expect(videoResolutionLabel(0, 0)).toBeNull();

    expect(videoSecondaryMeta(sampleVideos[0], 'Internal Storage')).toBe(
      'MP4 · Internal Storage',
    );
    expect(videoSecondaryMeta(sampleVideos[1])).toBe('MKV · Silent');
    expect(
      videoSecondaryMeta({
        ...sampleVideos[0],
        width: 1920,
        height: 1080,
      }),
    ).toBe('1080p · MP4');
  });

  test('falls back to filename for generic platform titles like YouTube while preserving legitimate titles and Unicode', () => {
    expect(videoDisplayTitle('YouTube', 'yung kai - blue.mp4')).toBe(
      'yung kai - blue',
    );
    expect(
      videoDisplayTitle('YouTube', 'SLUKU SLUKU BATHOK - NING UMI LAILA.mp4'),
    ).toBe('SLUKU SLUKU BATHOK - NING UMI LAILA');
    expect(videoDisplayTitle('YouTube', '東京ライブ_2025.mp4')).toBe(
      '東京ライブ 2025',
    );
    expect(videoDisplayTitle('YouTube Rewind 2024', 'clip01.mp4')).toBe(
      'YouTube Rewind 2024',
    );

    const formatted = formatDisplayMetadata({
      title: 'YouTube',
      artist: 'YouTube',
      filename: 'yung kai - blue.mp4',
    });
    expect(formatted.title).toBe('blue');
    expect(formatted.artist).toBe('yung kai');

    // Video metadata in Tonsu Music preserves exact resolved video title without fake artist/album
    const videoMeta = formatVideoDisplayMetadata({
      title: 'YouTube',
      artist: 'YouTube',
      filename: 'AKU DAH LUPA - ZIA & MIKKY.mp4',
    });
    expect(videoMeta.title).toBe('AKU DAH LUPA - ZIA & MIKKY');
    expect(videoMeta.artist).toBeNull();
    expect(videoMeta.album).toBeNull();
  });

  test('labels declared codecs and preserves unrecognized identifiers', () => {
    expect(videoCodecLabel('avc1.4D401F')).toBe('H.264 (AVC) · avc1.4D401F');
    expect(videoCodecLabel('mp4a.40.2')).toBe('AAC-LC · mp4a.40.2');
    expect(videoCodecLabel('audio/mp4a-latm')).toBe('AAC · audio/mp4a-latm');
    expect(videoCodecLabel('mp4a.69')).toBe('mp4a.69');
    expect(videoCodecLabel(null)).toBeUndefined();
  });

  test('persists videoViewMode preference with backward-compatible default', () => {
    expect(decodePreferences(null).videoViewMode).toBe('grid');
    const encoded = encodePreferences({
      ...defaultPreferences,
      videoViewMode: 'list',
    });
    expect(decodePreferences(encoded).videoViewMode).toBe('list');
  });

  test('persists gesture and aspect preferences and validates existing snapshots', () => {
    const older = decodePreferences(JSON.stringify({ version: 1 }));
    expect(older).toMatchObject({
      videoGestures: true,
      videoAspect: 'fit',
      videoBackgroundPlayback: true,
    });
    const saved = encodePreferences({
      ...defaultPreferences,
      videoGestures: false,
      videoAspect: 'original',
      videoBackgroundPlayback: false,
    });
    expect(decodePreferences(saved)).toMatchObject({
      videoGestures: false,
      videoAspect: 'original',
      videoBackgroundPlayback: false,
    });
    expect(
      decodePreferences(
        JSON.stringify({
          version: 1,
          videoGestures: 'false',
          videoAspect: 'stretch',
        }),
      ),
    ).toMatchObject({ videoGestures: true, videoAspect: 'fit' });
  });
});

describe('TonsuVideoScreen library, folders, and contextual actions', () => {
  test('Android Back climbs nested Video folders before closing the library', async () => {
    jest.spyOn(catalogPageHook, 'useCatalogPage').mockImplementation(query => ({
      rows:
        query.folder === ''
          ? [{ type: 'folder', folder: { id: 'one', parent: '', name: 'One' } }]
          : query.folder === 'one'
          ? [
              {
                type: 'folder',
                folder: { id: 'two', parent: 'one', name: 'Two' },
              },
            ]
          : [],
      loading: false,
      error: undefined,
      loadMore: jest.fn(),
    }));
    const onClose = jest.fn();
    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(
          <TestProviders>
            <TonsuVideoScreen
              onClose={onClose}
              onOpenMusicNowPlaying={jest.fn()}
            />
          </TestProviders>,
        );
      });
      await act(async () =>
        tree.root.findByProps({ testID: 'video-tab-folders' }).props.onPress(),
      );
      await act(async () =>
        tree.root.findByProps({ testID: 'video-folder-one' }).props.onPress(),
      );
      await act(async () =>
        tree.root.findByProps({ testID: 'video-folder-two' }).props.onPress(),
      );
      const back = () =>
        tree.root.findAllByType(Modal)[0].props.onRequestClose();
      await act(async () => back());
      expect(
        tree.root.findByProps({ testID: 'video-folder-two' }),
      ).toBeDefined();
      expect(onClose).not.toHaveBeenCalled();
      await act(async () => back());
      expect(
        tree.root.findByProps({ testID: 'video-folder-one' }),
      ).toBeDefined();
      expect(onClose).not.toHaveBeenCalled();
      await act(async () => back());
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => tree?.unmount());
    }
  });
  test('renders Videos and Folders tabs without interrupting playback, toggles Grid/List, and opens contextual actions', async () => {
    jest.spyOn(playbackHook, 'usePlaybackState').mockReturnValue({
      state: {
        ...playingVideoState,
        status: 'paused',
        playing: false,
        playIntent: false,
        togglePauses: false,
      },
      error: undefined,
    });

    const onClose = jest.fn();
    const onOpenMusicNowPlaying = jest.fn();

    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(
          <TestProviders>
            <TonsuVideoScreen
              onClose={onClose}
              onOpenMusicNowPlaying={onOpenMusicNowPlaying}
            />
          </TestProviders>,
        );
      });

      // Browsing library must not call play/pause/suspend
      expect(playback.playVideoQueue).not.toHaveBeenCalled();
      expect(playback.pause).not.toHaveBeenCalled();

      // Resume strip appears for paused video with preserved position
      expect(
        tree.root.findByProps({ testID: 'video-resume-strip' }),
      ).toBeDefined();

      // Grid view renders video items initially inside Videos tab
      const videosTab = tree.root.findByProps({
        testID: 'videos-library-screen',
      });
      expect(
        videosTab.findByProps({ testID: 'video-grid-item-v-1' }),
      ).toBeDefined();

      // Toggle Grid -> List view
      await act(async () => {
        tree.root.findByProps({ testID: 'videos-view-toggle' }).props.onPress();
      });
      expect(
        videosTab.findByProps({ testID: 'video-list-item-v-1' }),
      ).toBeDefined();

      // Switch to Folders tab cleanly
      await act(async () => {
        tree.root.findByProps({ testID: 'video-tab-folders' }).props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'video-folders-screen' }),
      ).toBeDefined();

      // Switch back to Videos and open contextual action sheet on silent video (v-2)
      await act(async () => {
        tree.root.findByProps({ testID: 'video-tab-videos' }).props.onPress();
      });
      await act(async () => {
        videosTab.findByProps({ testID: 'video-more-v-2' }).props.onPress({
          stopPropagation: jest.fn(),
        });
      });

      expect(
        tree.root.findByProps({ testID: 'video-action-sheet' }),
      ).toBeDefined();
      // Silent video disables Listen as Audio in action menu
      expect(
        tree.root.findByProps({ testID: 'video-action-listen-audio' }).props
          .disabled,
      ).toBe(true);

      // Play Next queues occurrence through shared playback controller
      await act(async () => {
        tree.root
          .findByProps({ testID: 'video-action-play-next' })
          .props.onPress();
      });
      expect(playback.insertNext).toHaveBeenCalledWith([
        { mediaId: 'v-2', sourceId: 'primary' },
      ]);
    } finally {
      await act(async () => tree.unmount());
    }
  });
});

describe('VideoPlayerView fullscreen controls, split queue, and mode switching', () => {
  test('keeps the surface mounted and controls visible while settings are open', async () => {
    jest.spyOn(playbackHook, 'usePlaybackState').mockReturnValue({
      state: {
        ...playingVideoState,
        speed: 1.25,
        videoDetails: {
          version: 3,
          audio: [{ id: '0:0', language: 'English', selected: true }],
          text: [{ id: '1:0', language: 'Indonesian', selected: false }],
        },
      },
      error: undefined,
    });
    const backAction = { current: null as (() => void) | null };
    let tree!: ReactTestRenderer;
    const click = async (
      key: 'testID' | 'accessibilityLabel',
      label: string,
    ) => {
      await act(async () => {
        const scope =
          key === 'accessibilityLabel'
            ? tree.root.findByProps({ testID: 'video-settings-popup' })
            : tree.root;
        const control = scope
          .findAllByProps({ [key]: label })
          .find(node => typeof node.props.onPress === 'function');
        expect(control).toBeDefined();
        control?.props.onPress();
      });
    };

    try {
      await act(async () => {
        tree = create(
          <TestProviders>
            <VideoProvider>
              <VideoPlayerView
                backAction={backAction}
                onExit={jest.fn()}
                onListenAsAudio={jest.fn()}
              />
            </VideoProvider>
          </TestProviders>,
        );
      });
      const surface = tree.root.findByType(VideoSurfaceView);
      await click('testID', 'video-settings');
      expect(
        tree.root.findByProps({ testID: 'video-controls-overlay' }).props
          .pointerEvents,
      ).toBe('box-none');
      expect(surface.props.interactionEnabled).toBe(false);
      await click('accessibilityLabel', 'Gesture controls');
      expect(surface.props.gesturesEnabled).toBe(false);
      await click('accessibilityLabel', 'Aspect ratio, Fit');
      await click('accessibilityLabel', 'Original');
      expect(surface.props.aspect).toBe('original');
      await click('testID', 'video-settings-back');
      await click('accessibilityLabel', 'Subtitles, Off');
      await click('accessibilityLabel', 'Indonesian');
      expect(playback.selectVideoTrack).toHaveBeenCalledWith(
        've-1',
        3,
        'text',
        '1:0',
      );
      await click('testID', 'video-settings-back');
      await click('accessibilityLabel', 'Playback speed, 1.25×');
      await click('accessibilityLabel', '1.75×');
      expect(playback.setVideoSpeed).toHaveBeenCalledWith('ve-1', 1.75);
      await click('testID', 'video-settings-close');
      expect(tree.root.findByType(VideoSurfaceView)).toBe(surface);
      expect(surface.props.interactionEnabled).toBe(true);
      await click('testID', 'video-stage-tap');
      expect(
        tree.root.findByProps({ testID: 'video-controls-overlay' }).props
          .pointerEvents,
      ).toBe('none');
      await act(async () => {
        surface.props.onVideoGesture({
          nativeEvent: {
            kind: 'seek',
            target: 3,
            targetMs: 44_000,
            deltaMs: -11_000,
            durationMs: 180_000,
          },
        });
      });
      const hud = tree.root.findByProps({ testID: 'video-gesture-hud' });
      expect(hud.findAllByProps({ children: '0:44' }).length).toBeGreaterThan(
        0,
      );
      expect(
        tree.root.findByProps({ testID: 'video-controls-overlay' }).props
          .pointerEvents,
      ).toBe('none');
    } finally {
      await act(async () => tree?.unmount());
    }
  });

  test('auto-hides controls after 4s while playing, keeps visible when paused, preserves surface across split queue open/close', async () => {
    const timeouts = jest.spyOn(globalThis, 'setTimeout');
    const stateSpy = jest
      .spyOn(playbackHook, 'usePlaybackState')
      .mockReturnValue({
        state: playingVideoState,
        error: undefined,
      });

    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(
          <TestProviders>
            <VideoProvider>
              <VideoPlayerView onExit={jest.fn()} onListenAsAudio={jest.fn()} />
            </VideoProvider>
          </TestProviders>,
        );
      });

      // Controls visible initially
      expect(
        tree.root.findByProps({ testID: 'video-controls-overlay' }).props
          .pointerEvents,
      ).toBe('box-none');

      // Capture single native VideoSurfaceView instance
      const surfaceBefore = tree.root.findByType(VideoSurfaceView);
      await act(async () => {
        tree.root
          .findByProps({ testID: 'video-bottom-overlay' })
          .props.onLayout({
            nativeEvent: { layout: { height: 118 } },
          });
      });

      // Run the scheduled overlay timer without advancing React Native's animation timers.
      const hideCall = timeouts.mock.calls.findIndex(
        ([, delay]) => delay === 4000,
      );
      expect(hideCall).toBeGreaterThanOrEqual(0);
      clearTimeout(timeouts.mock.results[hideCall].value);
      await act(async () => {
        timeouts.mock.calls[hideCall][0]();
      });
      expect(
        tree.root.findByProps({ testID: 'video-controls-overlay' }).props
          .pointerEvents,
      ).toBe('none');
      expect(surfaceBefore.props.subtitleInset).toBe(118);
      expect(tree.root.findByType(DialogSystemBars).props.mode).toBe(
        'immersive',
      );

      // Single tap toggles controls back on
      await act(async () => {
        tree.root.findByProps({ testID: 'video-stage-tap' }).props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'video-controls-overlay' }).props
          .pointerEvents,
      ).toBe('box-none');

      expect(tree.root.findByType(DialogSystemBars).props.mode).toBe('normal');

      // Settings keep the bars visible and use the existing playback surface.
      await act(async () => {
        tree.root.findByProps({ testID: 'video-settings' }).props.onPress();
      });
      expect(tree.root.findByType(DialogSystemBars).props.mode).toBe('normal');
      expect(tree.root.findByType(VideoSurfaceView)).toBe(surfaceBefore);
      await act(async () => {
        tree.root
          .findByProps({ testID: 'video-settings-close' })
          .props.onPress();
      });

      // Open Split-View Queue -> VideoSurfaceView stays mounted without recreation!
      await act(async () => {
        tree.root.findByProps({ testID: 'video-queue-toggle' }).props.onPress();
      });
      expect(
        tree.root.findByProps({ testID: 'video-split-queue-panel' }),
      ).toBeDefined();
      expect(
        tree.root.findByProps({ testID: 'video-queue-clear-upcoming' }),
      ).toBeDefined();
      expect(tree.root.findByType(VideoSurfaceView)).toBe(surfaceBefore);
      expect(playback.getQueue).toHaveBeenCalledWith(0, true);
      expect(tree.root.findByType(DialogSystemBars).props.mode).toBe('normal');

      // Close Split-View Queue -> VideoSurfaceView STILL preserved
      await act(async () => {
        tree.root.findByProps({ testID: 'video-queue-close' }).props.onPress();
      });
      expect(tree.root.findByType(VideoSurfaceView)).toBe(surfaceBefore);

      // Paused playback keeps controls visible indefinitely
      stateSpy.mockReturnValue({
        state: {
          ...playingVideoState,
          status: 'paused',
          playing: false,
          playIntent: false,
          togglePauses: false,
        },
        error: undefined,
      });
      timeouts.mockClear();
      await act(async () => {
        tree.update(
          <TestProviders>
            <VideoProvider>
              <VideoPlayerView onExit={jest.fn()} onListenAsAudio={jest.fn()} />
            </VideoProvider>
          </TestProviders>,
        );
      });
      expect(timeouts.mock.calls.some(([, delay]) => delay === 4000)).toBe(
        false,
      );
      expect(
        tree.root.findByProps({ testID: 'video-controls-overlay' }).props
          .pointerEvents,
      ).toBe('box-none');
      expect(tree.root.findByType(DialogSystemBars).props.mode).toBe('normal');
    } finally {
      await act(async () => tree.unmount());
    }
  });

  test('Listen as Audio switches to audioOnly before unmounting without suspending audio; Watch Video switches to video mode', async () => {
    const appRemove = jest.fn();
    jest
      .spyOn(AppState, 'addEventListener')
      .mockReturnValue({ remove: appRemove });

    const stateSpy = jest
      .spyOn(playbackHook, 'usePlaybackState')
      .mockReturnValue({
        state: {
          ...playingVideoState,
          mode: 'audioOnly',
          requestedMode: 'audioOnly',
          surfaceReady: false,
        },
        error: undefined,
      });

    const onListenAsAudio = jest.fn();
    let tree!: ReactTestRenderer;
    try {
      const renderPlayer = () => (
        <TestProviders>
          <VideoProvider>
            <VideoPlayerView
              autoSwitchToVideo
              onExit={jest.fn()}
              onListenAsAudio={onListenAsAudio}
            />
          </VideoProvider>
        </TestProviders>
      );
      await act(async () => {
        tree = create(renderPlayer());
      });
      expect(playback.setMode).not.toHaveBeenCalled();
      stateSpy.mockReturnValue({
        state: {
          ...playingVideoState,
          mode: 'audioOnly',
          requestedMode: 'audioOnly',
          surfaceReady: true,
        },
        error: undefined,
      });
      await act(async () => tree.update(renderPlayer()));
      expect(playback.setMode).toHaveBeenCalledTimes(1);
      expect(playback.setMode).toHaveBeenCalledWith('video');

      // Update to active video mode, then press Listen as Audio
      stateSpy.mockReturnValue({ state: playingVideoState, error: undefined });
      await act(async () => {
        tree.update(
          <TestProviders>
            <VideoProvider>
              <VideoPlayerView
                autoSwitchToVideo
                onExit={jest.fn()}
                onListenAsAudio={onListenAsAudio}
              />
            </VideoProvider>
          </TestProviders>,
        );
      });

      await act(async () => {
        await tree.root
          .findByProps({ testID: 'video-listen-as-audio' })
          .props.onPress();
      });
      expect(playback.setMode).toHaveBeenCalledWith('audioOnly');
      expect(onListenAsAudio).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => tree.unmount());
    }
    // The production player leaves suspension to the native surface lifecycle.
    expect(playback.suspendVideo).not.toHaveBeenCalled();
  });

  test('shows one terminal placeholder in either layout and preserves the surface for explicit retry', async () => {
    const previousDimensions = {
      window: Dimensions.get('window'),
      screen: Dimensions.get('screen'),
    };
    const landscape = { width: 1280, height: 720, scale: 1, fontScale: 1 };
    Dimensions.set({ window: landscape, screen: landscape });
    const failed: PlaybackState = {
      ...playingVideoState,
      status: 'error',
      playing: false,
      playIntent: false,
      togglePauses: false,
      buffering: false,
      hasNext: false,
      error: { code: 'unsupportedMedia', message: 'raw exception' },
    };
    const stateSpy = jest
      .spyOn(playbackHook, 'usePlaybackState')
      .mockReturnValue({
        state: failed,
        error: undefined,
      });
    function player() {
      return (
        <TestProviders>
          <VideoProvider>
            <VideoPlayerView onExit={jest.fn()} onListenAsAudio={jest.fn()} />
          </VideoProvider>
        </TestProviders>
      );
    }

    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(player());
      });
      const surface = tree.root.findByType(VideoSurfaceView);
      const placeholder = () =>
        tree.root.findByProps({ testID: 'video-error-placeholder' });
      expect(
        placeholder().findAllByProps({ children: 'Unsupported media format.' })
          .length,
      ).toBeGreaterThan(0);
      expect(
        placeholder().findAllByProps({ children: 'Next video' }),
      ).toHaveLength(0);
      const retry = placeholder()
        .findAllByProps({ accessibilityRole: 'button' })
        .find(button => typeof button.props.onPress === 'function');
      expect(retry).toBeDefined();
      await act(async () => retry?.props.onPress());
      expect(playback.play).toHaveBeenCalled();

      await act(async () =>
        tree.root.findByProps({ testID: 'video-queue-toggle' }).props.onPress(),
      );
      expect(
        tree.root.findByProps({ testID: 'video-split-controls' }),
      ).toBeDefined();
      expect(placeholder()).toBeDefined();
      expect(tree.root.findByType(VideoSurfaceView)).toBe(surface);

      stateSpy.mockReturnValue({
        state: {
          ...failed,
          error: undefined,
          status: 'buffering',
          buffering: true,
        },
        error: undefined,
      });
      await act(async () => tree.update(player()));
      expect(
        tree.root.findAllByProps({ testID: 'video-error-placeholder' }),
      ).toHaveLength(0);
      expect(tree.root.findByType(VideoSurfaceView)).toBe(surface);
    } finally {
      await act(async () => tree?.unmount());
      Dimensions.set(previousDimensions);
    }
  });

  test('displays elapsed position even when duration is unknown and disables seeking cleanly', async () => {
    jest.spyOn(playbackHook, 'usePlaybackState').mockReturnValue({
      state: {
        ...playingVideoState,
        duration: undefined,
        position: 14_000,
        canSeek: false,
      },
      error: undefined,
    });

    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(
          <TestProviders>
            <VideoProvider>
              <VideoPlayerView onExit={jest.fn()} onListenAsAudio={jest.fn()} />
            </VideoProvider>
          </TestProviders>,
        );
      });

      const seekBar = tree.root.findByProps({ testID: 'video-seek-bar' });
      expect(seekBar.props.accessibilityState).toEqual({ disabled: true });
      const texts = tree.root
        .findAllByType('Text' as never)
        .map(node => node.props.children)
        .filter(Boolean);
      expect(texts).toContain('0:14');
      expect(texts).toContain('—:—');
    } finally {
      await act(async () => tree.unmount());
    }
  });

  test('renders 16:9 landscape artwork container and placeholder for audio-from-video in Tonsu Music', async () => {
    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(
          <TestProviders>
            <TrackArtwork
              mediaId="v-1"
              sourceId="primary"
              kind="video"
              artworkUri="file:///cache/thumb.jpg"
              size={380}
              width={448}
              height={252}
              borderRadius={16}
              hero
            />
          </TestProviders>,
        );
      });
      const frame = tree.root.findByProps({
        testID: 'hero-video-artwork-frame',
      });
      expect(frame).toBeDefined();

      // Missing thumbnail renders landscape video placeholder (not spinning vinyl)
      await act(async () => {
        tree.update(
          <TestProviders>
            <TrackArtwork
              mediaId="v-1"
              sourceId="primary"
              kind="video"
              artworkUri={null}
              size={380}
              width={448}
              height={252}
              borderRadius={16}
              hero
            />
          </TestProviders>,
        );
      });
      expect(
        tree.root.findByProps({ testID: 'hero-video-artwork-placeholder' }),
      ).toBeDefined();
    } finally {
      await act(async () => tree.unmount());
    }
  });
});

test('reopens dashboard video without a stale decoder error and only starts on explicit Play', async () => {
  const state = {
    ...playingVideoState,
    status: 'paused' as const,
    playIntent: false,
    togglePauses: false,
    playing: false,
    surfaceReady: false,
  };
  const staleError = {
    code: 'videoDecoderError' as const,
    message: 'Decoder failed on the old surface.',
  };
  const snapshot = jest
    .spyOn(playbackHook, 'usePlaybackState')
    .mockReturnValue({
      state: { ...state, error: staleError },
      error: undefined,
    });
  const playbackRequest = { currentEntryId: 've-1' };
  const render = (request?: typeof playbackRequest) => (
    <TestProviders>
      <TonsuVideoScreen
        initialPlayerOpen
        playbackRequest={request}
        onClose={jest.fn()}
        onOpenMusicNowPlaying={jest.fn()}
      />
    </TestProviders>
  );
  let tree!: ReactTestRenderer;
  try {
    await act(async () => {
      tree = create(render(playbackRequest));
    });
    expect(playback.playVisibleVideo).not.toHaveBeenCalled();
    expect(
      tree.root.findAllByProps({ testID: 'video-error-placeholder' }),
    ).toHaveLength(0);
    snapshot.mockReturnValue({
      state: { ...state, surfaceReady: true, status: 'loading' },
      error: undefined,
    });
    await act(async () => tree.update(render(playbackRequest)));
    expect(playback.playVisibleVideo).not.toHaveBeenCalled();

    snapshot.mockReturnValue({
      state: { ...state, surfaceReady: true },
      error: undefined,
    });
    await act(async () => tree.update(render(playbackRequest)));
    expect(playback.playVisibleVideo).toHaveBeenCalledWith(playbackRequest);
    snapshot.mockReturnValue({
      state: { ...state, surfaceReady: true, position: 26000 },
      error: undefined,
    });
    await act(async () => tree.update(render(playbackRequest)));
    expect(playback.playVisibleVideo).toHaveBeenCalledTimes(1);
    expect(playback.setMode).not.toHaveBeenCalled();
    expect(playback.playVideoQueue).not.toHaveBeenCalled();

    await act(async () => tree.unmount());
    snapshot.mockReturnValue({
      state: { ...state, error: staleError },
      error: undefined,
    });
    await act(async () => {
      tree = create(render());
    });
    expect(
      tree.root.findAllByProps({ testID: 'video-error-placeholder' }),
    ).toHaveLength(0);
    snapshot.mockReturnValue({
      state: { ...state, surfaceReady: true },
      error: undefined,
    });
    await act(async () => tree.update(render()));
    expect(
      tree.root.findByProps({ testID: 'video-toggle' }).props
        .accessibilityLabel,
    ).toBe('Play');
    expect(playback.playVisibleVideo).toHaveBeenCalledTimes(1);
    expect(playback.play).not.toHaveBeenCalled();

    snapshot.mockReturnValue({
      state: {
        ...state,
        status: 'error',
        surfaceReady: true,
        error: staleError,
      },
      error: undefined,
    });
    await act(async () => tree.update(render()));
    expect(
      tree.root.findByProps({ testID: 'video-error-placeholder' }),
    ).toBeDefined();
  } finally {
    await act(async () => tree.unmount());
  }
});
