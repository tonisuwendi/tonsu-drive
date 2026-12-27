import { builtInAppName, type BuiltInAppId } from '../dock/model';
import type { ResolvedArtwork } from '../media-library/mediaLibrary';
import {
  friendlyPlaybackError,
  queueDisplayMetadata,
} from '../music/musicFormat';
import type { PlaybackMode, PlaybackState } from '../playback/playback';
import { videoSecondaryMeta } from '../video/videoFormat';
import type { MediaSnapshot, NativeMediaSession } from './activeMedia';

export type MediaOrigin = 'internal' | 'external';

export type UnifiedPlaybackStatus =
  | 'playing'
  | 'paused'
  | 'stopped'
  | 'buffering'
  | 'unavailable'
  | 'ended';

export type UnifiedMediaSession = {
  id: string;
  origin: MediaOrigin;
  sourceName: string;
  sourcePackageName?: string;
  sourceIconUri?: string;
  builtInAppId?: BuiltInAppId;
  requestedMode?: PlaybackMode;
  togglePauses?: boolean;
  canPlayVideoInBackground?: boolean;
  mediaId?: string;
  mediaSourceId?: string;
  mediaKind?: 'audio' | 'video';
  title: string;
  artist?: string;
  album?: string;
  artworkUri?: string;
  artworkPalette?: ResolvedArtwork['palette'];
  status: UnifiedPlaybackStatus;
  playing: boolean;
  buffering: boolean;
  positionMs?: number;
  durationMs?: number;
  canPlayPause: boolean;
  canPrevious: boolean;
  canNext: boolean;
  canSeek: boolean;
  canShuffle: boolean;
  canViewQueue: boolean;
  shuffle: boolean;
  repeat?: 0 | 1 | 2;
  currentEntryId?: string;
  queueSize?: number;
  queueRevision?: number;
  effectiveIndex?: number;
  canOpenApp: boolean;
  statusMessage?: string;
  skipNotice?: PlaybackState['skipNotice'];
  preview?: boolean;
};

export type ArbitrationPhase = 'playing' | 'buffering' | 'paused' | 'stopped';

export type ArbitrationCandidate = {
  valid: boolean;
  phase: ArbitrationPhase;
  /** Comparable monotonic timestamp (SystemClock.elapsedRealtime ms) of last genuine playback activity. */
  lastActivityElapsedMs: number;
  /** True when buffering represents genuine active play intent (not unrelated background buffering). */
  playIntent?: boolean;
};

export type ArbitrationInput = {
  internal: ArbitrationCandidate;
  external: ArbitrationCandidate;
  currentOrigin: MediaOrigin | null;
  /** Tie-breaker only when monotonic recency timestamps are equal. Never compared against elapsedRealtime. */
  explicitAction: { origin: MediaOrigin; seq: number } | null;
};

export function isInternalStateValid(
  state?: PlaybackState | null,
): state is PlaybackState & { current: NonNullable<PlaybackState['current']> } {
  return Boolean(state && state.current && state.status !== 'idle');
}

export function getInternalArbitrationPhase(
  state?: PlaybackState | null,
): ArbitrationPhase {
  if (!isInternalStateValid(state)) return 'stopped';
  if (state.playing || state.status === 'playing') return 'playing';
  if (
    state.playIntent &&
    (state.buffering ||
      state.status === 'buffering' ||
      state.status === 'loading')
  ) {
    return 'buffering';
  }
  if (state.status === 'ended') return 'stopped';
  return 'paused';
}

export function isExternalSnapshotValid(
  snapshot?: MediaSnapshot | null,
): snapshot is MediaSnapshot & { session: NativeMediaSession } {
  return Boolean(snapshot && snapshot.status === 'ready' && snapshot.session);
}

export function getExternalArbitrationPhase(
  session?: NativeMediaSession | null,
): ArbitrationPhase {
  if (!session) return 'stopped';
  if (session.playback === 'playing') return 'playing';
  if (session.playback === 'buffering') return 'buffering';
  if (session.playback === 'stopped') return 'stopped';
  return 'paused';
}

/**
 * Provider-independent Last Active Media Session arbitration between internal
 * Tonsu Drive playback and external Android MediaSessions.
 *
 * Priority 1 — Currently PLAYING:
 *   Internal and external sessions compete equally. If both are transiently playing
 *   (e.g. during audio-focus handoff), the higher monotonic lastActivityElapsedMs wins,
 *   breaking exact ties via explicitAction, then currentOrigin to avoid flicker.
 *
 * Priority 2 — Active Playback Transitions (BUFFERING):
 *   Preserves the currently selected session across brief buffering so it does not
 *   flip to an unrelated paused/stopped session. Unrelated background buffering without
 *   newer playback activity cannot override a more recently used session.
 *
 * Priority 3 — Most Recently Used Valid Media Session (PAUSED or STOPPED):
 *   PAUSED and STOPPED sessions compete equally using comparable monotonic
 *   lastActivityElapsedMs (SystemClock.elapsedRealtime()). An older PAUSED session
 *   never automatically outranks a more recently used STOPPED session.
 *
 * Priority 4 — Fallback:
 *   If one session disappears or loses permission, cleanly select the remaining valid
 *   session (without auto-resuming) or return null for the existing idle state.
 */
export function arbitrateActiveMedia(
  input: ArbitrationInput,
): MediaOrigin | null {
  const { internal, external, currentOrigin, explicitAction } = input;

  if (!internal.valid && !external.valid) return null;
  if (internal.valid && !external.valid) return 'internal';
  if (external.valid && !internal.valid) return 'external';

  // Priority 1: Currently PLAYING (no preferential treatment for internal).
  const internalPlaying = internal.phase === 'playing';
  const externalPlaying = external.phase === 'playing';

  if (internalPlaying && !externalPlaying) return 'internal';
  if (externalPlaying && !internalPlaying) return 'external';
  if (internalPlaying && externalPlaying) {
    if (internal.lastActivityElapsedMs !== external.lastActivityElapsedMs) {
      return internal.lastActivityElapsedMs > external.lastActivityElapsedMs
        ? 'internal'
        : 'external';
    }
    if (explicitAction) return explicitAction.origin;
    return currentOrigin ?? 'internal';
  }

  // Priority 2: Legitimate active playback transitions (BUFFERING).
  const internalBuffering = internal.phase === 'buffering';
  const externalBuffering = external.phase === 'buffering';

  if (internalBuffering && externalBuffering) {
    if (internal.lastActivityElapsedMs !== external.lastActivityElapsedMs) {
      return internal.lastActivityElapsedMs > external.lastActivityElapsedMs
        ? 'internal'
        : 'external';
    }
    if (currentOrigin === 'internal' || currentOrigin === 'external') {
      return currentOrigin;
    }
    if (explicitAction) return explicitAction.origin;
    return 'internal';
  }

  if (internalBuffering) {
    if (
      currentOrigin === 'internal' ||
      internal.lastActivityElapsedMs > external.lastActivityElapsedMs ||
      (internal.playIntent &&
        internal.lastActivityElapsedMs >= external.lastActivityElapsedMs)
    ) {
      return 'internal';
    }
  }

  if (externalBuffering) {
    if (
      currentOrigin === 'external' ||
      external.lastActivityElapsedMs > internal.lastActivityElapsedMs ||
      (external.playIntent &&
        external.lastActivityElapsedMs >= internal.lastActivityElapsedMs)
    ) {
      return 'external';
    }
  }

  // Priority 3: Most recently used eligible PAUSED or STOPPED media session.
  if (internal.lastActivityElapsedMs !== external.lastActivityElapsedMs) {
    return internal.lastActivityElapsedMs > external.lastActivityElapsedMs
      ? 'internal'
      : 'external';
  }

  // Exact timestamp tie (e.g. cold restored sessions with 0 activity):
  if (explicitAction) return explicitAction.origin;
  if (currentOrigin === 'internal' || currentOrigin === 'external') {
    return currentOrigin;
  }
  if (internal.phase !== external.phase) {
    if (internal.phase === 'paused') return 'internal';
    if (external.phase === 'paused') return 'external';
  }
  return 'internal';
}

export function buildInternalUnifiedSession(
  state: PlaybackState,
  artwork?: ResolvedArtwork | null,
): UnifiedMediaSession | null {
  if (!isInternalStateValid(state)) return null;
  const current = state.current;
  const formatted = queueDisplayMetadata(current);
  const video = state.mode === 'video';
  const builtInAppId = video ? 'tonsu-video' : 'tonsu-music';

  const isSourceProblem =
    state.status === 'sourceUnavailable' ||
    state.error?.code === 'sourceUnavailable' ||
    state.error?.code === 'permissionDenied' ||
    state.error?.code === 'missingMedia';

  const status: UnifiedPlaybackStatus = isSourceProblem
    ? 'unavailable'
    : state.playing
    ? 'playing'
    : (!video || state.playIntent) &&
      (state.buffering ||
        state.status === 'loading' ||
        state.status === 'buffering')
    ? 'buffering'
    : state.status === 'ended'
    ? 'ended'
    : 'paused';

  const statusMessage = state.error
    ? friendlyPlaybackError(state.error) ?? undefined
    : state.status === 'sourceUnavailable'
    ? 'Storage disconnected'
    : undefined;

  const durationMs =
    state.duration !== undefined &&
    Number.isFinite(state.duration) &&
    state.duration > 0
      ? state.duration
      : undefined;

  const positionMs =
    Number.isFinite(state.position) && state.position >= 0
      ? durationMs !== undefined
        ? Math.min(state.position, durationMs)
        : state.position
      : undefined;

  const artist =
    formatted.artist ||
    (video
      ? videoSecondaryMeta({
          mime: current.mime ?? null,
          filename: current.filename ?? '',
          width: state.videoWidth,
          height: state.videoHeight,
          hasAudio: state.hasAudio ?? null,
        }) ?? undefined
      : current.kind === 'video'
      ? 'Audio from video'
      : undefined);

  return {
    id: `internal:${current.entryId}`,
    origin: 'internal',
    sourceName: builtInAppName(builtInAppId),
    builtInAppId,
    requestedMode: state.requestedMode ?? state.mode,
    togglePauses: state.togglePauses,
    canPlayVideoInBackground: state.canPlayVideoInBackground,
    mediaId: current.mediaId,
    mediaSourceId: current.sourceId,
    mediaKind: current.kind ?? undefined,
    title: formatted.title,
    artist,
    album: formatted.album || undefined,
    artworkUri: artwork?.uri ?? undefined,
    artworkPalette: artwork?.palette ?? null,
    status,
    playing: state.playing && !isSourceProblem,
    buffering: status === 'buffering',
    positionMs,
    durationMs,
    canPlayPause: !isSourceProblem,
    canPrevious: state.hasPrevious,
    canNext: state.hasNext,
    canSeek: Boolean(state.canSeek && durationMs && !isSourceProblem),
    canShuffle: !isSourceProblem,
    canViewQueue: true,
    shuffle: Boolean(state.shuffle),
    repeat: state.repeat,
    currentEntryId: current.entryId,
    queueSize: state.queueSize,
    queueRevision: state.queueRevision,
    effectiveIndex: state.effectiveIndex ?? state.index,
    canOpenApp: true,
    statusMessage,
    skipNotice: state.skipNotice,
  };
}

export function buildExternalUnifiedSession(
  native: NativeMediaSession,
  elapsedMs: number,
): UnifiedMediaSession {
  const durationMs =
    Number.isFinite(native.duration) && native.duration > 0
      ? native.duration
      : undefined;

  let positionMs: number | undefined;
  if (
    native.position !== undefined &&
    Number.isFinite(native.position) &&
    native.position >= 0
  ) {
    const speed = Number.isFinite(native.speed) ? native.speed : 0;
    const raw =
      native.position +
      (native.playback === 'playing' ? Math.max(0, elapsedMs) * speed : 0);
    positionMs =
      durationMs !== undefined
        ? Math.min(Math.max(0, raw), durationMs)
        : Math.max(0, raw);
  }

  const playing = native.playback === 'playing';
  const buffering = native.playback === 'buffering';
  const stopped = native.playback === 'stopped';
  const toggleAction = playing ? 'pause' : 'play';

  const status: UnifiedPlaybackStatus = playing
    ? 'playing'
    : buffering
    ? 'buffering'
    : stopped
    ? 'stopped'
    : 'paused';

  // Preserve external app metadata verbatim (trimmed only) rather than applying
  // local filename heuristics.
  const title = native.title?.trim() || 'Untitled track';
  const artist = native.artist?.trim() || undefined;
  const album = native.album?.trim() || undefined;
  const sourceName = native.sourceLabel?.trim() || 'External media';

  return {
    id: `external:${native.id}`,
    origin: 'external',
    sourceName,
    sourcePackageName: native.packageName,
    sourceIconUri: native.sourceIconUri,
    title,
    artist,
    album,
    artworkUri: native.artworkUri,
    status,
    playing,
    buffering,
    positionMs,
    durationMs,
    canPlayPause: native.actions.includes(toggleAction),
    canPrevious: native.actions.includes('previous'),
    canNext: native.actions.includes('next'),
    canSeek: Boolean(durationMs && native.actions.includes('seek')),
    canShuffle: false,
    canViewQueue: false,
    shuffle: false,
    canOpenApp: Boolean(native.packageName),
  };
}
