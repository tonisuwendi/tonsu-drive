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
import type { MediaEntry } from '../media-library/mediaLibrary';
import { useMediaLibrary } from '../media-library/useMediaLibrary';
import {
  maxPlaybackQueue,
  playback,
  type PlaybackError,
  type PlaybackMediaRef,
  type PlaybackMode,
  type PlaybackState,
  type PlaybackStatus,
  type QueueEntry,
  type RepeatMode,
} from '../playback/playback';
import { usePlaybackState } from '../playback/usePlaybackState';
import type { SavedTrackSnapshot } from './collectionsModel';
import { playCollectionScope, type CollectionScope } from './musicActions';
import { friendlySourceName } from './musicFormat';
import { useMusicCollections } from './useMusicCollections';

export interface MusicSessionSnapshot {
  hydrated: boolean;
  connected: boolean;
  status: PlaybackStatus;
  current: QueueEntry | null;
  requestedMode?: PlaybackMode;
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
  audioSelected: boolean;
  videoDisabled: boolean;
  restoredAt?: number;
  error?: PlaybackError;
  skipNotice?: PlaybackState['skipNotice'];
  connectionError?: string;
  actionError?: string;
}

export interface MusicControls {
  toggle: () => Promise<void>;
  play: () => Promise<void>;
  pause: () => Promise<void>;
  previous: () => Promise<void>;
  next: () => Promise<void>;
  seek: (positionMs: number) => Promise<void>;
  toggleShuffle: () => Promise<void>;
  cycleRepeat: () => Promise<void>;
  playCollection: (
    scope: CollectionScope,
    options?: { selected?: MediaEntry; shuffle?: boolean },
  ) => Promise<boolean>;
  playRefs: (
    refs: readonly PlaybackMediaRef[],
    options?: { startIndex?: number; shuffle?: boolean },
  ) => Promise<boolean>;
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

export interface MusicProgressSnapshot {
  position: number;
  duration?: number;
  playing: boolean;
  buffering: boolean;
  canSeek: boolean;
  receivedAt: number;
}

export interface TrackActionTarget {
  snapshot: SavedTrackSnapshot;
  available: boolean;
  playlistContext?: {
    playlistId: string;
    playlistName: string;
    index: number;
    total: number;
  };
}

export interface MusicFeedbackValue {
  toast: string | null;
  showToast: (message: string) => void;
  actionTarget: TrackActionTarget | null;
  openTrackActions: (target: TrackActionTarget) => void;
  closeTrackActions: () => void;
  playlistPickerTrack: SavedTrackSnapshot | null;
  openPlaylistPicker: (track: SavedTrackSnapshot) => void;
  closePlaylistPicker: () => void;
}

type MusicLibraryValue = ReturnType<typeof useMediaLibrary> & {
  sourceName: (sourceId?: string | null) => string | null;
};

type MusicCollectionsValue = ReturnType<typeof useMusicCollections>;

const MusicSessionContext = createContext<
  (MusicSessionSnapshot & { controls: MusicControls }) | null
>(null);
const MusicProgressContext = createContext<MusicProgressSnapshot | null>(null);
const MusicLibraryContext = createContext<MusicLibraryValue | null>(null);
const MusicCollectionsContext = createContext<MusicCollectionsValue | null>(
  null,
);
const MusicFeedbackContext = createContext<MusicFeedbackValue | null>(null);
const MusicMotionContext = createContext<boolean>(false);

function sessionEqual(
  a: MusicSessionSnapshot,
  b: MusicSessionSnapshot,
): boolean {
  return (
    a.hydrated === b.hydrated &&
    a.requestedMode === b.requestedMode &&
    a.connected === b.connected &&
    a.status === b.status &&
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
    a.audioSelected === b.audioSelected &&
    a.videoDisabled === b.videoDisabled &&
    a.restoredAt === b.restoredAt &&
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
    a.current?.artist === b.current?.artist &&
    a.current?.album === b.current?.album &&
    a.current?.kind === b.current?.kind
  );
}

function toSessionSnapshot(
  state: PlaybackState | undefined,
  connectionError: string | undefined,
  actionError: string | undefined,
  hydrated: boolean,
): MusicSessionSnapshot {
  if (!state) {
    return {
      hydrated,
      connected: false,
      status: 'idle',
      current: null,
      playing: false,
      playIntent: false,
      togglePauses: false,
      buffering: false,
      index: -1,
      effectiveIndex: -1,
      queueSize: 0,
      queueRevision: 0,
      shuffle: false,
      repeat: 0,
      canSeek: false,
      hasNext: false,
      hasPrevious: false,
      audioSelected: false,
      videoDisabled: true,
      connectionError,
      actionError,
    };
  }
  return {
    hydrated,
    connected: true,
    status: state.status,
    current: state.current,
    requestedMode: state.requestedMode ?? state.mode,
    playing: state.playing,
    playIntent: state.playIntent,
    togglePauses: state.togglePauses,
    buffering: state.buffering,
    duration: state.duration,
    index: state.index,
    effectiveIndex:
      state.effectiveIndex !== undefined ? state.effectiveIndex : state.index,
    queueSize: state.queueSize,
    queueRevision: state.queueRevision,
    shuffle: state.shuffle,
    repeat: state.repeat,
    canSeek: state.canSeek,
    hasNext: state.hasNext,
    hasPrevious: state.hasPrevious,
    hasAudio: state.hasAudio,
    audioSelected: state.audioSelected,
    videoDisabled: state.videoDisabled,
    restoredAt: state.restoredAt,
    error: state.error,
    skipNotice: state.skipNotice,
    connectionError,
    actionError,
  };
}

export function MusicProvider({ children }: PropsWithChildren) {
  const { state, error: connectionError } = usePlaybackState(true);
  const library = useMediaLibrary();
  const collections = useMusicCollections();
  const [actionError, setActionError] = useState<string>();
  const [reducedMotion, setReducedMotion] = useState(false);

  // Lightweight toast & shared action sheet state
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [actionTarget, setActionTarget] = useState<TrackActionTarget | null>(
    null,
  );
  const [playlistPickerTrack, setPlaylistPickerTrack] =
    useState<SavedTrackSnapshot | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => {
      setToast(null);
      toastTimer.current = null;
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const hydrated = state !== undefined || connectionError !== undefined;

  useEffect(() => {
    let pending = true;
    const listener = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      enabled => {
        pending = false;
        setReducedMotion(enabled);
      },
    );
    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => {
        if (pending) setReducedMotion(enabled);
      })
      .catch(() => {});
    return () => {
      pending = false;
      listener.remove();
    };
  }, []);

  // Keep structural session reference stable across 1.5s position ticks
  const sessionRef = useRef<MusicSessionSnapshot>(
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

  const shuffleRef = useRef(stableSession.shuffle);
  shuffleRef.current = stableSession.shuffle;
  const repeatRef = useRef(stableSession.repeat);
  repeatRef.current = stableSession.repeat;
  const hasCurrentRef = useRef(Boolean(stableSession.current));
  hasCurrentRef.current = Boolean(stableSession.current);

  const runCommand = useCallback(async (action: () => Promise<boolean>) => {
    setActionError(undefined);
    try {
      return await action();
    } catch {
      setActionError('Unable to complete playback action right now.');
      return false;
    }
  }, []);

  const controls = useMemo<MusicControls>(
    () => ({
      toggle: async () => {
        await runCommand(playback.toggle);
      },
      play: async () => {
        await runCommand(playback.play);
      },
      pause: async () => {
        await runCommand(playback.pause);
      },
      previous: async () => {
        await runCommand(playback.previous);
      },
      next: async () => {
        await runCommand(playback.next);
      },
      seek: async (positionMs: number) => {
        await runCommand(() =>
          playback.seek(Math.max(0, Math.round(positionMs))),
        );
      },
      toggleShuffle: async () => {
        await runCommand(() => playback.setShuffle(!shuffleRef.current));
      },
      cycleRepeat: async () => {
        const current = repeatRef.current;
        const next: RepeatMode = current === 0 ? 2 : current === 2 ? 1 : 0;
        await runCommand(() => playback.setRepeat(next));
      },
      playCollection: async (scope, options) => {
        setActionError(undefined);
        try {
          const accepted = await playCollectionScope(scope, options);
          if (!accepted) {
            setActionError('No playable tracks found in this selection.');
          }
          return accepted;
        } catch {
          setActionError('Unable to start playback from this collection.');
          return false;
        }
      },
      playRefs: async (refs, options) => {
        setActionError(undefined);
        if (refs.length === 0) {
          showToast('No playable tracks available right now');
          return false;
        }
        const bounded = refs.slice(0, maxPlaybackQueue);
        try {
          if (options?.shuffle === true) {
            await playback.setShuffle(true);
            const startIndex = Math.floor(Math.random() * bounded.length);
            return await playback.playQueue(bounded, startIndex);
          }
          if (options?.shuffle === false) {
            await playback.setShuffle(false);
          }
          const startIndex = Math.max(
            0,
            Math.min(bounded.length - 1, options?.startIndex ?? 0),
          );
          return await playback.playQueue(bounded, startIndex);
        } catch {
          setActionError('Unable to start playback from this collection.');
          return false;
        }
      },
      playNext: async ref => {
        const hadSession = hasCurrentRef.current;
        const ok = await runCommand(() => playback.insertNext([ref]));
        if (ok) {
          showToast(hadSession ? 'Playing next' : 'Added to queue (paused)');
        } else {
          showToast('Unable to queue track right now');
        }
        return ok;
      },
      addToQueue: async ref => {
        const hadSession = hasCurrentRef.current;
        const ok = await runCommand(() => playback.append([ref]));
        if (ok) {
          showToast(hadSession ? 'Added to queue' : 'Added to queue (paused)');
        } else {
          showToast('Unable to add track to queue');
        }
        return ok;
      },
      selectQueueEntry: entryId => runCommand(() => playback.select(entryId)),
      removeQueueEntry: async entryId => {
        const ok = await runCommand(() => playback.remove(entryId));
        if (ok) showToast('Removed from queue');
        return ok;
      },
      moveQueueEntry: (entryId, toEffectiveIndex) =>
        runCommand(() => playback.move(entryId, toEffectiveIndex)),
      clearUpcoming: async () => {
        const ok = await runCommand(playback.clearUpcoming);
        if (ok) showToast('Upcoming queue cleared');
        return ok;
      },
      clearActionError: () => setActionError(undefined),
    }),
    [runCommand, showToast],
  );

  const sessionValue = useMemo(
    () => ({ ...stableSession, controls }),
    [stableSession, controls],
  );

  const progressValue = useMemo<MusicProgressSnapshot>(
    () => ({
      position: state?.position ?? 0,
      duration: state?.duration,
      playing: state?.playing ?? false,
      buffering:
        state?.buffering === true ||
        state?.status === 'buffering' ||
        state?.status === 'loading',
      canSeek: state?.canSeek ?? false,
      receivedAt: Date.now(),
    }),
    [
      state?.position,
      state?.duration,
      state?.playing,
      state?.buffering,
      state?.status,
      state?.canSeek,
    ],
  );

  const sourceMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const src of library.snapshot.sources) {
      map.set(src.id, friendlySourceName(src) ?? src.name);
    }
    return map;
  }, [library.snapshot.sources]);

  const sourceName = useCallback(
    (sourceId?: string | null) => {
      if (!sourceId) return null;
      return sourceMap.get(sourceId) ?? null;
    },
    [sourceMap],
  );

  const libraryValue = useMemo<MusicLibraryValue>(
    () => ({ ...library, sourceName }),
    [library, sourceName],
  );

  const openTrackActions = useCallback((target: TrackActionTarget) => {
    setActionTarget(target);
  }, []);
  const closeTrackActions = useCallback(() => setActionTarget(null), []);
  const openPlaylistPicker = useCallback((track: SavedTrackSnapshot) => {
    setActionTarget(null);
    setPlaylistPickerTrack(track);
  }, []);
  const closePlaylistPicker = useCallback(
    () => setPlaylistPickerTrack(null),
    [],
  );

  const feedbackValue = useMemo<MusicFeedbackValue>(
    () => ({
      toast,
      showToast,
      actionTarget,
      openTrackActions,
      closeTrackActions,
      playlistPickerTrack,
      openPlaylistPicker,
      closePlaylistPicker,
    }),
    [
      actionTarget,
      closePlaylistPicker,
      closeTrackActions,
      openPlaylistPicker,
      openTrackActions,
      playlistPickerTrack,
      showToast,
      toast,
    ],
  );

  return (
    <MusicMotionContext.Provider value={reducedMotion}>
      <MusicLibraryContext.Provider value={libraryValue}>
        <MusicCollectionsContext.Provider value={collections}>
          <MusicFeedbackContext.Provider value={feedbackValue}>
            <MusicSessionContext.Provider value={sessionValue}>
              <MusicProgressContext.Provider value={progressValue}>
                {children}
              </MusicProgressContext.Provider>
            </MusicSessionContext.Provider>
          </MusicFeedbackContext.Provider>
        </MusicCollectionsContext.Provider>
      </MusicLibraryContext.Provider>
    </MusicMotionContext.Provider>
  );
}

export function useMusicSession() {
  const ctx = useContext(MusicSessionContext);
  if (!ctx)
    throw new Error('useMusicSession must be used inside MusicProvider');
  return ctx;
}

export function useMusicProgress() {
  const ctx = useContext(MusicProgressContext);
  if (!ctx) {
    throw new Error('useMusicProgress must be used inside MusicProvider');
  }
  return ctx;
}

export function useMusicLibrary() {
  const ctx = useContext(MusicLibraryContext);
  if (!ctx)
    throw new Error('useMusicLibrary must be used inside MusicProvider');
  return ctx;
}

export function useMusicCollectionsContext() {
  const ctx = useContext(MusicCollectionsContext);
  if (!ctx) {
    throw new Error(
      'useMusicCollectionsContext must be used inside MusicProvider',
    );
  }
  return ctx;
}

export function useMusicFeedback() {
  const ctx = useContext(MusicFeedbackContext);
  if (!ctx) {
    throw new Error('useMusicFeedback must be used inside MusicProvider');
  }
  return ctx;
}

export function useMusicReducedMotion() {
  return useContext(MusicMotionContext);
}
