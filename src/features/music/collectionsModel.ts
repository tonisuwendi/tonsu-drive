import type { MediaEntry, MediaKind } from '../media-library/mediaLibrary';
import type { QueueEntry } from '../playback/playback';

export const COLLECTIONS_SCHEMA_VERSION = 1;
export const MAX_PLAYLIST_NAME_LENGTH = 80;

export interface SavedTrackSnapshot {
  mediaId: string;
  sourceId: string;
  addedAt: number;
  title: string | null;
  artist: string | null;
  album: string | null;
  filename: string | null;
  kind: MediaKind;
  duration: number | null;
}

export interface PlaylistRecord {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  items: SavedTrackSnapshot[];
}

export interface CollectionsState {
  version: 1;
  favorites: SavedTrackSnapshot[];
  playlists: PlaylistRecord[];
}

export const EMPTY_COLLECTIONS: CollectionsState = {
  version: 1,
  favorites: [],
  playlists: [],
};

export function trackIdentityKey(mediaId: string, sourceId: string): string {
  return `${sourceId}::${mediaId}`;
}

export function snapshotFromMediaEntry(
  entry: MediaEntry,
  now = Date.now(),
): SavedTrackSnapshot {
  return {
    mediaId: entry.id,
    sourceId: entry.sourceId,
    addedAt: now,
    title: entry.title,
    artist: entry.artist,
    album: entry.album,
    filename: entry.filename,
    kind: entry.kind,
    duration: entry.duration,
  };
}

export function snapshotFromQueueEntry(
  entry: QueueEntry,
  duration?: number,
  now = Date.now(),
): SavedTrackSnapshot {
  return {
    mediaId: entry.mediaId,
    sourceId: entry.sourceId,
    addedAt: now,
    title: entry.title,
    artist: entry.artist,
    album: entry.album,
    filename: entry.title,
    kind: entry.kind ?? 'audio',
    duration:
      duration !== undefined && Number.isFinite(duration) && duration > 0
        ? duration
        : null,
  };
}

export function normalizePlaylistName(raw: string): string | null {
  const trimmed = raw.replace(/\s+/g, ' ').trim();
  if (!trimmed) return null;
  return trimmed.slice(0, MAX_PLAYLIST_NAME_LENGTH);
}

function generatePlaylistId(now: number): string {
  const rand = Math.floor(Math.random() * 0xffffff)
    .toString(36)
    .padStart(5, '0');
  return `pl-${now.toString(36)}-${rand}`;
}

export function isTrackFavorited(
  state: CollectionsState,
  mediaId: string,
  sourceId: string,
): boolean {
  return state.favorites.some(
    item => item.mediaId === mediaId && item.sourceId === sourceId,
  );
}

export function toggleFavoriteTrack(
  state: CollectionsState,
  track: SavedTrackSnapshot,
): { state: CollectionsState; favorited: boolean } {
  const exists = isTrackFavorited(state, track.mediaId, track.sourceId);
  if (exists) {
    return {
      favorited: false,
      state: {
        ...state,
        favorites: state.favorites.filter(
          item =>
            !(
              item.mediaId === track.mediaId && item.sourceId === track.sourceId
            ),
        ),
      },
    };
  }
  return {
    favorited: true,
    state: {
      ...state,
      favorites: [track, ...state.favorites],
    },
  };
}

export function createPlaylistRecord(
  state: CollectionsState,
  rawName: string,
  now = Date.now(),
): { state: CollectionsState; playlist: PlaylistRecord | null } {
  const name = normalizePlaylistName(rawName);
  if (!name) return { state, playlist: null };
  const playlist: PlaylistRecord = {
    id: generatePlaylistId(now),
    name,
    createdAt: now,
    updatedAt: now,
    items: [],
  };
  return {
    playlist,
    state: {
      ...state,
      playlists: [playlist, ...state.playlists],
    },
  };
}

export function renamePlaylistRecord(
  state: CollectionsState,
  playlistId: string,
  rawName: string,
  now = Date.now(),
): { state: CollectionsState; updated: boolean } {
  const name = normalizePlaylistName(rawName);
  if (!name) return { state, updated: false };
  let updated = false;
  const playlists = state.playlists.map(playlist => {
    if (playlist.id !== playlistId) return playlist;
    updated = true;
    return { ...playlist, name, updatedAt: now };
  });
  return { state: updated ? { ...state, playlists } : state, updated };
}

export function deletePlaylistRecord(
  state: CollectionsState,
  playlistId: string,
): CollectionsState {
  return {
    ...state,
    playlists: state.playlists.filter(playlist => playlist.id !== playlistId),
  };
}

export function addTrackToPlaylistRecord(
  state: CollectionsState,
  playlistId: string,
  track: SavedTrackSnapshot,
  now = Date.now(),
): { state: CollectionsState; outcome: 'added' | 'duplicate' | 'missing' } {
  const target = state.playlists.find(playlist => playlist.id === playlistId);
  if (!target) return { state, outcome: 'missing' };
  const duplicate = target.items.some(
    item => item.mediaId === track.mediaId && item.sourceId === track.sourceId,
  );
  if (duplicate) return { state, outcome: 'duplicate' };

  const playlists = state.playlists.map(playlist =>
    playlist.id === playlistId
      ? {
          ...playlist,
          updatedAt: now,
          items: [...playlist.items, track],
        }
      : playlist,
  );
  return {
    state: { ...state, playlists },
    outcome: 'added',
  };
}

export function addTracksToPlaylistRecord(
  state: CollectionsState,
  playlistId: string,
  tracks: readonly SavedTrackSnapshot[],
  now = Date.now(),
): {
  state: CollectionsState;
  addedCount: number;
  duplicateCount: number;
  missing: boolean;
} {
  const target = state.playlists.find(playlist => playlist.id === playlistId);
  if (!target) {
    return { state, addedCount: 0, duplicateCount: 0, missing: true };
  }
  const existingKeys = new Set(
    target.items.map(item => trackIdentityKey(item.mediaId, item.sourceId)),
  );
  const toAppend: SavedTrackSnapshot[] = [];
  let duplicateCount = 0;
  for (const track of tracks) {
    const key = trackIdentityKey(track.mediaId, track.sourceId);
    if (existingKeys.has(key)) {
      duplicateCount += 1;
      continue;
    }
    existingKeys.add(key);
    toAppend.push(track);
  }
  if (toAppend.length === 0) {
    return { state, addedCount: 0, duplicateCount, missing: false };
  }
  const playlists = state.playlists.map(playlist =>
    playlist.id === playlistId
      ? {
          ...playlist,
          updatedAt: now,
          items: [...playlist.items, ...toAppend],
        }
      : playlist,
  );
  return {
    state: { ...state, playlists },
    addedCount: toAppend.length,
    duplicateCount,
    missing: false,
  };
}

export function removeTrackFromPlaylistRecord(
  state: CollectionsState,
  playlistId: string,
  mediaId: string,
  sourceId: string,
  now = Date.now(),
): CollectionsState {
  return {
    ...state,
    playlists: state.playlists.map(playlist =>
      playlist.id === playlistId
        ? {
            ...playlist,
            updatedAt: now,
            items: playlist.items.filter(
              item => !(item.mediaId === mediaId && item.sourceId === sourceId),
            ),
          }
        : playlist,
    ),
  };
}

export function reorderPlaylistItems(
  state: CollectionsState,
  playlistId: string,
  fromIndex: number,
  toIndex: number,
  now = Date.now(),
): CollectionsState {
  if (fromIndex === toIndex) return state;
  return {
    ...state,
    playlists: state.playlists.map(playlist => {
      if (playlist.id !== playlistId) return playlist;
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= playlist.items.length ||
        toIndex >= playlist.items.length
      ) {
        return playlist;
      }
      const next = [...playlist.items];
      const [moved] = next.splice(fromIndex, 1);
      if (!moved) return playlist;
      next.splice(toIndex, 0, moved);
      return { ...playlist, updatedAt: now, items: next };
    }),
  };
}

function parseSnapshot(value: unknown): SavedTrackSnapshot | null {
  if (!value || typeof value !== 'object') return null;
  const obj = value as Record<string, unknown>;
  const mediaId = typeof obj.mediaId === 'string' ? obj.mediaId.trim() : '';
  const sourceId = typeof obj.sourceId === 'string' ? obj.sourceId.trim() : '';
  if (!mediaId || !sourceId) return null;
  const kind: MediaKind = obj.kind === 'video' ? 'video' : 'audio';
  return {
    mediaId,
    sourceId,
    addedAt:
      typeof obj.addedAt === 'number' && Number.isFinite(obj.addedAt)
        ? obj.addedAt
        : 0,
    title: typeof obj.title === 'string' ? obj.title : null,
    artist: typeof obj.artist === 'string' ? obj.artist : null,
    album: typeof obj.album === 'string' ? obj.album : null,
    filename: typeof obj.filename === 'string' ? obj.filename : null,
    kind,
    duration:
      typeof obj.duration === 'number' &&
      Number.isFinite(obj.duration) &&
      obj.duration > 0
        ? obj.duration
        : null,
  };
}

function dedupeSnapshots(items: SavedTrackSnapshot[]): SavedTrackSnapshot[] {
  const seen = new Set<string>();
  const result: SavedTrackSnapshot[] = [];
  for (const item of items) {
    const key = trackIdentityKey(item.mediaId, item.sourceId);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

export function encodeCollections(state: CollectionsState): string {
  return JSON.stringify({
    version: COLLECTIONS_SCHEMA_VERSION,
    favorites: state.favorites,
    playlists: state.playlists,
  });
}

export function decodeCollections(
  raw: string | null | undefined,
): CollectionsState {
  if (!raw) return EMPTY_COLLECTIONS;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || parsed.version !== COLLECTIONS_SCHEMA_VERSION) {
      return EMPTY_COLLECTIONS;
    }
    const rawFavs = Array.isArray(parsed.favorites) ? parsed.favorites : [];
    const favorites = dedupeSnapshots(
      rawFavs
        .map(parseSnapshot)
        .filter((x): x is SavedTrackSnapshot => x !== null),
    );

    const rawPlaylists = Array.isArray(parsed.playlists)
      ? parsed.playlists
      : [];
    const seenIds = new Set<string>();
    const playlists: PlaylistRecord[] = [];
    for (const item of rawPlaylists) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const id = typeof obj.id === 'string' ? obj.id.trim() : '';
      const name =
        typeof obj.name === 'string' ? normalizePlaylistName(obj.name) : null;
      if (!id || !name || seenIds.has(id)) continue;
      seenIds.add(id);
      const rawItems = Array.isArray(obj.items) ? obj.items : [];
      const items = dedupeSnapshots(
        rawItems
          .map(parseSnapshot)
          .filter((x): x is SavedTrackSnapshot => x !== null),
      );
      playlists.push({
        id,
        name,
        createdAt:
          typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt)
            ? obj.createdAt
            : 0,
        updatedAt:
          typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
            ? obj.updatedAt
            : 0,
        items,
      });
    }

    return {
      version: 1,
      favorites,
      playlists,
    };
  } catch {
    return EMPTY_COLLECTIONS;
  }
}
