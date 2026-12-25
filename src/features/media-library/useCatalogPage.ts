import { useCallback, useEffect, useRef, useState } from 'react';
import {
  mediaLibrary,
  type MediaEntry,
  type MediaFolder,
  type MediaQuery,
} from './mediaLibrary';

const pageSize = 60;

export type CatalogRow =
  | { type: 'folder'; folder: MediaFolder }
  | { type: 'media'; media: MediaEntry };

export function useCatalogPage(
  query: Omit<MediaQuery, 'offset' | 'limit'>,
  revision: number,
  enabled: boolean,
) {
  const { source, folder, kind, sort, search } = query;
  const key = JSON.stringify([
    source,
    folder,
    kind,
    sort,
    search,
    revision,
    enabled,
  ]);
  const [rows, setRows] = useState<CatalogRow[]>([]);
  const [loadedKey, setLoadedKey] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const session = useRef({
    key: '',
    folders: 0,
    media: 0,
    moreFolders: false,
    moreMedia: false,
    pending: false,
  });

  const loadMore = useCallback(async () => {
    const native = mediaLibrary?.native;
    const current = session.current;
    if (
      !native ||
      !enabled ||
      current.key !== key ||
      current.pending ||
      (!current.moreFolders && !current.moreMedia)
    )
      return;
    current.pending = true;
    setLoading(true);
    setError(undefined);
    try {
      let batch: CatalogRow[];
      if (current.moreFolders && source !== undefined && folder !== undefined) {
        const result = await native.getFolders(
          source,
          folder,
          current.folders,
          pageSize,
        );
        const moreFolders = result.length === pageSize;
        batch = result.map(item => ({ type: 'folder', folder: item }));
        if (!moreFolders) {
          const entries = await native.getMedia({
            source,
            folder,
            kind,
            sort,
            search,
            offset: current.media,
            limit: pageSize,
          });
          current.media += entries.length;
          current.moreMedia = entries.length === pageSize;
          batch.push(
            ...entries.map(item => ({ type: 'media' as const, media: item })),
          );
        }
        current.folders += result.length;
        current.moreFolders = moreFolders;
      } else {
        const result = await native.getMedia({
          source,
          folder,
          kind,
          sort,
          search,
          offset: current.media,
          limit: pageSize,
        });
        current.media += result.length;
        current.moreMedia = result.length === pageSize;
        batch = result.map(item => ({ type: 'media', media: item }));
      }
      if (session.current !== current || current.key !== key) return;
      setRows(previous => [...previous, ...batch]);
      setLoadedKey(key);
    } catch (failure) {
      if (session.current === current) {
        setLoadedKey(key);
        setError(
          failure instanceof Error
            ? failure.message
            : 'Unable to load the catalog.',
        );
      }
    } finally {
      current.pending = false;
      if (session.current === current) setLoading(false);
    }
  }, [enabled, folder, key, kind, search, sort, source]);

  useEffect(() => {
    const current = {
      key,
      folders: 0,
      media: 0,
      pending: false,
      moreMedia: enabled,
      moreFolders:
        enabled && source !== undefined && folder !== undefined && !search,
    };
    session.current = current;
    setRows([]);
    setLoadedKey(undefined);
    setError(undefined);
    setLoading(enabled);
    if (enabled) loadMore();
    return () => {
      current.key = '';
    };
  }, [enabled, folder, key, loadMore, search, source]);

  return {
    rows: loadedKey === key ? rows : [],
    error: loadedKey === key ? error : undefined,
    loading: enabled && (loading || loadedKey !== key),
    loadMore,
  };
}
