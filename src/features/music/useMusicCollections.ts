import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { mediaLibrary } from '../media-library/mediaLibrary';
import {
  addTracksToPlaylistRecord,
  addTrackToPlaylistRecord,
  createPlaylistRecord,
  decodeCollections,
  deletePlaylistRecord,
  EMPTY_COLLECTIONS,
  encodeCollections,
  removeTrackFromPlaylistRecord,
  renamePlaylistRecord,
  reorderPlaylistItems,
  toggleFavoriteTrack,
  trackIdentityKey,
  type CollectionsState,
  type PlaylistRecord,
  type SavedTrackSnapshot,
} from './collectionsModel';

export function useMusicCollections() {
  const [state, setState] = useState<CollectionsState>(EMPTY_COLLECTIONS);
  const [hydrated, setHydrated] = useState(false);
  const [storageError, setStorageError] = useState<string>();

  const stateRef = useRef(state);
  stateRef.current = state;
  const mountedRef = useRef(true);
  const writeChainRef = useRef<Promise<void>>(Promise.resolve());

  const load = useCallback(async () => {
    const reader = mediaLibrary?.native.readCollections;
    if (!reader) {
      if (mountedRef.current) setHydrated(true);
      return;
    }
    try {
      const raw = await reader();
      if (!mountedRef.current) return;
      const decoded = decodeCollections(raw);
      stateRef.current = decoded;
      setState(decoded);
      setStorageError(undefined);
    } catch {
      if (!mountedRef.current) return;
      setStorageError('Unable to load saved favorites and playlists.');
    } finally {
      if (mountedRef.current) setHydrated(true);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    load();
    return () => {
      mountedRef.current = false;
    };
  }, [load]);

  const commit = useCallback(
    async (
      compute: (current: CollectionsState) => CollectionsState,
    ): Promise<boolean> => {
      let ok = true;
      const run = async () => {
        const previous = stateRef.current;
        const next = compute(previous);
        if (next === previous) return;
        const writer = mediaLibrary?.native.writeCollections;
        if (writer) {
          try {
            await writer(encodeCollections(next));
          } catch {
            ok = false;
            if (mountedRef.current) {
              setStorageError('Unable to save changes to storage.');
            }
            return;
          }
        }
        stateRef.current = next;
        if (mountedRef.current) {
          setState(next);
          setStorageError(undefined);
        }
      };

      const chained = writeChainRef.current.then(run, run);
      writeChainRef.current = chained;
      await chained;
      return ok;
    },
    [],
  );

  const favoriteKeys = useMemo(() => {
    const set = new Set<string>();
    for (const item of state.favorites) {
      set.add(trackIdentityKey(item.mediaId, item.sourceId));
    }
    return set;
  }, [state.favorites]);

  const isFavorited = useCallback(
    (mediaId?: string | null, sourceId?: string | null) => {
      if (!mediaId || !sourceId) return false;
      return favoriteKeys.has(trackIdentityKey(mediaId, sourceId));
    },
    [favoriteKeys],
  );

  const toggleFavorite = useCallback(
    async (
      track: SavedTrackSnapshot,
    ): Promise<{ ok: boolean; favorited: boolean }> => {
      let nextFav = false;
      const ok = await commit(current => {
        const res = toggleFavoriteTrack(current, track);
        nextFav = res.favorited;
        return res.state;
      });
      return { ok, favorited: nextFav };
    },
    [commit],
  );

  const createPlaylist = useCallback(
    async (name: string): Promise<PlaylistRecord | null> => {
      let created: PlaylistRecord | null = null;
      const ok = await commit(current => {
        const res = createPlaylistRecord(current, name);
        created = res.playlist;
        return res.state;
      });
      return ok ? created : null;
    },
    [commit],
  );

  const renamePlaylist = useCallback(
    async (playlistId: string, name: string): Promise<boolean> => {
      let changed = false;
      const ok = await commit(current => {
        const res = renamePlaylistRecord(current, playlistId, name);
        changed = res.updated;
        return res.state;
      });
      return ok && changed;
    },
    [commit],
  );

  const deletePlaylist = useCallback(
    async (playlistId: string): Promise<boolean> => {
      return commit(current => deletePlaylistRecord(current, playlistId));
    },
    [commit],
  );

  const addToPlaylist = useCallback(
    async (
      playlistId: string,
      track: SavedTrackSnapshot,
    ): Promise<'added' | 'duplicate' | 'missing' | 'error'> => {
      let outcome: 'added' | 'duplicate' | 'missing' = 'missing';
      const ok = await commit(current => {
        const res = addTrackToPlaylistRecord(current, playlistId, track);
        outcome = res.outcome;
        return res.state;
      });
      if (!ok) return 'error';
      return outcome;
    },
    [commit],
  );

  const addTracksToPlaylist = useCallback(
    async (
      playlistId: string,
      tracks: readonly SavedTrackSnapshot[],
    ): Promise<{
      ok: boolean;
      addedCount: number;
      duplicateCount: number;
      missing: boolean;
    }> => {
      let result = { addedCount: 0, duplicateCount: 0, missing: false };
      const ok = await commit(current => {
        const res = addTracksToPlaylistRecord(current, playlistId, tracks);
        result = {
          addedCount: res.addedCount,
          duplicateCount: res.duplicateCount,
          missing: res.missing,
        };
        return res.state;
      });
      return { ok, ...result };
    },
    [commit],
  );

  const removeFromPlaylist = useCallback(
    async (
      playlistId: string,
      mediaId: string,
      sourceId: string,
    ): Promise<boolean> => {
      return commit(current =>
        removeTrackFromPlaylistRecord(current, playlistId, mediaId, sourceId),
      );
    },
    [commit],
  );

  const reorderPlaylist = useCallback(
    async (
      playlistId: string,
      fromIndex: number,
      toIndex: number,
    ): Promise<boolean> => {
      return commit(current =>
        reorderPlaylistItems(current, playlistId, fromIndex, toIndex),
      );
    },
    [commit],
  );

  return {
    hydrated,
    favorites: state.favorites,
    playlists: state.playlists,
    storageError,
    isFavorited,
    toggleFavorite,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addToPlaylist,
    addTracksToPlaylist,
    removeFromPlaylist,
    reorderPlaylist,
    reload: load,
  };
}
