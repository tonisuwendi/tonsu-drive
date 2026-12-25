import { useEffect, useMemo, useRef, useState } from 'react';
import {
  mediaLibrary,
  type MediaEntry,
  type ResolvedCollectionEntry,
} from '../media-library/mediaLibrary';
import { trackIdentityKey, type SavedTrackSnapshot } from './collectionsModel';

export interface ResolvedCollectionTrack {
  snapshot: SavedTrackSnapshot;
  status: 'available' | 'offline' | 'missing';
  entry: MediaEntry | null;
}

export function useResolvedCollectionTracks(
  items: readonly SavedTrackSnapshot[],
  libraryRevision: number,
): { tracks: ResolvedCollectionTrack[]; resolving: boolean } {
  const [resolvedMap, setResolvedMap] = useState<
    Map<string, ResolvedCollectionEntry>
  >(() => new Map());
  const [resolving, setResolving] = useState(false);
  const versionRef = useRef(0);

  const signature = useMemo(
    () =>
      items
        .map(item => trackIdentityKey(item.mediaId, item.sourceId))
        .join('|'),
    [items],
  );

  useEffect(() => {
    const resolver = mediaLibrary?.native.resolveEntries;
    if (!resolver || items.length === 0) {
      setResolvedMap(new Map());
      setResolving(false);
      return;
    }

    const version = ++versionRef.current;
    setResolving(true);
    const refs = items.map(item => ({
      mediaId: item.mediaId,
      sourceId: item.sourceId,
    }));

    resolver(refs)
      .then(results => {
        if (version !== versionRef.current) return;
        const map = new Map<string, ResolvedCollectionEntry>();
        for (const item of results) {
          map.set(trackIdentityKey(item.mediaId, item.sourceId), item);
        }
        setResolvedMap(map);
      })
      .catch(() => {
        // Retain prior availability snapshot if resolution fails transiently
      })
      .finally(() => {
        if (version === versionRef.current) setResolving(false);
      });
  }, [items, libraryRevision, signature]);

  const tracks = useMemo<ResolvedCollectionTrack[]>(() => {
    const hasNativeResolver = Boolean(mediaLibrary?.native.resolveEntries);
    return items.map(snapshot => {
      const key = trackIdentityKey(snapshot.mediaId, snapshot.sourceId);
      const resolved = resolvedMap.get(key);
      if (resolved) {
        return {
          snapshot,
          status: resolved.status,
          entry: resolved.entry,
        };
      }
      // If running without native resolver (e.g. tests without mock), treat as available
      return {
        snapshot,
        status:
          hasNativeResolver && resolving
            ? 'available'
            : hasNativeResolver
            ? 'missing'
            : 'available',
        entry: null,
      };
    });
  }, [items, resolvedMap, resolving]);

  return { tracks, resolving };
}
