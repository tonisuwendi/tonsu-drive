import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import type {
  MediaEntry,
  MediaKind,
  MediaQuery,
} from '../media-library/mediaLibrary';
import { mediaLibrary } from '../media-library/mediaLibrary';

export interface PlaybackMediaRef {
  mediaId: string;
  sourceId: string;
}

export interface QueueEntry extends PlaybackMediaRef {
  entryId: string;
  filename?: string | null;
  title: string | null;
  artist: string | null;
  album: string | null;
  kind: MediaKind | null;
  duration?: number;
  mime?: string | null;
  size?: number;
  artwork?: boolean;
  artworkUri?: string;
}

export type PlaybackMode = 'audioOnly' | 'video';

/** An explicit Play action carried to the visible video player. */
export type VideoPlaybackRequest = {
  currentEntryId: string;
};
export const videoSpeeds = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;
export type VideoSpeed = (typeof videoSpeeds)[number];
export type VideoTrackType = 'audio' | 'text';

export interface VideoTrack {
  id: string;
  selected: boolean;
  label?: string | null;
  language?: string | null;
  codec?: string | null;
}

export interface VideoDetails {
  version: number;
  audio: VideoTrack[];
  text: VideoTrack[];
  videoCodec?: string | null;
  container?: string | null;
  frameRate?: number;
}

export type RepeatMode = 0 | 1 | 2;
export type PlaybackStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'playing'
  | 'paused'
  | 'buffering'
  | 'ended'
  | 'error'
  | 'sourceUnavailable';

export interface PlaybackError {
  code:
    | 'sourceUnavailable'
    | 'permissionDenied'
    | 'missingMedia'
    | 'unsupportedMedia'
    | 'malformedMedia'
    | 'unrecognizedMedia'
    | 'decoderInitialization'
    | 'recoverableDecoder'
    | 'temporaryIo'
    | 'noPlayableAudioTrack'
    | 'noPlayableVideoTrack'
    | 'decoderError'
    | 'videoDecoderError'
    | 'surfaceUnavailable'
    | 'backgroundStartDenied'
    | 'unknown';
  message: string;
  exhausted?: boolean;
}

export interface PlaybackSkip {
  id: string;
  title?: string | null;
  code: PlaybackError['code'];
  count: number;
}

export interface PlaybackState {
  status: PlaybackStatus;
  /** Current effective presentation mode for the active queue item. */
  mode: PlaybackMode;
  /** Session-level requested presentation mode (distinguished from mixed-queue effective mode). */
  requestedMode?: PlaybackMode;
  /** Whether a valid native video surface is currently attached and ready. */
  surfaceReady?: boolean;
  canPlayVideoInBackground?: boolean;
  current: QueueEntry | null;
  playing: boolean;
  playIntent: boolean;
  togglePauses: boolean;
  buffering: boolean;
  position: number;
  duration?: number;
  index: number;
  effectiveIndex?: number;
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
  videoDisabled: boolean;
  videoSelected: boolean;
  speed?: number;
  videoDetails?: VideoDetails | null;
  videoWidth?: number;
  videoHeight?: number;
  canWatchVideo?: boolean;
  canListenAsAudio?: boolean;
  restoredAt?: number;
  restoredPlayIntent: boolean;
  /** Comparable monotonic SystemClock.elapsedRealtime() ms of last genuine playback activity. */
  lastActivityElapsedMs?: number;
  error?: PlaybackError;
  skipNotice?: PlaybackSkip;
}

export const playbackRef = (entry: MediaEntry): PlaybackMediaRef => ({
  mediaId: entry.id,
  sourceId: entry.sourceId,
});

export const maxPlaybackQueue = 2000;

interface NativePlayback {
  command(action: string, options: object): Promise<unknown>;
  addListener(event: string): void;
  removeListeners(count: number): void;
}

export interface QueuePage {
  revision: number;
  total?: number;
  entries: QueueEntry[];
}

type PlaybackEvent =
  | PlaybackState
  | { disconnected: true }
  | { progressEntryId: string; progressPosition: number };
const native: NativePlayback | undefined =
  Platform.OS === 'android' ? NativeModules.TonsuPlayback : undefined;

async function request<T>(action: string, options: object = {}) {
  if (!native) throw new Error('Android playback is unavailable.');
  return (await native.command(action, options)) as T;
}

async function send(action: string, options?: object) {
  return (await request<{ accepted: boolean }>(action, options)).accepted;
}

async function collectCatalogRefs(query: Omit<MediaQuery, 'offset' | 'limit'>) {
  if (!mediaLibrary) throw new Error('Android media library is unavailable.');
  const entries: PlaybackMediaRef[] = [];
  while (entries.length < maxPlaybackQueue) {
    const page = await mediaLibrary.native.getMedia({
      ...query,
      offset: entries.length,
      limit: 100,
    });
    entries.push(...page.map(playbackRef));
    if (page.length < 100) break;
  }
  return entries;
}

export const playback = {
  getState: () => request<PlaybackState>('state'),
  getQueue: (offset = 0, effective = false) =>
    request<QueuePage>('queue', { offset, effective }),
  playEntry: (entry: PlaybackMediaRef, mode: PlaybackMode = 'audioOnly') =>
    send('replace', { entries: [entry], startIndex: 0, mode }),
  playQueue: (
    entries: readonly PlaybackMediaRef[],
    startIndex = 0,
    mode: PlaybackMode = 'audioOnly',
  ) => send('replace', { entries, startIndex, mode }),
  playVideoEntry: (entry: PlaybackMediaRef) =>
    send('replace', { entries: [entry], startIndex: 0, mode: 'video' }),
  playVideoQueue: (entries: readonly PlaybackMediaRef[], startIndex = 0) =>
    send('replace', { entries, startIndex, mode: 'video' }),
  async playCatalog(
    query: Omit<MediaQuery, 'offset' | 'limit'>,
    mode: PlaybackMode = 'audioOnly',
  ) {
    const entries = await collectCatalogRefs(query);
    return (
      entries.length > 0 && send('replace', { entries, startIndex: 0, mode })
    );
  },
  async playVideoCatalog(query: Omit<MediaQuery, 'offset' | 'limit' | 'kind'>) {
    const entries = await collectCatalogRefs({ ...query, kind: 'video' });
    return (
      entries.length > 0 &&
      send('replace', { entries, startIndex: 0, mode: 'video' })
    );
  },
  setMode: (mode: PlaybackMode) => send('setMode', { mode }),
  suspendVideo: () => send('suspendVideo'),
  setVideoSpeed: (entryId: string, speed: VideoSpeed) =>
    send('setVideoSpeed', { entryId, speed }),
  selectVideoTrack: (
    entryId: string,
    version: number,
    type: VideoTrackType,
    trackId: string | null,
  ) => send('selectVideoTrack', { entryId, version, type, trackId }),
  play: () => send('play'),
  playVisibleVideo: (intent: VideoPlaybackRequest) =>
    send('playVisibleVideo', intent),
  pause: () => send('pause'),
  toggle: () => send('toggle'),
  stop: () => send('stop'),
  seek: (position: number) => send('seek', { position }),
  previous: () => send('previous'),
  next: () => send('next'),
  setShuffle: (enabled: boolean) => send('shuffle', { enabled }),
  setRepeat: (mode: RepeatMode) => send('repeat', { mode }),
  append: (entries: readonly PlaybackMediaRef[]) => send('append', { entries }),
  insertNext: (entries: readonly PlaybackMediaRef[]) =>
    send('insert', { entries }),
  remove: (entryId: string) => send('remove', { entryId }),
  move: (entryId: string, toIndex: number) =>
    send('move', { entryId, toIndex }),
  select: (entryId: string) => send('select', { entryId }),
  selectFromDashboard: (entryId: string, mode: PlaybackMode) =>
    send('selectFromDashboard', { entryId, mode }),
  clear: () => send('clear'),
  clearUpcoming: () => send('clearUpcoming'),
  subscribe(listener: (event: PlaybackEvent) => void) {
    return native
      ? new NativeEventEmitter(native).addListener(
          'TonsuPlaybackChanged',
          event => listener(event as PlaybackEvent),
        )
      : undefined;
  },
};
