import {
  ActivityIndicator,
  DeviceEventEmitter,
  Animated,
  FlatList,
  Image,
  Modal,
  PanResponder,
  Pressable,
  UIManager,
  useWindowDimensions,
} from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import { ConnectedMediaPanel } from '../src/features/media/ConnectedMediaPanel';
import { MediaPanel } from '../src/features/dashboard/components/MediaPanel';
import {
  activeMedia,
  type NativeMediaSession,
} from '../src/features/media/activeMedia';
import * as externalHook from '../src/features/media/useActiveMediaSession';
import {
  arbitrateActiveMedia,
  buildExternalUnifiedSession,
  buildInternalUnifiedSession,
  type ArbitrationCandidate,
} from '../src/features/media/unifiedMedia';
import {
  playback,
  type PlaybackState,
} from '../src/features/playback/playback';
import * as playbackHook from '../src/features/playback/usePlaybackState';
import { VideoThumbnail } from '../src/features/video/components/VideoThumbnail';
import {
  ActivityWindowContext,
  useVisualVisibility,
} from '../src/features/dashboard/hooks/useVisualVisibility';
import * as artworkHook from '../src/features/music/useTrackArtwork';

jest.mock('../src/features/media/activeMedia', () => ({
  ...jest.requireActual('../src/features/media/activeMedia'),
  activeMedia: {
    transport: jest.fn().mockResolvedValue(true),
    seekTo: jest.fn().mockResolvedValue(true),
    openSession: jest.fn().mockResolvedValue(true),
    openAccessSettings: jest.fn().mockResolvedValue(true),
    refreshSessions: jest.fn(),
    start: jest.fn(),
    stop: jest.fn(),
    addListener: jest.fn(),
    removeListeners: jest.fn(),
  },
}));

jest.mock('../src/features/playback/playback', () => ({
  ...jest.requireActual('../src/features/playback/playback'),
  playback: {
    getState: jest.fn(),
    getQueue: jest.fn().mockResolvedValue({
      revision: 1,
      total: 2,
      entries: [
        {
          entryId: 'e-1',
          mediaId: 'm-1',
          sourceId: 'usb-1',
          title: 'SANES (Live)',
          artist: 'DENNY CAKNAN',
          album: null,
          kind: 'audio',
        },
        {
          entryId: 'e-2',
          mediaId: 'm-2',
          sourceId: 'usb-1',
          title: 'WAHDANA (Cover)',
          artist: 'ALFINA NINDIYYANI',
          album: null,
          kind: 'audio',
        },
      ],
    }),
    play: jest.fn().mockResolvedValue(true),
    toggle: jest.fn().mockResolvedValue(true),
    previous: jest.fn().mockResolvedValue(true),
    next: jest.fn().mockResolvedValue(true),
    seek: jest.fn().mockResolvedValue(true),
    setShuffle: jest.fn().mockResolvedValue(true),
    selectFromDashboard: jest.fn().mockResolvedValue(true),
    subscribe: jest.fn(() => ({ remove: jest.fn() })),
  },
}));

jest.mock('../src/features/dashboard/native/dashboardDevice', () => ({
  dashboardDevice: { getVisualVisibility: jest.fn().mockResolvedValue(true) },
}));

const internalPlayingState: PlaybackState = {
  status: 'playing',
  mode: 'audioOnly',
  current: {
    entryId: 'e-1',
    mediaId: 'm-1',
    sourceId: 'usb-1',
    title: 'DENNY CAKNAN - SANES (OFFICIAL LIVE MUSIC).mp3',
    artist: null,
    album: null,
    kind: 'audio',
  },
  playing: true,
  playIntent: true,
  togglePauses: true,
  buffering: false,
  position: 45000,
  duration: 240000,
  index: 0,
  effectiveIndex: 0,
  queueSize: 3,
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
  lastActivityElapsedMs: 24_376_458,
};

const pausedVideoState: PlaybackState = {
  ...internalPlayingState,
  status: 'paused',
  mode: 'video',
  requestedMode: 'video',
  surfaceReady: false,
  playing: false,
  playIntent: false,
  togglePauses: false,
  videoDisabled: true,
  current: {
    ...internalPlayingState.current!,
    title: 'Road_Trip.mp4',
    filename: 'Road_Trip.mp4',
    kind: 'video',
    mime: 'video/mp4',
  },
};

const externalPlayingSession: NativeMediaSession = {
  id: 'ext-1',
  packageName: 'com.google.android.apps.youtube.music',
  sourceLabel: 'YouTube Music',
  title: 'Night Drive - Live Session',
  artist: 'Synthwave Collective',
  playback: 'playing',
  position: 30000,
  duration: 200000,
  speed: 1,
  updatedAt: 1000,
  lastActivityElapsedMs: 25_308_217,
  hasObservedPlayback: true,
  actions: ['pause', 'next', 'seek'],
};

const youtubeStoppedSession: NativeMediaSession = {
  id: 'yt-1',
  packageName: 'com.google.android.youtube',
  sourceLabel: 'YouTube',
  title: 'Indonesia Road Trip 4K',
  artist: 'Drive Channel',
  playback: 'stopped',
  position: 55_759,
  duration: 600_000,
  speed: 1,
  updatedAt: 2000,
  lastActivityElapsedMs: 25_355_604,
  hasObservedPlayback: true,
  actions: ['play', 'next', 'previous'],
};

// Eagerly resolve React Native's lazy component getters before per-test timeouts begin
// so cold-cache CI runs do not charge module transformation time to the first render test.
beforeAll(() => {
  expect([
    ActivityIndicator,
    Animated,
    FlatList,
    Image,
    Modal,
    PanResponder,
    Pressable,
    UIManager,
    useWindowDimensions,
  ]).toHaveLength(9);
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(artworkHook, 'useTrackArtwork').mockReturnValue({
    artwork: { uri: null, palette: null },
    loading: false,
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('arbitrateActiveMedia deterministic policy', () => {
  const empty: ArbitrationCandidate = {
    valid: false,
    phase: 'stopped',
    lastActivityElapsedMs: 0,
  };

  test('1 & 2: selects PLAYING source over PAUSED source regardless of origin', () => {
    // 1. Internal PLAYING vs external PAUSED -> internal
    expect(
      arbitrateActiveMedia({
        internal: {
          valid: true,
          phase: 'playing',
          lastActivityElapsedMs: 100,
        },
        external: {
          valid: true,
          phase: 'paused',
          lastActivityElapsedMs: 500,
        },
        currentOrigin: 'external',
        explicitAction: null,
      }),
    ).toBe('internal');

    // 2. Internal PAUSED vs external PLAYING -> external
    expect(
      arbitrateActiveMedia({
        internal: {
          valid: true,
          phase: 'paused',
          lastActivityElapsedMs: 500,
        },
        external: {
          valid: true,
          phase: 'playing',
          lastActivityElapsedMs: 100,
        },
        currentOrigin: 'internal',
        explicitAction: null,
      }),
    ).toBe('external');
  });

  test('retains selected paused media until another source plays', () => {
    expect(
      arbitrateActiveMedia({
        internal: {
          valid: true,
          phase: 'paused',
          lastActivityElapsedMs: 24_376_458,
        },
        external: {
          valid: true,
          phase: 'stopped',
          lastActivityElapsedMs: 25_355_604,
        },
        currentOrigin: 'internal',
        explicitAction: null,
      }),
    ).toBe('internal');
  });

  test('4: older external STOPPED vs explicitly started internal PLAYING selects internal', () => {
    expect(
      arbitrateActiveMedia({
        internal: {
          valid: true,
          phase: 'playing',
          lastActivityElapsedMs: 26_000_000,
        },
        external: {
          valid: true,
          phase: 'stopped',
          lastActivityElapsedMs: 25_355_604,
        },
        currentOrigin: 'external',
        explicitAction: null,
      }),
    ).toBe('internal');
  });

  test('7: selected session stays stable through PLAYING -> BUFFERING -> PLAYING', () => {
    // Selected external transitions to buffering while older internal is paused
    expect(
      arbitrateActiveMedia({
        internal: {
          valid: true,
          phase: 'paused',
          lastActivityElapsedMs: 24_376_458,
        },
        external: {
          valid: true,
          phase: 'buffering',
          lastActivityElapsedMs: 25_308_217,
        },
        currentOrigin: 'external',
        explicitAction: null,
      }),
    ).toBe('external');

    // Unrelated background buffering does NOT override genuinely PLAYING session
    expect(
      arbitrateActiveMedia({
        internal: {
          valid: true,
          phase: 'playing',
          lastActivityElapsedMs: 24_376_458,
        },
        external: {
          valid: true,
          phase: 'buffering',
          lastActivityElapsedMs: 25_500_000,
        },
        currentOrigin: 'internal',
        explicitAction: null,
      }),
    ).toBe('internal');

    // Unrelated background buffering without newer activity does NOT override paused current session
    expect(
      arbitrateActiveMedia({
        internal: {
          valid: true,
          phase: 'paused',
          lastActivityElapsedMs: 24_376_458,
        },
        external: {
          valid: true,
          phase: 'buffering',
          lastActivityElapsedMs: 0,
        },
        currentOrigin: 'internal',
        explicitAction: null,
      }),
    ).toBe('internal');
  });

  test('8: destroyed external session falls back to remaining valid internal session', () => {
    expect(
      arbitrateActiveMedia({
        internal: {
          valid: true,
          phase: 'paused',
          lastActivityElapsedMs: 100,
        },
        external: empty,
        currentOrigin: 'external',
        explicitAction: null,
      }),
    ).toBe('internal');
  });

  test('11: opening an idle external app without playing does not steal focus', () => {
    expect(
      arbitrateActiveMedia({
        internal: {
          valid: true,
          phase: 'paused',
          lastActivityElapsedMs: 200,
        },
        external: {
          valid: true,
          phase: 'paused',
          lastActivityElapsedMs: 0,
        },
        currentOrigin: 'internal',
        explicitAction: null,
      }),
    ).toBe('internal');
  });

  test('10: stale paused callback with older timestamp does not override newer session', () => {
    expect(
      arbitrateActiveMedia({
        internal: {
          valid: true,
          phase: 'paused',
          lastActivityElapsedMs: 24_376_458,
        },
        external: {
          valid: true,
          phase: 'stopped',
          lastActivityElapsedMs: 25_355_604,
        },
        currentOrigin: 'external',
        explicitAction: null,
      }),
    ).toBe('external');
  });

  test('breaks simultaneous active playback ties by most recent monotonic activity then explicit action', () => {
    expect(
      arbitrateActiveMedia({
        internal: {
          valid: true,
          phase: 'playing',
          lastActivityElapsedMs: 100,
        },
        external: {
          valid: true,
          phase: 'playing',
          lastActivityElapsedMs: 250,
        },
        currentOrigin: 'internal',
        explicitAction: null,
      }),
    ).toBe('external');

    expect(
      arbitrateActiveMedia({
        internal: {
          valid: true,
          phase: 'playing',
          lastActivityElapsedMs: 250,
        },
        external: {
          valid: true,
          phase: 'playing',
          lastActivityElapsedMs: 250,
        },
        currentOrigin: 'external',
        explicitAction: { origin: 'internal', seq: 1 },
      }),
    ).toBe('internal');
  });

  test('15: returns null when neither source has an eligible session', () => {
    expect(
      arbitrateActiveMedia({
        internal: empty,
        external: empty,
        currentOrigin: 'internal',
        explicitAction: null,
      }),
    ).toBeNull();
  });
});

describe('unified presentation builders', () => {
  test('maps the same video entry to Music or Video using effective mode', () => {
    const video = buildInternalUnifiedSession(pausedVideoState);
    const audio = buildInternalUnifiedSession({
      ...pausedVideoState,
      requestedMode: 'audioOnly',
      mode: 'audioOnly',
    });
    expect(video).toMatchObject({
      builtInAppId: 'tonsu-video',
      sourceName: 'Tonsu Video',
      title: 'Road Trip',
      artist: 'MP4',
      status: 'paused',
      playing: false,
    });
    expect(audio).toMatchObject({
      builtInAppId: 'tonsu-music',
      sourceName: 'Tonsu Music',
      title: 'Road Trip',
      artist: 'Audio from video',
      id: video!.id,
      currentEntryId: video!.currentEntryId,
      positionMs: video!.positionMs,
      durationMs: video!.durationMs,
      queueRevision: video!.queueRevision,
    });
  });

  test('formats internal metadata cleanly and marks unavailable storage without faking playback', () => {
    const playing = buildInternalUnifiedSession(internalPlayingState);
    expect(playing?.sourceName).toBe('Tonsu Music');
    expect(playing?.title).toBe('SANES (Live)');
    expect(playing?.artist).toBe('DENNY CAKNAN');
    expect(playing?.canSeek).toBe(true);

    const offline = buildInternalUnifiedSession({
      ...internalPlayingState,
      status: 'sourceUnavailable',
      playing: false,
      error: { code: 'sourceUnavailable', message: 'unmounted' },
    });
    expect(offline?.status).toBe('unavailable');
    expect(offline?.playing).toBe(false);
    expect(offline?.canSeek).toBe(false);
    expect(offline?.canPlayPause).toBe(false);
    expect(offline?.statusMessage).toContain('Media source unavailable');
  });

  test('shows queue exhaustion as non-playing with the failed occurrence and a safe message', () => {
    const exhausted = buildInternalUnifiedSession({
      ...pausedVideoState,
      status: 'error',
      playing: false,
      playIntent: false,
      buffering: false,
      canSeek: false,
      error: {
        code: 'malformedMedia',
        message: 'ParserException: /storage/private',
        exhausted: true,
      },
    });
    expect(exhausted).toMatchObject({
      status: 'paused',
      playing: false,
      buffering: false,
      canSeek: false,
      canPlayPause: true,
      builtInAppId: 'tonsu-video',
      currentEntryId: pausedVideoState.current?.entryId,
      statusMessage: 'No playable media remaining.',
    });
    expect(
      buildInternalUnifiedSession({
        ...internalPlayingState,
        skipNotice: {
          id: 'recovery-1',
          title: 'Failed item',
          code: 'malformedMedia',
          count: 2,
        },
      }),
    ).toMatchObject({
      status: 'playing',
      skipNotice: {
        id: 'recovery-1',
        title: 'Failed item',
        code: 'malformedMedia',
        count: 2,
      },
    });
  });

  test('preserves external metadata verbatim and represents STOPPED YouTube accurately without fake progress', () => {
    const stoppedYt = buildExternalUnifiedSession(youtubeStoppedSession, 5000);
    expect(stoppedYt.status).toBe('stopped');
    expect(stoppedYt.playing).toBe(false);
    expect(stoppedYt.buffering).toBe(false);
    // Position remains frozen when stopped (does not add elapsedMs)
    expect(stoppedYt.positionMs).toBe(55_759);
    expect(stoppedYt.canShuffle).toBe(false);
    expect(stoppedYt.canViewQueue).toBe(false);
    expect(stoppedYt.canOpenApp).toBe(true);
    expect(stoppedYt.canPlayPause).toBe(true);

    const limitedExt = buildExternalUnifiedSession(
      {
        ...externalPlayingSession,
        title: 'Band - Song Name (Official Video)',
        artist: undefined,
        duration: 0,
        position: undefined,
        actions: ['pause'],
      },
      2000,
    );
    expect(limitedExt.title).toBe('Band - Song Name (Official Video)');
    expect(limitedExt.artist).toBeUndefined();
    expect(limitedExt.sourceName).toBe('YouTube Music');
    expect(limitedExt.durationMs).toBeUndefined();
    expect(limitedExt.positionMs).toBeUndefined();
    expect(limitedExt.canSeek).toBe(false);
    expect(limitedExt.canPrevious).toBe(false);
    expect(limitedExt.canNext).toBe(false);
    expect(limitedExt.canPlayPause).toBe(true);
  });
});

describe('ConnectedMediaPanel unified routing and lifecycle', () => {
  test('Home hydrates playing media and ignores a late stop from the outgoing task', async () => {
    const listeners = new Set<Parameters<typeof playback.subscribe>[0]>();
    jest.mocked(playback.subscribe).mockImplementation(listener => {
      listeners.add(listener);
      return {
        remove: () => {
          listeners.delete(listener);
        },
      };
    });
    jest.mocked(playback.getState).mockResolvedValue(internalPlayingState);

    function Dashboard() {
      return (
        <ConnectedMediaPanel enabled={useVisualVisibility()} compact={false} />
      );
    }
    function Music() {
      playbackHook.usePlaybackState();
      return null;
    }
    const dashboardVisibility = (visible: boolean) =>
      DeviceEventEmitter.emit('TonsuVisualVisibility', {
        windowId: 1,
        visible,
      });
    const emit = (state: PlaybackState) =>
      listeners.forEach(listener => listener(state));
    let dashboard!: ReactTestRenderer;
    let music: ReactTestRenderer | undefined;
    try {
      await act(async () => {
        dashboard = create(
          <ThemeProvider>
            <ActivityWindowContext.Provider value={1}>
              <Dashboard />
            </ActivityWindowContext.Provider>
          </ThemeProvider>,
        );
        music = create(
          <ActivityWindowContext.Provider value={2}>
            <Music />
          </ActivityWindowContext.Provider>,
        );
      });
      expect(listeners.size).toBe(2);
      await act(async () => dashboardVisibility(false));
      expect(listeners.size).toBe(1);
      jest
        .mocked(playback.getState)
        .mockResolvedValue({ ...internalPlayingState, position: 51000 });
      await act(async () => {
        dashboardVisibility(true);
        DeviceEventEmitter.emit('TonsuVisualVisibility', {
          windowId: 2,
          visible: false,
        });
      });
      const session = () => dashboard.root.findByType(MediaPanel).props.session;
      expect(session()).toMatchObject({
        builtInAppId: 'tonsu-music',
        playing: true,
        positionMs: 51000,
      });

      await act(async () => music?.unmount());
      music = undefined;
      expect(listeners.size).toBe(1);

      await act(async () =>
        DeviceEventEmitter.emit('ActiveMediaChanged', { status: 'empty' }),
      );
      expect(session().playing).toBe(true);
      await act(async () =>
        DeviceEventEmitter.emit('ActiveMediaChanged', {
          status: 'ready',
          session: externalPlayingSession,
        }),
      );
      expect(session().origin).toBe('external');
      await act(async () => {
        emit(pausedVideoState);
        DeviceEventEmitter.emit('ActiveMediaChanged', { status: 'empty' });
      });
      expect(session()).toMatchObject({
        builtInAppId: 'tonsu-video',
        playing: false,
      });
      await act(async () => emit({ ...pausedVideoState, status: 'idle' }));
      expect(session()).toBeUndefined();
      expect(playback.play).not.toHaveBeenCalled();
      expect(playback.toggle).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        dashboard?.unmount();
        music?.unmount();
      });
      expect(listeners.size).toBe(0);
      jest
        .mocked(playback.subscribe)
        .mockImplementation(() => ({ remove: jest.fn() }));
    }
  });

  test('opens Video paused, routes explicit Play, and rejects stale callbacks across mode and provider changes', async () => {
    const internal = jest
      .spyOn(playbackHook, 'usePlaybackState')
      .mockReturnValue({
        state: pausedVideoState,
        error: undefined,
      });
    const external = jest
      .spyOn(externalHook, 'useActiveMediaSession')
      .mockReturnValue({
        snapshot: { status: 'empty' },
        elapsedMs: 0,
      });
    const openVideo = jest.fn();
    const openMusic = jest.fn();
    const render = () => (
      <ThemeProvider>
        <ConnectedMediaPanel
          enabled
          compact={false}
          onOpenMusicNowPlaying={openMusic}
          onOpenVideo={openVideo}
        />
      </ThemeProvider>
    );
    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(render());
      });
      const video = tree.root.findByType(MediaPanel).props.session!;
      expect(video.builtInAppId).toBe('tonsu-video');
      expect(tree.root.findByType(VideoThumbnail.type).props.showDuration).toBe(
        false,
      );
      await act(async () => {
        video.openApp!();
        video.togglePlayback!();
      });
      expect(openVideo.mock.calls).toEqual([[], [{ currentEntryId: 'e-1' }]]);
      expect(playback.toggle).not.toHaveBeenCalled();
      expect(playback.play).not.toHaveBeenCalled();

      internal.mockReturnValue({
        state: { ...pausedVideoState, canPlayVideoInBackground: true },
        error: undefined,
      });
      await act(async () => tree.update(render()));
      const background = tree.root.findByType(MediaPanel).props.session!;
      expect(background.builtInAppId).toBe('tonsu-video');
      await act(async () => background.togglePlayback!());
      expect(playback.toggle).toHaveBeenCalledTimes(1);
      expect(openVideo).toHaveBeenCalledTimes(2);

      internal.mockReturnValue({
        state: {
          ...pausedVideoState,
          mode: 'audioOnly',
          requestedMode: 'audioOnly',
        },
        error: undefined,
      });
      await act(async () => tree.update(render()));
      await act(async () => {
        video.togglePlayback!();
        video.openApp!();
        tree.root.findByType(MediaPanel).props.session!.openApp!();
      });
      expect(openVideo).toHaveBeenCalledTimes(2);
      expect(openMusic).toHaveBeenCalledTimes(1);

      internal.mockReturnValue({ state: pausedVideoState, error: undefined });
      external.mockReturnValue({
        snapshot: { status: 'ready', session: externalPlayingSession },
        elapsedMs: 0,
      });
      await act(async () => tree.update(render()));
      const active = tree.root.findByType(MediaPanel).props.session!;
      expect(active.sourceName).toBe('YouTube Music');
      expect(active.openQueue).toBeUndefined();
      await act(async () => {
        video.togglePlayback!();
        active.togglePlayback!();
      });
      expect(openVideo).toHaveBeenCalledTimes(2);
      expect(activeMedia!.transport).toHaveBeenCalledWith('ext-1', 'pause');
    } finally {
      await act(async () => tree.unmount());
    }
  });

  test('shows cached video thumbnails and effective mixed queue order, then selects video without opening the player', async () => {
    const current = pausedVideoState.current!;
    const video = {
      ...current,
      entryId: 'e-v',
      mediaId: 'm-v',
      title: 'Wide_Shot.mp4',
      duration: 90000,
    };
    const audio = { ...internalPlayingState.current!, entryId: 'e-a' };
    jest.mocked(playback.getQueue).mockResolvedValueOnce({
      revision: 1,
      total: 3,
      entries: [current, video, audio],
    });
    const internal = jest
      .spyOn(playbackHook, 'usePlaybackState')
      .mockReturnValue({
        state: { ...pausedVideoState, shuffle: true },
        error: undefined,
      });
    jest.spyOn(externalHook, 'useActiveMediaSession').mockReturnValue({
      snapshot: { status: 'empty' },
      elapsedMs: 0,
    });
    const openVideo = jest.fn();
    const render = () => (
      <ThemeProvider>
        <ConnectedMediaPanel enabled compact={false} onOpenVideo={openVideo} />
      </ThemeProvider>
    );
    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(render());
      });
      const panel = () => tree.root.findByType(MediaPanel).props.session!;
      await act(async () => panel().openQueue!());
      expect(playback.getQueue).toHaveBeenCalledWith(0, true);
      expect(
        tree.root
          .findByType(FlatList)
          .props.data.map(
            (row: { entry: { entryId: string } }) => row.entry.entryId,
          ),
      ).toEqual(['e-v', 'e-a']);
      expect(
        tree.root
          .findAllByType(VideoThumbnail.type)
          .map(thumb => thumb.props.mediaId),
      ).toEqual(['m-1', 'm-1', 'm-v']);
      const queue = tree.root.findByProps({ testID: 'dashboard-queue-popup' });
      expect(queue.findAllByProps({ children: '1:30' }).length).toBeGreaterThan(
        0,
      );
      expect(
        queue.findAllByProps({ children: 'Paused' }).length,
      ).toBeGreaterThan(0);
      expect(
        queue.findAllByProps({
          children: '2 upcoming items · Shuffled order',
        }).length,
      ).toBeGreaterThan(0);
      expect(playback.selectFromDashboard).not.toHaveBeenCalled();
      expect(playback.play).not.toHaveBeenCalled();
      await act(async () => {
        queue
          .findByProps({ testID: 'dashboard-queue-item-e-v' })
          .props.onPress();
      });
      expect(openVideo).not.toHaveBeenCalled();
      expect(playback.selectFromDashboard).toHaveBeenCalledWith('e-v', 'video');
      expect(
        tree.root.findAllByProps({ testID: 'dashboard-queue-popup' }),
      ).toHaveLength(0);

      jest
        .mocked(playback.getQueue)
        .mockResolvedValueOnce({ revision: 2, total: 1, entries: [current] });
      internal.mockReturnValue({
        state: {
          ...pausedVideoState,
          queueSize: 1,
          queueRevision: 2,
          shuffle: true,
        },
        error: undefined,
      });
      await act(async () => tree.update(render()));
      await act(async () => panel().openQueue!());
      expect(
        tree.root.findByProps({ testID: 'dashboard-queue-empty' }),
      ).toBeDefined();
      expect(
        tree.root.findAllByProps({ children: 'No upcoming items' }),
      ).not.toHaveLength(0);
    } finally {
      await act(async () => tree.unmount());
    }
  });

  test('9: returning to foreground with older PAUSED Tonsu Music and newer STOPPED YouTube displays YouTube without autoplaying internal', async () => {
    jest.spyOn(playbackHook, 'usePlaybackState').mockReturnValue({
      state: {
        ...internalPlayingState,
        status: 'paused',
        playing: false,
        playIntent: false,
        position: 2106,
        lastActivityElapsedMs: 24_376_458,
      },
      error: undefined,
    });
    jest.spyOn(externalHook, 'useActiveMediaSession').mockReturnValue({
      snapshot: { status: 'ready', session: youtubeStoppedSession },
      elapsedMs: 3000,
    });

    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(
          <ThemeProvider>
            <ConnectedMediaPanel
              enabled
              compact={false}
              onOpenMusic={jest.fn()}
            />
          </ThemeProvider>,
        );
      });

      const panelProps = tree.root.findByType(MediaPanel).props;
      expect(panelProps.session?.origin).toBe('external');
      expect(panelProps.session?.sourceName).toBe('YouTube');
      expect(panelProps.session?.title).toBe('Indonesia Road Trip 4K');
      expect(panelProps.session?.playing).toBe(false);
      expect(panelProps.session?.positionMs).toBe(55_759);
      expect(
        tree.root.findAllByProps({ testID: 'media-panel-shuffle' }),
      ).toHaveLength(0);
      expect(
        tree.root.findAllByProps({ testID: 'media-panel-queue' }),
      ).toHaveLength(0);

      // Tapping header opens YouTube; tapping play targets YouTube, NEVER resumes Tonsu Music
      await act(async () => {
        panelProps.session.openApp();
        await panelProps.session.togglePlayback();
      });
      expect(activeMedia!.openSession).toHaveBeenCalledWith('yt-1');
      expect(activeMedia!.transport).toHaveBeenCalledWith('yt-1', 'play');
      expect(playback.toggle).not.toHaveBeenCalled();
      expect(playback.play).not.toHaveBeenCalled();
    } finally {
      await act(async () => tree.unmount());
    }
  });

  test('selects a session observed playing while Home was covered and reports an unfulfilled Play', async () => {
    jest.useFakeTimers();
    const internalSpy = jest
      .spyOn(playbackHook, 'usePlaybackState')
      .mockReturnValue({
        state: pausedVideoState,
        error: undefined,
      });
    const externalSpy = jest
      .spyOn(externalHook, 'useActiveMediaSession')
      .mockReturnValue({
        snapshot: { status: 'empty' },
        elapsedMs: 0,
      });
    const renderPanel = (enabled: boolean) => (
      <ThemeProvider>
        <ConnectedMediaPanel enabled={enabled} compact={false} />
      </ThemeProvider>
    );
    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(renderPanel(true));
      });
      const panel = () => tree.root.findByType(MediaPanel).props;
      expect(panel().session.sourceName).toBe('Tonsu Video');
      await act(async () => tree.update(renderPanel(false)));

      // The external app stopped when Home was pressed. Native already observed its Play.
      externalSpy.mockReturnValue({
        snapshot: {
          status: 'ready',
          session: {
            ...youtubeStoppedSession,
            lastPlayStartedElapsedMs: 25_308_217,
          },
        },
        elapsedMs: 0,
      });
      await act(async () => tree.update(renderPanel(true)));
      expect(panel().session.sourceName).toBe('YouTube');
      expect(panel().session.playing).toBe(false);
      expect(activeMedia!.transport).not.toHaveBeenCalled();

      await act(async () => {
        await panel().session.togglePlayback();
      });
      expect(activeMedia!.transport).toHaveBeenCalledWith('yt-1', 'play');
      await act(async () => jest.advanceTimersByTime(2500));
      expect(panel().statusMessage).toBe('Open media app to resume.');
      expect(playback.toggle).not.toHaveBeenCalled();

      internalSpy.mockReturnValue({
        state: {
          ...pausedVideoState,
          status: 'playing',
          playing: true,
          lastActivityElapsedMs: 26_000_000,
        },
        error: undefined,
      });
      await act(async () => tree.update(renderPanel(true)));
      internalSpy.mockReturnValue({
        state: pausedVideoState,
        error: undefined,
      });
      await act(async () => tree.update(renderPanel(true)));
      expect(panel().session.sourceName).toBe('Tonsu Video');
      expect(panel().statusMessage).toBeUndefined();
    } finally {
      await act(async () => tree?.unmount());
      jest.useRealTimers();
    }
  });

  test('8 & 12: destroyed external session falls back without autoplay; session switch guards stale closures and closes Queue popup', async () => {
    const internalSpy = jest.spyOn(playbackHook, 'usePlaybackState');
    const externalSpy = jest.spyOn(externalHook, 'useActiveMediaSession');

    // Start on internal Tonsu Music playing with Queue popup open
    internalSpy.mockReturnValue({
      state: internalPlayingState,
      error: undefined,
    });
    externalSpy.mockReturnValue({
      snapshot: { status: 'empty' },
      elapsedMs: 0,
    });

    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(
          <ThemeProvider>
            <ConnectedMediaPanel
              enabled
              compact={false}
              onOpenMusic={jest.fn()}
            />
          </ThemeProvider>,
        );
      });

      // Open Queue popup and capture stale internal toggle closure
      const staleInternalToggle =
        tree.root.findByType(MediaPanel).props.session.togglePlayback;
      await act(async () => {
        tree.root.findByProps({ testID: 'media-panel-queue' }).props.onPress();
      });
      expect(
        tree.root.findAllByProps({ testID: 'dashboard-queue-popup' }).length,
      ).toBeGreaterThan(0);

      // Switch to external playback while Tonsu Music is paused.
      internalSpy.mockReturnValue({
        state: {
          ...internalPlayingState,
          status: 'paused',
          playing: false,
          lastActivityElapsedMs: 24_376_458,
        },
        error: undefined,
      });
      externalSpy.mockReturnValue({
        snapshot: {
          status: 'ready',
          session: {
            ...youtubeStoppedSession,
            playback: 'playing',
            actions: ['pause'],
          },
        },
        elapsedMs: 0,
      });

      await act(async () => {
        tree.update(
          <ThemeProvider>
            <ConnectedMediaPanel
              enabled
              compact={false}
              onOpenMusic={jest.fn()}
            />
          </ThemeProvider>,
        );
      });

      // Queue popup closed automatically when switching to external
      expect(
        tree.root.findAllByProps({ testID: 'dashboard-queue-popup' }),
      ).toHaveLength(0);
      expect(tree.root.findByType(MediaPanel).props.session.origin).toBe(
        'external',
      );

      // Invoking stale internal closure after switch must NOT touch Tonsu Music
      await act(async () => {
        await staleInternalToggle();
      });
      expect(playback.toggle).not.toHaveBeenCalled();

      const stalePause =
        tree.root.findByType(MediaPanel).props.session.togglePlayback;
      await act(async () => {
        await stalePause();
      });
      expect(activeMedia!.transport).toHaveBeenCalledWith('yt-1', 'pause');

      // The external session remains selected through stop and a covered dashboard.
      externalSpy.mockReturnValue({
        snapshot: { status: 'loading' },
        elapsedMs: 0,
      });
      const renderPanel = (enabled: boolean) => (
        <ThemeProvider>
          <ConnectedMediaPanel enabled={enabled} compact={false} />
        </ThemeProvider>
      );
      await act(async () => tree.update(renderPanel(false)));
      await act(async () => tree.update(renderPanel(true)));
      externalSpy.mockReturnValue({
        snapshot: { status: 'ready', session: youtubeStoppedSession },
        elapsedMs: 0,
      });
      await act(async () => tree.update(renderPanel(true)));
      expect(tree.root.findByType(MediaPanel).props.session.origin).toBe(
        'external',
      );

      await act(async () => {
        await stalePause();
        await tree.root.findByType(MediaPanel).props.session.togglePlayback();
      });
      expect(jest.mocked(activeMedia!.transport).mock.calls).toEqual([
        ['yt-1', 'pause'],
        ['yt-1', 'play'],
      ]);

      // External YouTube session is destroyed -> falls back to paused Tonsu Music WITHOUT autoplaying
      externalSpy.mockReturnValue({
        snapshot: { status: 'empty' },
        elapsedMs: 0,
      });
      await act(async () => {
        tree.update(
          <ThemeProvider>
            <ConnectedMediaPanel
              enabled
              compact={false}
              onOpenMusic={jest.fn()}
            />
          </ThemeProvider>,
        );
      });

      const fallbackSession = tree.root.findByType(MediaPanel).props.session;
      expect(fallbackSession.origin).toBe('internal');
      expect(fallbackSession.playing).toBe(false);
      expect(playback.play).not.toHaveBeenCalled();
      expect(playback.toggle).not.toHaveBeenCalled();
    } finally {
      await act(async () => tree.unmount());
    }
  });

  test('13: controls internal Tonsu Music even when external notification permission is revoked', async () => {
    jest.spyOn(playbackHook, 'usePlaybackState').mockReturnValue({
      state: internalPlayingState,
      error: undefined,
    });
    jest.spyOn(externalHook, 'useActiveMediaSession').mockReturnValue({
      snapshot: { status: 'permission-required' },
      elapsedMs: 0,
    });
    const onOpenMusic = jest.fn();

    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(
          <ThemeProvider>
            <ConnectedMediaPanel
              enabled
              compact={false}
              onOpenMusic={onOpenMusic}
            />
          </ThemeProvider>,
        );
      });

      const panelProps = tree.root.findByType(MediaPanel).props;
      expect(panelProps.session?.origin).toBe('internal');
      expect(panelProps.session?.sourceName).toBe('Tonsu Music');

      await act(async () => {
        await panelProps.session.togglePlayback();
        await panelProps.session.previous();
        await panelProps.session.next();
        panelProps.session.seek(60000);
        panelProps.session.openApp();
      });

      expect(playback.toggle).toHaveBeenCalledTimes(1);
      expect(playback.previous).toHaveBeenCalledTimes(1);
      expect(playback.next).toHaveBeenCalledTimes(1);
      expect(playback.seek).toHaveBeenCalledWith(60000);
      expect(onOpenMusic).toHaveBeenCalledTimes(1);
      expect(activeMedia!.transport).not.toHaveBeenCalled();

      // Internal session exposes Shuffle and Queue controls
      await act(async () => {
        await tree.root
          .findByProps({ testID: 'media-panel-shuffle' })
          .props.onPress();
      });
      expect(playback.setShuffle).toHaveBeenCalledWith(true);

      // Queue is not queried while popup is closed
      expect(playback.getQueue).not.toHaveBeenCalled();

      // Open Dashboard Queue Popup -> loads effective queue & selects upcoming track by entryId
      await act(async () => {
        tree.root.findByProps({ testID: 'media-panel-queue' }).props.onPress();
      });
      expect(playback.getQueue).toHaveBeenCalledWith(0, true);
      expect(
        tree.root.findByProps({ testID: 'dashboard-queue-popup' }),
      ).toBeDefined();

      await act(async () => {
        tree.root
          .findByProps({ testID: 'dashboard-queue-item-e-2' })
          .props.onPress();
      });
      expect(playback.selectFromDashboard).toHaveBeenCalledWith(
        'e-2',
        'audioOnly',
      );
      expect(onOpenMusic).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => tree.unmount());
    }
  });

  test('routes transport, seek, and openSession to external MediaSession when external is playing', async () => {
    jest.spyOn(playbackHook, 'usePlaybackState').mockReturnValue({
      state: { ...internalPlayingState, status: 'paused', playing: false },
      error: undefined,
    });
    jest.spyOn(externalHook, 'useActiveMediaSession').mockReturnValue({
      snapshot: { status: 'ready', session: externalPlayingSession },
      elapsedMs: 1000,
    });

    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(
          <ThemeProvider>
            <ConnectedMediaPanel
              enabled
              compact={false}
              onOpenMusic={jest.fn()}
            />
          </ThemeProvider>,
        );
      });

      const panelProps = tree.root.findByType(MediaPanel).props;
      expect(panelProps.session?.origin).toBe('external');
      expect(panelProps.session?.sourceName).toBe('YouTube Music');
      expect(panelProps.session?.previous).toBeUndefined();
      // External sessions must not expose unsupported Shuffle or Queue controls
      expect(
        tree.root.findAllByProps({ testID: 'media-panel-shuffle' }),
      ).toHaveLength(0);
      expect(
        tree.root.findAllByProps({ testID: 'media-panel-queue' }),
      ).toHaveLength(0);

      await act(async () => {
        await panelProps.session.togglePlayback();
        await panelProps.session.next();
        panelProps.session.seek(90000);
        panelProps.session.openApp();
      });

      expect(activeMedia!.transport).toHaveBeenCalledWith('ext-1', 'pause');
      expect(activeMedia!.transport).toHaveBeenCalledWith('ext-1', 'next');
      expect(activeMedia!.seekTo).toHaveBeenCalledWith('ext-1', 90000);
      expect(activeMedia!.openSession).toHaveBeenCalledWith('ext-1');
      expect(playback.toggle).not.toHaveBeenCalled();
    } finally {
      await act(async () => tree.unmount());
    }
  });

  test('15: idle state offers Open Music directly even when external notification access is required', async () => {
    jest.spyOn(playbackHook, 'usePlaybackState').mockReturnValue({
      state: undefined,
      error: undefined,
    });
    jest.spyOn(externalHook, 'useActiveMediaSession').mockReturnValue({
      snapshot: { status: 'permission-required' },
      elapsedMs: 0,
    });
    const onOpenMusic = jest.fn();

    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(
          <ThemeProvider>
            <ConnectedMediaPanel
              enabled
              compact={false}
              onOpenMusic={onOpenMusic}
            />
          </ThemeProvider>,
        );
      });

      expect(
        tree.root.findByProps({ testID: 'media-panel-idle' }),
      ).toBeDefined();
      await act(async () => {
        tree.root
          .findByProps({ testID: 'media-panel-open-music' })
          .props.onPress();
      });
      expect(onOpenMusic).toHaveBeenCalledTimes(1);

      await act(async () => {
        tree.root
          .findByProps({ testID: 'media-panel-enable-external' })
          .props.onPress();
      });
      expect(activeMedia!.openAccessSettings).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => tree.unmount());
    }
  });

  test('delays buffering indicator by 500ms, preserves artist metadata, and cancels on rapid track changes', async () => {
    jest.useFakeTimers();
    const renderPanel = (
      overrides: Partial<React.ComponentProps<typeof MediaPanel>['session']>,
    ) => (
      <ThemeProvider>
        <MediaPanel
          compact={false}
          session={{
            id: 'internal:e-1',
            origin: 'internal',
            sourceName: 'Tonsu Music',
            title: 'SANES (Live)',
            artist: 'DENNY CAKNAN',
            playing: false,
            buffering: true,
            positionMs: 10000,
            durationMs: 180000,
            togglePlayback: jest.fn(),
            ...overrides,
          }}
        />
      </ThemeProvider>
    );

    let tree!: ReactTestRenderer;
    try {
      await act(async () => {
        tree = create(renderPanel({ buffering: true }));
      });

      // Immediately after buffering begins (<500ms): no spinner, no "Buffering" text, artist intact
      expect(
        tree.root.findAllByProps({ testID: 'media-panel-buffering-indicator' }),
      ).toHaveLength(0);
      const initialJson = JSON.stringify(tree.toJSON());
      expect(initialJson).toContain('DENNY CAKNAN');
      expect(initialJson).not.toContain('Buffering');

      // Transient buffering resolves at 200ms -> timer cancelled, never flashes
      await act(async () => {
        jest.advanceTimersByTime(200);
      });
      await act(async () => {
        tree.update(renderPanel({ buffering: false, playing: true }));
      });
      await act(async () => {
        jest.advanceTimersByTime(600);
      });
      expect(
        tree.root.findAllByProps({ testID: 'media-panel-buffering-indicator' }),
      ).toHaveLength(0);

      // Sustained buffering >= 500ms -> shows unobtrusive spinner inside Play button while keeping artist
      await act(async () => {
        tree.update(renderPanel({ id: 'internal:e-2', buffering: true }));
      });
      await act(async () => {
        jest.advanceTimersByTime(520);
      });
      expect(
        tree.root.findAllByProps({ testID: 'media-panel-buffering-indicator' })
          .length,
      ).toBeGreaterThan(0);
      expect(JSON.stringify(tree.toJSON())).toContain('DENNY CAKNAN');

      // Rapid track skip resets timer immediately
      await act(async () => {
        tree.update(renderPanel({ id: 'internal:e-3', buffering: true }));
      });
      expect(
        tree.root.findAllByProps({ testID: 'media-panel-buffering-indicator' }),
      ).toHaveLength(0);
    } finally {
      await act(async () => tree.unmount());
      jest.useRealTimers();
    }
  });
});
