import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTrackArtwork } from '../music/useTrackArtwork';
import { playback, type VideoPlaybackRequest } from '../playback/playback';
import { usePlaybackState } from '../playback/usePlaybackState';
import { activeMedia } from './activeMedia';
import { useActiveMediaSession } from './useActiveMediaSession';
import {
  arbitrateActiveMedia,
  buildExternalUnifiedSession,
  buildInternalUnifiedSession,
  getExternalArbitrationPhase,
  getInternalArbitrationPhase,
  isExternalSnapshotValid,
  isInternalStateValid,
  type MediaOrigin,
  type UnifiedMediaSession,
} from './unifiedMedia';

export type UnifiedMediaController = {
  session?: UnifiedMediaSession;
  externalStatus:
    | 'loading'
    | 'permission-required'
    | 'unavailable'
    | 'empty'
    | 'ready';
  commandError?: string;
  togglePlayback?: () => void;
  previous?: () => void;
  next?: () => void;
  seek?: (positionMs: number) => void;
  toggleShuffle?: () => void;
  selectQueueEntry?: (entryId: string) => void;
  openActiveApp?: () => void;
  enableExternalAccess?: () => void;
};

function sanitizeElapsedMs(value: number | undefined): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return undefined;
  }
  return value;
}

export function useUnifiedMedia({
  enabled,
  onOpenTonsuMusic,
  onOpenTonsuVideo,
}: {
  enabled: boolean;
  onOpenTonsuMusic?: () => void;
  onOpenTonsuVideo?: (request?: VideoPlaybackRequest) => void;
}): UnifiedMediaController {
  const internal = usePlaybackState(enabled);
  const external = useActiveMediaSession(enabled);
  const [commandError, setCommandError] = useState<string>();
  const [pendingExternalPlay, setPendingExternalPlay] = useState<string>();
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Both native bridges report activity against Android's elapsed realtime clock.
  const metaRef = useRef({
    selectedOrigin: null as MediaOrigin | null,
    selectedExternalId: undefined as string | undefined,
    lastSeenExternalPlay: 0,
    explicitSeq: 0,
    explicitAction: null as { origin: MediaOrigin; seq: number } | null,
  });

  const internalValid = isInternalStateValid(internal.state);
  const internalReady = Boolean(internal.state || internal.error);
  const externalValid = isExternalSnapshotValid(external.snapshot);
  const externalSession = externalValid ? external.snapshot.session : undefined;

  const internalActivity =
    sanitizeElapsedMs(internal.state?.lastActivityElapsedMs) ?? 0;
  const externalPlayStarted =
    sanitizeElapsedMs(externalSession?.lastPlayStartedElapsedMs) ?? 0;
  const selectedOrigin = arbitrateActiveMedia({
    internal: {
      valid: internalValid,
      phase: getInternalArbitrationPhase(internal.state),
      lastActivityElapsedMs: internalActivity,
    },
    external: {
      valid: externalValid,
      phase: getExternalArbitrationPhase(externalSession),
      lastActivityElapsedMs:
        sanitizeElapsedMs(externalSession?.lastActivityElapsedMs) ?? 0,
    },
    currentOrigin:
      metaRef.current.selectedOrigin === 'external' &&
      metaRef.current.selectedExternalId !== externalSession?.id
        ? null
        : metaRef.current.selectedOrigin,
    externalStartedSinceSelection:
      externalPlayStarted > metaRef.current.lastSeenExternalPlay &&
      externalPlayStarted > internalActivity,
    explicitAction: metaRef.current.explicitAction,
  });

  useLayoutEffect(() => {
    if (!enabled || external.snapshot.status === 'loading' || !internalReady)
      return;
    if (metaRef.current.explicitAction?.origin !== selectedOrigin) {
      metaRef.current.explicitAction = null;
    }
    metaRef.current.lastSeenExternalPlay = Math.max(
      metaRef.current.lastSeenExternalPlay,
      externalPlayStarted,
    );
    metaRef.current.selectedOrigin = selectedOrigin;
    metaRef.current.selectedExternalId =
      selectedOrigin === 'external' ? externalSession?.id : undefined;
  }, [
    enabled,
    external.snapshot.status,
    externalSession?.id,
    externalPlayStarted,
    internalReady,
    selectedOrigin,
  ]);

  // Lazily resolve artwork only when the internal track is actually selected.
  const internalCurrent =
    enabled && selectedOrigin === 'internal' && internal.state?.mode !== 'video'
      ? internal.state?.current
      : undefined;
  const { artwork: internalArtwork } = useTrackArtwork(
    internalCurrent?.mediaId,
    internalCurrent?.sourceId,
    { maxSize: 160, includePalette: true },
  );

  const session: UnifiedMediaSession | undefined = useMemo(() => {
    if (!enabled) return undefined;
    if (selectedOrigin === 'internal' && internal.state) {
      return (
        buildInternalUnifiedSession(internal.state, internalArtwork) ??
        undefined
      );
    }
    if (selectedOrigin === 'external' && externalSession) {
      return buildExternalUnifiedSession(externalSession, external.elapsedMs);
    }
    return undefined;
  }, [
    enabled,
    external.elapsedMs,
    externalSession,
    internal.state,
    internalArtwork,
    selectedOrigin,
  ]);

  // Guard all command callbacks against stale closures after a session switch.
  const activeSessionRef = useRef<UnifiedMediaSession | undefined>(undefined);
  useLayoutEffect(() => {
    activeSessionRef.current = session;
    return () => {
      activeSessionRef.current = undefined;
    };
  }, [session]);

  const activeSessionId = session?.id;
  const playing = session?.playing;
  const buffering = session?.buffering;

  useEffect(() => {
    setCommandError(undefined);
  }, [activeSessionId, external.snapshot.status, playing]);

  useEffect(() => {
    if (!pendingExternalPlay) return;
    if (activeSessionId !== pendingExternalPlay || playing) {
      setPendingExternalPlay(undefined);
      return;
    }
    if (buffering) return;
    // Android acknowledges command delivery separately from playback state.
    const timeout = setTimeout(() => {
      const active = activeSessionRef.current;
      if (
        active?.id === pendingExternalPlay &&
        !active.playing &&
        !active.buffering
      ) {
        setCommandError('Open media app to resume.');
      }
      setPendingExternalPlay(undefined);
    }, 2500);
    return () => clearTimeout(timeout);
  }, [activeSessionId, buffering, pendingExternalPlay, playing]);

  const runInternal = useCallback(
    (target: UnifiedMediaSession, action: () => Promise<boolean>) =>
      async () => {
        const active = activeSessionRef.current;
        if (
          active?.id !== target.id ||
          active.builtInAppId !== target.builtInAppId
        )
          return;
        metaRef.current.explicitAction = {
          origin: 'internal',
          seq: ++metaRef.current.explicitSeq,
        };
        const ok = await action().catch(() => false);
        const current = activeSessionRef.current;
        if (
          mounted.current &&
          current?.id === target.id &&
          current.builtInAppId === target.builtInAppId
        ) {
          setCommandError(ok ? undefined : 'Playback control is unavailable.');
        }
      },
    [],
  );

  const runExternalTransport = useCallback(
    (
        targetSessionId: string,
        nativeId: string,
        action: 'play' | 'pause' | 'previous' | 'next',
      ) =>
      async () => {
        const active = activeSessionRef.current;
        if (active?.id !== targetSessionId) return;
        const allowed =
          action === 'next'
            ? active.canNext
            : action === 'previous'
            ? active.canPrevious
            : active.canPlayPause &&
              action === (active.playing ? 'pause' : 'play');
        if (!allowed) return;
        metaRef.current.explicitAction = {
          origin: 'external',
          seq: ++metaRef.current.explicitSeq,
        };
        const ok = await activeMedia
          ?.transport(nativeId, action)
          .catch(() => false);
        if (
          mounted.current &&
          activeSessionRef.current?.id === targetSessionId
        ) {
          setCommandError(ok ? undefined : 'Playback control is unavailable.');
          if (action === 'play')
            setPendingExternalPlay(ok ? targetSessionId : undefined);
        }
        if (!ok) activeMedia?.refreshSessions();
      },
    [],
  );

  const togglePlayback = useMemo(() => {
    if (!session || !session.canPlayPause) return undefined;
    if (session.origin === 'internal') {
      if (
        session.builtInAppId === 'tonsu-video' &&
        !session.togglePauses &&
        !session.canPlayVideoInBackground
      ) {
        const currentEntryId = session.currentEntryId;
        return onOpenTonsuVideo && currentEntryId
          ? () => {
              const active = activeSessionRef.current;
              if (
                active?.id !== session.id ||
                active.builtInAppId !== 'tonsu-video'
              )
                return;
              onOpenTonsuVideo({ currentEntryId });
            }
          : undefined;
      }
      const toggle = runInternal(session, () => playback.toggle());
      return () => {
        const active = activeSessionRef.current;
        if (active?.builtInAppId !== session.builtInAppId) return;
        if (
          active?.builtInAppId === 'tonsu-video' &&
          !active.togglePauses &&
          !active.canPlayVideoInBackground
        )
          return;
        toggle();
      };
    }
    if (externalSession) {
      return runExternalTransport(
        session.id,
        externalSession.id,
        externalSession.playback === 'playing' ? 'pause' : 'play',
      );
    }
    return undefined;
  }, [
    externalSession,
    onOpenTonsuVideo,
    runExternalTransport,
    runInternal,
    session,
  ]);

  const previous = useMemo(() => {
    if (!session || !session.canPrevious) return undefined;
    if (session.origin === 'internal') {
      return runInternal(session, () => playback.previous());
    }
    if (externalSession) {
      return runExternalTransport(session.id, externalSession.id, 'previous');
    }
    return undefined;
  }, [externalSession, runExternalTransport, runInternal, session]);

  const next = useMemo(() => {
    if (!session || !session.canNext) return undefined;
    if (session.origin === 'internal') {
      return runInternal(session, () => playback.next());
    }
    if (externalSession) {
      return runExternalTransport(session.id, externalSession.id, 'next');
    }
    return undefined;
  }, [externalSession, runExternalTransport, runInternal, session]);

  const seek = useMemo(() => {
    if (!session || !session.canSeek) return undefined;
    const targetSessionId = session.id;
    if (session.origin === 'internal') {
      return (positionMs: number) => {
        const active = activeSessionRef.current;
        if (
          active?.id !== targetSessionId ||
          active.builtInAppId !== session.builtInAppId ||
          !active.canSeek
        )
          return;
        metaRef.current.explicitAction = {
          origin: 'internal',
          seq: ++metaRef.current.explicitSeq,
        };
        playback.seek(positionMs).catch(() => {});
      };
    }
    if (externalSession && activeMedia?.seekTo) {
      const nativeId = externalSession.id;
      return (positionMs: number) => {
        const active = activeSessionRef.current;
        if (active?.id !== targetSessionId || !active.canSeek) return;
        metaRef.current.explicitAction = {
          origin: 'external',
          seq: ++metaRef.current.explicitSeq,
        };
        activeMedia?.seekTo?.(nativeId, positionMs).catch(() => {});
      };
    }
    return undefined;
  }, [externalSession, session]);

  const toggleShuffle = useMemo(() => {
    if (!session || session.origin !== 'internal' || !session.canShuffle) {
      return undefined;
    }
    const nextShuffle = !session.shuffle;
    return runInternal(session, () => playback.setShuffle(nextShuffle));
  }, [runInternal, session]);

  const queueMode = session?.canViewQueue ? session.requestedMode : undefined;
  const selectQueueEntry = useCallback(
    async (entryId: string) => {
      const active = activeSessionRef.current;
      if (
        !queueMode ||
        !active ||
        active.id !== activeSessionId ||
        active.requestedMode !== queueMode
      )
        return;
      metaRef.current.explicitAction = {
        origin: 'internal',
        seq: ++metaRef.current.explicitSeq,
      };
      const ok = await playback
        .selectFromDashboard(entryId, queueMode)
        .catch(() => false);
      if (
        !ok &&
        mounted.current &&
        activeSessionRef.current?.id === activeSessionId &&
        activeSessionRef.current?.requestedMode === queueMode
      ) {
        setCommandError('Unable to play selected track.');
      }
    },
    [activeSessionId, queueMode],
  );

  const openActiveApp = useMemo(() => {
    if (!session) return undefined;
    const targetSessionId = session.id;
    if (session.origin === 'internal') {
      const open =
        session.builtInAppId === 'tonsu-video'
          ? onOpenTonsuVideo
          : onOpenTonsuMusic;
      return open
        ? () => {
            const active = activeSessionRef.current;
            if (
              active?.id !== targetSessionId ||
              active.builtInAppId !== session.builtInAppId
            )
              return;
            open();
          }
        : undefined;
    }
    if (externalSession && activeMedia?.openSession) {
      const nativeId = externalSession.id;
      const sourceName = session.sourceName;
      return () => {
        if (activeSessionRef.current?.id !== targetSessionId) return;
        activeMedia
          ?.openSession?.(nativeId)
          .then(opened => {
            if (
              !opened &&
              mounted.current &&
              activeSessionRef.current?.id === targetSessionId
            ) {
              setCommandError(`Unable to open ${sourceName}.`);
            }
          })
          .catch(() => {
            if (
              mounted.current &&
              activeSessionRef.current?.id === targetSessionId
            ) {
              setCommandError(`Unable to open ${sourceName}.`);
            }
          });
      };
    }
    return undefined;
  }, [externalSession, onOpenTonsuMusic, onOpenTonsuVideo, session]);

  const enableExternalAccess = useMemo(() => {
    if (
      !activeMedia ||
      (external.snapshot.status !== 'permission-required' &&
        external.snapshot.status !== 'unavailable')
    ) {
      return undefined;
    }
    return () => {
      activeMedia
        ?.openAccessSettings()
        .then(opened => {
          if (!opened && mounted.current) {
            setCommandError('Unable to open media access settings.');
          }
        })
        .catch(() => {
          if (mounted.current) {
            setCommandError('Unable to open media access settings.');
          }
        });
    };
  }, [external.snapshot.status]);

  return {
    session,
    externalStatus: external.snapshot.status,
    commandError,
    togglePlayback,
    previous,
    next,
    seek,
    toggleShuffle,
    selectQueueEntry: queueMode ? selectQueueEntry : undefined,
    openActiveApp,
    enableExternalAccess,
  };
}
