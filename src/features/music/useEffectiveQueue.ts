import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playback, type QueueEntry } from '../playback/playback';

export interface EffectiveQueueRow {
  entry: QueueEntry;
  effectiveIndex: number;
}

export function useEffectiveQueue(
  enabled: boolean,
  queueRevision: number,
  queueSize: number,
  shuffle: boolean,
  currentEntryId: string | null | undefined,
  effectiveIndexFromState: number,
) {
  const [entries, setEntries] = useState<QueueEntry[]>([]);
  const [loadedKey, setLoadedKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();

  const key = `${queueRevision}:${shuffle ? 1 : 0}:${queueSize}`;
  const sessionRef = useRef({ key: '', offset: 0, pending: false });

  const loadMore = useCallback(async () => {
    const current = sessionRef.current;
    if (
      !enabled ||
      current.key !== key ||
      current.pending ||
      current.offset >= queueSize
    ) {
      return;
    }
    current.pending = true;
    setLoading(true);
    try {
      const page = await playback.getQueue(current.offset, true);
      if (sessionRef.current !== current || current.key !== key) return;
      if (page.revision !== queueRevision) return;
      current.offset += page.entries.length;
      setEntries(prev => [...prev, ...page.entries]);
      setLoadedKey(key);
      setError(undefined);
    } catch {
      if (sessionRef.current === current && current.key === key) {
        setError('Unable to load the playback queue.');
      }
    } finally {
      current.pending = false;
      if (sessionRef.current === current) setLoading(false);
    }
  }, [enabled, key, queueRevision, queueSize]);

  useEffect(() => {
    if (!enabled || queueSize === 0) {
      sessionRef.current = { key: '', offset: 0, pending: false };
      setEntries([]);
      setLoadedKey(key);
      setLoading(false);
      setError(undefined);
      return;
    }

    const next = { key, offset: 0, pending: false };
    sessionRef.current = next;
    setEntries([]);
    setError(undefined);
    loadMore();
    return () => {
      next.key = '';
    };
  }, [enabled, key, loadMore, queueSize]);

  const effectiveEntries = useMemo(
    () => (loadedKey === key ? entries : []),
    [entries, key, loadedKey],
  );

  // Locate current item in effective order (falling back to entryId match if needed)
  const resolvedCurrentEffectiveIndex = useMemo(() => {
    if (effectiveIndexFromState >= 0) return effectiveIndexFromState;
    if (!currentEntryId) return -1;
    return effectiveEntries.findIndex(item => item.entryId === currentEntryId);
  }, [currentEntryId, effectiveEntries, effectiveIndexFromState]);

  const upcoming = useMemo<EffectiveQueueRow[]>(() => {
    if (resolvedCurrentEffectiveIndex < 0) {
      return effectiveEntries.map((entry, idx) => ({
        entry,
        effectiveIndex: idx,
      }));
    }
    const rows: EffectiveQueueRow[] = [];
    for (
      let i = resolvedCurrentEffectiveIndex + 1;
      i < effectiveEntries.length;
      i++
    ) {
      rows.push({ entry: effectiveEntries[i], effectiveIndex: i });
    }
    return rows;
  }, [effectiveEntries, resolvedCurrentEffectiveIndex]);

  const hasMore = enabled && entries.length < queueSize;

  return {
    entries: effectiveEntries,
    upcoming,
    currentEffectiveIndex: resolvedCurrentEffectiveIndex,
    loading: enabled && loading && effectiveEntries.length === 0,
    loadingMore: enabled && loading && effectiveEntries.length > 0,
    hasMore,
    error,
    loadMore,
  };
}
