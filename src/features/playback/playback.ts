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
  title: string | null;
  artist: string | null;
  album: string | null;
  kind: MediaKind | null;
  artwork?: boolean;
  artworkUri?: string;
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
    | 'noPlayableAudioTrack'
    | 'decoderError'
    | 'backgroundStartDenied'
    | 'unknown';
  message: string;
}

export interface PlaybackState {
  status: PlaybackStatus;
  mode: 'audioOnly';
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
  audioSelected: boolean;
  videoDisabled: boolean;
  videoSelected: boolean;
  restoredAt?: number;
  restoredPlayIntent: boolean;
  /** Comparable monotonic SystemClock.elapsedRealtime() ms of last genuine playback activity. */
  lastActivityElapsedMs?: number;
  error?: PlaybackError;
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

type PlaybackEvent = PlaybackState | { disconnected: true };
const native: NativePlayback | undefined =
  Platform.OS === 'android' ? NativeModules.TonsuPlayback : undefined;

async function request<T>(action: string, options: object = {}) {
  if (!native) throw new Error('Android playback is unavailable.');
  return (await native.command(action, options)) as T;
}

async function send(action: string, options?: object) {
  return (await request<{ accepted: boolean }>(action, options)).accepted;
}

export const playback = {
  getState: () => request<PlaybackState>('state'),
  getQueue: (offset = 0, effective = false) =>
    request<QueuePage>('queue', { offset, effective }),
  playEntry: (entry: PlaybackMediaRef) =>
    send('replace', { entries: [entry], startIndex: 0 }),
  playQueue: (entries: readonly PlaybackMediaRef[], startIndex = 0) =>
    send('replace', { entries, startIndex }),
  async playCatalog(query: Omit<MediaQuery, 'offset' | 'limit'>) {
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
    return entries.length > 0 && send('replace', { entries, startIndex: 0 });
  },
  play: () => send('play'),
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
