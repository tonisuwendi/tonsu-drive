import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { AccessibilityInfo } from 'react-native';
import {
  mediaLibrary,
  type MediaEntry,
  type MediaQuery,
} from '../media-library/mediaLibrary';
import { useMediaLibrary } from '../media-library/useMediaLibrary';
import { friendlySourceName } from '../music/musicFormat';
import {
  maxPlaybackQueue,
  playback,
  playbackRef,
  type PlaybackError,
  type PlaybackMediaRef,
  type PlaybackMode,
  type PlaybackState,
  type PlaybackStatus,
  type QueueEntry,
  type RepeatMode,
  type VideoDetails,
  type VideoPlaybackRequest,
} from '../playback/playback';
import { usePlaybackState } from '../playback/usePlaybackState';

export interface VideoSessionSnapshot {
  hydrated: boolean;
  connected: boolean;
  status: PlaybackStatus;
  mode: PlaybackMode;
  requestedMode: PlaybackMode;
  surfaceReady: boolean;
  current: QueueEntry | null;
  playing: boolean;
  playIntent: boolean;
  togglePauses: boolean;
  buffering: boolean;
  duration?: number;
  index: number;
  effectiveIndex: number;
  queueSize: number;
  queueRevision: number;
  shuffle: boolean;
  repeat: RepeatMode;
  canSeek: boolean;
  hasNext: boolean;
  hasPrevious: boolean;
  hasAudio?: boolean;
  hasVideo?: boolean;
  audioSelected: boolean;
  videoSelected: boolean;
  speed: number;
  videoDetails?: VideoDetails | null;
  videoWidth?: number;
  videoHeight?: number;
  canWatchVideo: boolean;
  canListenAsAudio: boolean;
  error?: PlaybackError;
  skipNotice?: PlaybackState['skipNotice'];
  connectionError?: string;
  actionError?: string;
}

export interface VideoProgressSnapshot {
  position: number;
  speed: number;
  duration?: number;
  playing: boolean;
  buffering: boolean;
  canSeek: boolean;
  receivedAt: number;
}

export type VideoCollectionScope = Omit<MediaQuery, 'offset' | 'limit'>;

export interface VideoControls {
  toggle: () => Promise<void>;
  play: () => Promise<void>;
  playVisibleVideo: (request: VideoPlaybackRequest) => Promise<boolean>;
  pause: () => Promise<void>;
  previous: () => Promise<void>;
  next: () => Promise<void>;
  seek: (positionMs: number) => Promise<void>;
  toggleShuffle: () => Promise<void>;
  cycleRepeat: () => Promise<void>;
  setMode: (mode: PlaybackMode) => Promise<boolean>;
  playVideoCollection: (
    scope: VideoCollectionScope,
    options?: { selected?: MediaEntry; shuffle?: boolean },
  ) => Promise<boolean>;
  playEntryAsAudio: (entry: MediaEntry) => Promise<boolean>;
  playNext: (ref: PlaybackMediaRef) => Promise<boolean>;
  addToQueue: (ref: PlaybackMediaRef) => Promise<boolean>;
  selectQueueEntry: (entryId: string) => Promise<boolean>;
  removeQueueEntry: (entryId: string) => Promise<boolean>;
  moveQueueEntry: (
    entryId: string,
    toEffectiveIndex: number,
  ) => Promise<boolean>;
  clearUpcoming: () => Promise<boolean>;
  clearActionError: () => void;
}

export interface VideoFeedbackValue {
  toast: string | null;
  showToast: (message: string) => void;
  actionTarget: MediaEntry | null;
  openVideoActions: (entry: MediaEntry) => void;
  closeVideoActions: () => void;
}

type VideoLibraryValue = ReturnType<typeof useMediaLibrary> & {
  sourceName: (sourceId?: string | null) => string | null;
};

const VideoSessionContext = createContext<
  (VideoSessionSnapshot & { controls: VideoControls }) | null
>(null);
const VideoProgressContext = createContext<VideoProgressSnapshot | null>(null);
const VideoLibraryContext = createContext<VideoLibraryValue | null>(null);
const VideoFeedbackContext = createContext<VideoFeedbackValue | null>(null);
const VideoMotionContext = createContext<boolean>(false);

function sessionEqual(
  a: VideoSessionSnapshot,
  b: VideoSessionSnapshot,
): boolean {
  return (
    a.hydrated === b.hydrated &&
    a.connected === b.connected &&
    a.status === b.status &&
    a.mode === b.mode &&
    a.requestedMode === b.requestedMode &&
    a.surfaceReady === b.surfaceReady &&
    a.playing === b.playing &&
    a.playIntent === b.playIntent &&
    a.togglePauses === b.togglePauses &&
    a.buffering === b.buffering &&
    a.duration === b.duration &&
    a.index === b.index &&
    a.effectiveIndex === b.effectiveIndex &&
    a.queueSize === b.queueSize &&
    a.queueRevision === b.queueRevision &&
    a.shuffle === b.shuffle &&
    a.repeat === b.repeat &&
    a.canSeek === b.canSeek &&
    a.hasNext === b.hasNext &&
    a.hasPrevious === b.hasPrevious &&
    a.hasAudio === b.hasAudio &&
    a.hasVideo === b.hasVideo &&
    a.audioSelected === b.audioSelected &&
    a.videoSelected === b.videoSelected &&
    a.speed === b.speed &&
    a.videoDetails?.version === b.videoDetails?.version &&
    a.videoWidth === b.videoWidth &&
    a.videoHeight === b.videoHeight &&
    a.canWatchVideo === b.canWatchVideo &&
    a.canListenAsAudio === b.canListenAsAudio &&
    a.connectionError === b.connectionError &&
    a.actionError === b.actionError &&
    a.skipNotice?.id === b.skipNotice?.id &&
    a.skipNotice?.count === b.skipNotice?.count &&
    a.error?.exhausted === b.error?.exhausted &&
    a.error?.code === b.error?.code &&
    a.error?.message === b.error?.message &&
    a.current?.entryId === b.current?.entryId &&
    a.current?.mediaId === b.current?.mediaId &&
    a.current?.sourceId === b.current?.sourceId &&
    a.current?.filename === b.current?.filename &&
    a.current?.title === b.current?.title &&
    a.current?.kind === b.current?.kind &&
    a.current?.mime === b.current?.mime &&
    a.current?.size === b.current?.size
  );
}

function toSessionSnapshot(
  state: PlaybackState | undefined,
  connectionError: string | undefined,
  actionError: string | undefined,
  hydrated: boolean,
): VideoSessionSnapshot {
  return {
    hydrated,
    connected: Boolean(state),
    status: state?.status ?? 'idle',
    mode: state?.mode ?? 'audioOnly',
    requestedMode: state?.requestedMode ?? state?.mode ?? 'audioOnly',
    surfaceReady: Boolean(state?.surfaceReady),
    current: state?.current ?? null,
    playing: Boolean(state?.playing),
    playIntent: Boolean(state?.playIntent),
    togglePauses: Boolean(state?.togglePauses),
    buffering: Boolean(state?.buffering),
    duration: state?.duration,
    index: state?.index ?? -1,
    effectiveIndex: state?.effectiveIndex ?? state?.index ?? -1,
    queueSize: state?.queueSize ?? 0,
    queueRevision: state?.queueRevision ?? 0,
    shuffle: Boolean(state?.shuffle),
    repeat: state?.repeat ?? 0,
    canSeek: Boolean(state?.canSeek),
    hasNext: Boolean(state?.hasNext),
    hasPrevious: Boolean(state?.hasPrevious),
    hasAudio: state?.hasAudio,
    hasVideo: state?.hasVideo,
    audioSelected: Boolean(state?.audioSelected),
    videoSelected: Boolean(state?.videoSelected),
    speed: state?.speed ?? 1,
    videoDetails: state?.videoDetails,
    videoWidth: state?.videoWidth,
    videoHeight: state?.videoHeight,
    canWatchVideo: Boolean(state?.canWatchVideo),
    canListenAsAudio: state?.canListenAsAudio !== false,
    error: state?.error,
    skipNotice: state?.skipNotice,
    connectionError,
    actionError,
  };
}

async function collectVideoRefs(
  scope: VideoCollectionScope,
): Promise<MediaEntry[]> {
  if (!mediaLibrary) throw new Error('Android media library is unavailable.');
  const items: MediaEntry[] = [];
  while (items.length < maxPlaybackQueue) {
    const page = await mediaLibrary.native.getMedia({
      ...scope,
      kind: 'video',
      offset: items.length,
      limit: 100,
    });
    items.push(...page);
    if (page.length < 100) break;
  }
  return items;
}

export function VideoProvider({ children }: PropsWithChildren) {
  const { state, error: connectionError } = usePlaybackState(true);
  const library = useMediaLibrary();

  const [actionError, setActionError] = useState<string>();
  const [hydrated, setHydrated] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [actionTarget, setActionTarget] = useState<MediaEntry | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => {
      setToast(null);
      toastTimer.current = null;
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  useEffect(() => {
    if (state !== undefined || connectionError !== undefined) {
      setHydrated(true);
    }
  }, [connectionError, state]);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => {
        if (active) setReducedMotion(enabled);
      })
      .catch(() => {});
    const listener = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      enabled => setReducedMotion(enabled),
    );
    return () => {
      active = false;
      listener.remove();
    };
  }, []);

  const sessionRef = useRef<VideoSessionSnapshot>(
    toSessionSnapshot(state, connectionError, actionError, hydrated),
  );
  const nextSession = toSessionSnapshot(
    state,
    connectionError,
    actionError,
    hydrated,
  );
  if (!sessionEqual(sessionRef.current, nextSession)) {
    sessionRef.current = nextSession;
  }
  const stableSession = sessionRef.current;

  const stateRef = useRef(state);
  stateRef.current = state;

  const progressValue = useMemo<VideoProgressSnapshot>(
    () => ({
      position: state?.position ?? 0,
      speed: state?.speed ?? 1,
      duration: state?.duration,
      playing: Boolean(state?.playing),
      buffering: Boolean(state?.buffering),
      canSeek: Boolean(state?.canSeek),
      receivedAt: Date.now(),
    }),
    [
      state?.buffering,
      state?.canSeek,
      state?.duration,
      state?.playing,
      state?.position,
      state?.speed,
    ],
  );

  const runAction = useCallback(
    async (
      task: () => Promise<boolean>,
      fallbackMessage: string,
    ): Promise<boolean> => {
      setActionError(undefined);
      try {
        const accepted = await task();
        if (!accepted) {
          setActionError(fallbackMessage);
        }
        return accepted;
      } catch (err) {
        setActionError(err instanceof Error ? err.message : fallbackMessage);
        return false;
      }
    },
    [],
  );

  const controls = useMemo<VideoControls>(
    () => ({
      toggle: async () => {
        await runAction(
          () => playback.toggle(),
          'Unable to update playback right now.',
        );
      },
      play: async () => {
        await runAction(
          () => playback.play(),
          'Unable to start video playback.',
        );
      },
      playVisibleVideo: request =>
        runAction(
          () => playback.playVisibleVideo(request),
          'Unable to start video playback.',
        ),
      pause: async () => {
        await runAction(() => playback.pause(), 'Unable to pause playback.');
      },
      previous: async () => {
        await runAction(
          () => playback.previous(),
          'Unable to skip to previous video.',
        );
      },
      next: async () => {
        await runAction(() => playback.next(), 'Unable to skip to next video.');
      },
      seek: async (positionMs: number) => {
        await runAction(
          () => playback.seek(Math.max(0, Math.round(positionMs))),
          'Seeking is unavailable for this video.',
        );
      },
      toggleShuffle: async () => {
        const nextShuffle = !stateRef.current?.shuffle;
        await runAction(
          () => playback.setShuffle(nextShuffle),
          'Unable to update shuffle.',
        );
      },
      cycleRepeat: async () => {
        const currentRepeat = stateRef.current?.repeat ?? 0;
        const nextRepeat: RepeatMode =
          currentRepeat === 0 ? 2 : currentRepeat === 2 ? 1 : 0;
        await runAction(
          () => playback.setRepeat(nextRepeat),
          'Unable to update repeat mode.',
        );
      },
      setMode: async (mode: PlaybackMode) => {
        const msg =
          mode === 'audioOnly'
            ? 'Listen as Audio is unavailable for this video.'
            : 'Watch Video is unavailable for this item.';
        return runAction(() => playback.setMode(mode), msg);
      },
      playVideoCollection: async (scope, options) => {
        return runAction(async () => {
          const items = await collectVideoRefs(scope);
          if (items.length === 0) return false;
          const refs = items.map(playbackRef);
          let startIndex = 0;
          if (options?.selected) {
            const idx = items.findIndex(
              item =>
                item.id === options.selected!.id &&
                item.sourceId === options.selected!.sourceId,
            );
            startIndex = idx >= 0 ? idx : 0;
          } else if (options?.shuffle) {
            startIndex = Math.floor(Math.random() * refs.length);
          }
          if (options?.shuffle !== undefined) {
            await playback.setShuffle(options.shuffle);
          }
          return playback.playVideoQueue(refs, startIndex);
        }, 'Unable to start video playback.');
      },
      playEntryAsAudio: async entry => {
        return runAction(
          () => playback.playEntry(playbackRef(entry), 'audioOnly'),
          'Unable to play audio from this video.',
        );
      },
      playNext: async ref => {
        const ok = await runAction(
          () => playback.insertNext([ref]),
          'Unable to add video to Play Next.',
        );
        if (ok) showToast('Playing next');
        return ok;
      },
      addToQueue: async ref => {
        const ok = await runAction(
          () => playback.append([ref]),
          'Unable to add video to queue.',
        );
        if (ok) showToast('Added to queue');
        return ok;
      },
      selectQueueEntry: async entryId => {
        return runAction(
          () => playback.select(entryId),
          'Unable to switch to selected video.',
        );
      },
      removeQueueEntry: async entryId => {
        const ok = await runAction(
          () => playback.remove(entryId),
          'Unable to remove video from queue.',
        );
        if (ok) showToast('Removed from queue');
        return ok;
      },
      moveQueueEntry: async (entryId, toEffectiveIndex) => {
        return runAction(
          () => playback.move(entryId, toEffectiveIndex),
          'Unable to reorder queue.',
        );
      },
      clearUpcoming: async () => {
        const ok = await runAction(
          () => playback.clearUpcoming(),
          'Unable to clear upcoming videos.',
        );
        if (ok) showToast('Upcoming queue cleared');
        return ok;
      },
      clearActionError: () => setActionError(undefined),
    }),
    [runAction, showToast],
  );

  const sessionContextValue = useMemo(
    () => ({ ...stableSession, controls }),
    [controls, stableSession],
  );

  const sources = library.snapshot.sources;
  const sourcesById = useMemo(() => {
    const map = new Map<string, (typeof sources)[number]>();
    for (const src of sources) {
      map.set(src.id, src);
    }
    return map;
  }, [sources]);

  const libraryValue = useMemo<VideoLibraryValue>(
    () => ({
      ...library,
      sourceName: (sourceId?: string | null) => {
        if (!sourceId) return null;
        return friendlySourceName(sourcesById.get(sourceId));
      },
    }),
    [library, sourcesById],
  );

  const feedbackValue = useMemo<VideoFeedbackValue>(
    () => ({
      toast,
      showToast,
      actionTarget,
      openVideoActions: entry => setActionTarget(entry),
      closeVideoActions: () => setActionTarget(null),
    }),
    [actionTarget, showToast, toast],
  );

  return (
    <VideoMotionContext.Provider value={reducedMotion}>
      <VideoLibraryContext.Provider value={libraryValue}>
        <VideoFeedbackContext.Provider value={feedbackValue}>
          <VideoSessionContext.Provider value={sessionContextValue}>
            <VideoProgressContext.Provider value={progressValue}>
              {children}
            </VideoProgressContext.Provider>
          </VideoSessionContext.Provider>
        </VideoFeedbackContext.Provider>
      </VideoLibraryContext.Provider>
    </VideoMotionContext.Provider>
  );
}

export function useVideoSession() {
  const ctx = useContext(VideoSessionContext);
  if (!ctx)
    throw new Error('useVideoSession must be used inside VideoProvider');
  return ctx;
}

export function useVideoProgress() {
  const ctx = useContext(VideoProgressContext);
  if (!ctx) {
    throw new Error('useVideoProgress must be used inside VideoProvider');
  }
  return ctx;
}

export function useVideoLibrary() {
  const ctx = useContext(VideoLibraryContext);
  if (!ctx)
    throw new Error('useVideoLibrary must be used inside VideoProvider');
  return ctx;
}

export function useVideoFeedback() {
  const ctx = useContext(VideoFeedbackContext);
  if (!ctx) {
    throw new Error('useVideoFeedback must be used inside VideoProvider');
  }
  return ctx;
}

export function useVideoReducedMotion() {
  return useContext(VideoMotionContext);
}
