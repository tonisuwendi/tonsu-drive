import { NativeModules, Platform } from 'react-native';

export type TransportAction = 'play' | 'pause' | 'previous' | 'next' | 'seek';

export type NativeMediaSession = {
  id: string;
  packageName: string;
  sourceLabel?: string;
  sourceIconUri?: string;
  title?: string;
  artist?: string;
  album?: string;
  artworkUri?: string;
  playback: 'playing' | 'paused' | 'buffering' | 'stopped';
  position?: number;
  duration: number;
  speed: number;
  updatedAt: number;
  /** Comparable monotonic SystemClock.elapsedRealtime() ms of last genuine playback activity. */
  lastActivityElapsedMs?: number;
  hasObservedPlayback?: boolean;
  /** Last observed entry into PLAYING on Android elapsed realtime. */
  lastPlayStartedElapsedMs?: number;
  actions: TransportAction[];
};

export type MediaSnapshot = {
  status: 'loading' | 'permission-required' | 'unavailable' | 'empty' | 'ready';
  session?: NativeMediaSession;
};

type Bridge = {
  start(): void;
  stop(): void;
  refreshSessions(): void;
  hasNotificationAccess(): Promise<boolean>;
  openAccessSettings(): Promise<boolean>;
  transport(
    id: string,
    action: Exclude<TransportAction, 'seek'>,
  ): Promise<boolean>;
  seekTo?(id: string, positionMs: number): Promise<boolean>;
  openSession?(id: string): Promise<boolean>;
  addListener(name: string): void;
  removeListeners(count: number): void;
};

export const activeMedia: Bridge | undefined =
  Platform.OS === 'android' ? NativeModules.ActiveMedia : undefined;

export function playbackPosition(
  session: NativeMediaSession,
  elapsedMs: number,
) {
  if (
    session.position === undefined ||
    !Number.isFinite(session.position) ||
    session.position < 0
  )
    return undefined;
  const speed = Number.isFinite(session.speed) ? session.speed : 0;
  const position = Math.max(
    0,
    session.position +
      (session.playback === 'playing' ? Math.max(0, elapsedMs) * speed : 0),
  );
  return (
    (session.duration > 0 ? Math.min(position, session.duration) : position) /
    1000
  );
}
