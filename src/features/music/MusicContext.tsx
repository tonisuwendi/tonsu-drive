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
  playback,
  type PlaybackError,
  type PlaybackState,
  type PlaybackStatus,
  type QueueEntry,
  type RepeatMode,
} from '../playback/playback';
import { usePlaybackState } from '../playback/usePlaybackState';
import { friendlySourceName } from './musicFormat';
import { playCollectionScope, type CollectionScope } from './musicActions';

export interface MusicSessionSnapshot {
  hydrated: boolean;
  connected: boolean;
  status: PlaybackStatus;
  current: QueueEntry | null;
  playing: boolean;
  playIntent: boolean;
  togglePauses: boolean;
  buffering: boolean;
  duration?: number;
  index: number;
  queueSize: number;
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

type MusicLibraryValue = ReturnType<typeof useMediaLibrary> & {
  sourceName: (sourceId?: string | null) => string | null;
};

const MusicSessionContext = createContext<
  (MusicSessionSnapshot & { controls: MusicControls }) | null
>(null);
const MusicProgressContext = createContext<MusicProgressSnapshot | null>(null);
const MusicLibraryContext = createContext<MusicLibraryValue | null>(null);
const MusicMotionContext = createContext<boolean>(false);

function sessionEqual(
  a: MusicSessionSnapshot,
  b: MusicSessionSnapshot,
): boolean {
  return (
    a.hydrated === b.hydrated &&
    a.connected === b.connected &&
    a.status === b.status &&
    a.playing === b.playing &&
    a.playIntent === b.playIntent &&
    a.togglePauses === b.togglePauses &&
    a.buffering === b.buffering &&
    a.duration === b.duration &&
    a.index === b.index &&
    a.queueSize === b.queueSize &&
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
    a.error?.code === b.error?.code &&
    a.error?.message === b.error?.message &&
    a.current?.entryId === b.current?.entryId &&
    a.current?.mediaId === b.current?.mediaId &&
    a.current?.sourceId === b.current?.sourceId &&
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
      queueSize: 0,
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
    playing: state.playing,
    playIntent: state.playIntent,
    togglePauses: state.togglePauses,
    buffering: state.buffering,
    duration: state.duration,
    index: state.index,
    queueSize: state.queueSize,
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
    connectionError,
    actionError,
  };
}

export function MusicProvider({ children }: PropsWithChildren) {
  const { state, error: connectionError } = usePlaybackState(true);
  const library = useMediaLibrary();
  const [actionError, setActionError] = useState<string>();
  const [reducedMotion, setReducedMotion] = useState(false);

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

  const runCommand = useCallback(async (action: () => Promise<boolean>) => {
    setActionError(undefined);
    try {
      await action();
    } catch {
      setActionError('Unable to complete playback action right now.');
    }
  }, []);

  const controls = useMemo<MusicControls>(
    () => ({
      toggle: () => runCommand(playback.toggle),
      play: () => runCommand(playback.play),
      pause: () => runCommand(playback.pause),
      previous: () => runCommand(playback.previous),
      next: () => runCommand(playback.next),
      seek: (positionMs: number) =>
        runCommand(() => playback.seek(Math.max(0, Math.round(positionMs)))),
      toggleShuffle: () =>
        runCommand(() => playback.setShuffle(!shuffleRef.current)),
      cycleRepeat: () => {
        const current = repeatRef.current;
        // Intuitive cycle: Off (0) -> Repeat All (2) -> Repeat One (1) -> Off (0)
        const next: RepeatMode = current === 0 ? 2 : current === 2 ? 1 : 0;
        return runCommand(() => playback.setRepeat(next));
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
      clearActionError: () => setActionError(undefined),
    }),
    [runCommand],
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

  return (
    <MusicMotionContext.Provider value={reducedMotion}>
      <MusicLibraryContext.Provider value={libraryValue}>
        <MusicSessionContext.Provider value={sessionValue}>
          <MusicProgressContext.Provider value={progressValue}>
            {children}
          </MusicProgressContext.Provider>
        </MusicSessionContext.Provider>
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

export function useMusicReducedMotion() {
  return useContext(MusicMotionContext);
}
