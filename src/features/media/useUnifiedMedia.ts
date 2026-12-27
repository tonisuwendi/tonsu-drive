import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  selectQueueEntry?: (entryId: string, showVideo: boolean) => void;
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
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Track arbitration continuity without mixing incompatible clock sources.
  // On Android, both PlaybackEngine and ActiveMediaModule supply comparable
  // SystemClock.elapsedRealtime() timestamps via lastActivityElapsedMs.
  // A local monotonic step counter is used ONLY when native timestamps are absent
  // (e.g. unit tests with partial mocks).
  const metaRef = useRef({
    fallbackSeq: 0,
    internalPlaying: false,
    internalFallbackActivity: 0,
    externalPlaying: false,
    externalFallbackActivity: 0,
    selectedOrigin: null as MediaOrigin | null,
    explicitSeq: 0,
    explicitAction: null as { origin: MediaOrigin; seq: number } | null,
  });

  const internalValid = isInternalStateValid(internal.state);
  const internalPhase = getInternalArbitrationPhase(internal.state);
  const internalPlaying = internalPhase === 'playing';
  if (enabled && internalPlaying !== metaRef.current.internalPlaying) {
    metaRef.current.internalFallbackActivity = ++metaRef.current.fallbackSeq;
    metaRef.current.internalPlaying = internalPlaying;
  }
  if (enabled && !internalValid) {
    metaRef.current.internalPlaying = false;
  }

  const externalValid = isExternalSnapshotValid(external.snapshot);
  const externalSession = externalValid ? external.snapshot.session : undefined;
  const externalPhase = getExternalArbitrationPhase(externalSession);
  const externalPlaying = externalPhase === 'playing';
  if (enabled && externalPlaying !== metaRef.current.externalPlaying) {
    metaRef.current.externalFallbackActivity = ++metaRef.current.fallbackSeq;
    metaRef.current.externalPlaying = externalPlaying;
  }
  if (enabled && !externalValid) {
    metaRef.current.externalPlaying = false;
  }

  const nativeInternalActivity = sanitizeElapsedMs(
    internal.state?.lastActivityElapsedMs,
  );
  const nativeExternalActivity = sanitizeElapsedMs(
    externalSession?.lastActivityElapsedMs,
  );
  const useNativeClock =
    nativeInternalActivity !== undefined ||
    nativeExternalActivity !== undefined;

  const internalActivity = useNativeClock
    ? nativeInternalActivity ?? 0
    : metaRef.current.internalFallbackActivity;
  const externalActivity = useNativeClock
    ? nativeExternalActivity ?? 0
    : metaRef.current.externalFallbackActivity;

  const selectedOrigin = arbitrateActiveMedia({
    internal: {
      valid: internalValid,
      phase: internalPhase,
      lastActivityElapsedMs: internalActivity,
      playIntent: Boolean(internal.state?.playIntent),
    },
    external: {
      valid: externalValid,
      phase: externalPhase,
      lastActivityElapsedMs: externalActivity,
      playIntent: Boolean(
        externalSession?.hasObservedPlayback ||
          externalSession?.playback === 'playing',
      ),
    },
    currentOrigin: metaRef.current.selectedOrigin,
    explicitAction: metaRef.current.explicitAction,
  });

  // Clear stale explicitAction once arbitration settles onto a different source.
  if (
    enabled &&
    metaRef.current.explicitAction &&
    selectedOrigin !== null &&
    metaRef.current.explicitAction.origin !== selectedOrigin
  ) {
    metaRef.current.explicitAction = null;
  }
  if (enabled && (internalValid || externalValid))
    metaRef.current.selectedOrigin = selectedOrigin;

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
  activeSessionRef.current = session;

  const activeSessionId = session?.id;
  useEffect(() => {
    setCommandError(undefined);
  }, [activeSessionId, external.snapshot.status]);

  const runInternal = useCallback(
    (targetSessionId: string, action: () => Promise<boolean>) => async () => {
      if (activeSessionRef.current?.id !== targetSessionId) return;
      metaRef.current.explicitAction = {
        origin: 'internal',
        seq: ++metaRef.current.explicitSeq,
      };
      const ok = await action().catch(() => false);
      if (mounted.current && activeSessionRef.current?.id === targetSessionId) {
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
        if (activeSessionRef.current?.id !== targetSessionId) return;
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
        }
        activeMedia?.refreshSessions();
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
      const toggle = runInternal(session.id, () => playback.toggle());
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
      return runInternal(session.id, () => playback.previous());
    }
    if (externalSession) {
      return runExternalTransport(session.id, externalSession.id, 'previous');
    }
    return undefined;
  }, [externalSession, runExternalTransport, runInternal, session]);

  const next = useMemo(() => {
    if (!session || !session.canNext) return undefined;
    if (session.origin === 'internal') {
      return runInternal(session.id, () => playback.next());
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
        if (activeSessionRef.current?.id !== targetSessionId) return;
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
        if (activeSessionRef.current?.id !== targetSessionId) return;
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
    return runInternal(session.id, () => playback.setShuffle(nextShuffle));
  }, [runInternal, session]);

  const queueMode = session?.canViewQueue ? session.requestedMode : undefined;
  const selectQueueEntry = useCallback(
    async (entryId: string, showVideo: boolean) => {
      const active = activeSessionRef.current;
      if (
        !active ||
        active.id !== activeSessionId ||
        active.requestedMode !== queueMode
      )
        return;
      if (showVideo) {
        if (queueMode === 'video' && active.currentEntryId) {
          onOpenTonsuVideo?.({
            currentEntryId: active.currentEntryId,
            selectedEntryId: entryId,
          });
        }
        return;
      }
      metaRef.current.explicitAction = {
        origin: 'internal',
        seq: ++metaRef.current.explicitSeq,
      };
      const ok = await playback.select(entryId).catch(() => false);
      if (
        !ok &&
        mounted.current &&
        activeSessionRef.current?.id === activeSessionId &&
        activeSessionRef.current?.requestedMode === queueMode
      ) {
        setCommandError('Unable to play selected track.');
      }
    },
    [activeSessionId, onOpenTonsuVideo, queueMode],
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
