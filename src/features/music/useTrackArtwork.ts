import { useEffect, useState } from 'react';
import {
  mediaLibrary,
  type ResolvedArtwork,
} from '../media-library/mediaLibrary';

const MAX_CACHE_ENTRIES = 160;
const artworkCache = new Map<string, ResolvedArtwork>();
const inFlight = new Map<string, Promise<ResolvedArtwork>>();

function cacheKey(
  mediaId: string,
  sourceId: string | null | undefined,
  maxSize: number,
  includePalette: boolean,
) {
  const bucket = maxSize <= 240 ? 240 : maxSize <= 540 ? 512 : 640;
  return `${mediaId}|${sourceId ?? ''}|${bucket}|${includePalette ? 'p' : 'n'}`;
}

function writeCache(key: string, value: ResolvedArtwork) {
  if (artworkCache.has(key)) {
    artworkCache.delete(key);
  } else if (artworkCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = artworkCache.keys().next().value;
    if (oldest !== undefined) artworkCache.delete(oldest);
  }
  artworkCache.set(key, value);
}

export function clearArtworkMemoryCache() {
  artworkCache.clear();
  inFlight.clear();
}

export function resolveTrackArtwork(
  mediaId: string,
  sourceId: string | null | undefined,
  maxSize: number,
  includePalette: boolean,
): Promise<ResolvedArtwork> {
  const key = cacheKey(mediaId, sourceId, maxSize, includePalette);
  const cached = artworkCache.get(key);
  if (cached) return Promise.resolve(cached);

  const pending = inFlight.get(key);
  if (pending) return pending;

  const resolver = mediaLibrary?.native.resolveArtwork;
  if (!resolver) {
    const empty: ResolvedArtwork = { uri: null, palette: null };
    return Promise.resolve(empty);
  }

  const request = resolver(mediaId, sourceId ?? null, maxSize, includePalette)
    .then(result => {
      const normalized: ResolvedArtwork = {
        uri: result?.uri ?? null,
        palette: result?.palette ?? null,
      };
      writeCache(key, normalized);
      return normalized;
    })
    .catch((): ResolvedArtwork => ({ uri: null, palette: null }))
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, request);
  return request;
}

export function useTrackArtwork(
  mediaId: string | null | undefined,
  sourceId: string | null | undefined,
  options?: { maxSize?: number; includePalette?: boolean },
): { artwork: ResolvedArtwork | null; loading: boolean } {
  const maxSize = options?.maxSize ?? 160;
  const includePalette = options?.includePalette ?? false;
  const key = mediaId
    ? cacheKey(mediaId, sourceId, maxSize, includePalette)
    : null;

  const [state, setState] = useState<{
    key: string | null;
    result: ResolvedArtwork | null;
  }>(() => ({
    key,
    result: key ? artworkCache.get(key) ?? null : null,
  }));

  useEffect(() => {
    if (!mediaId || !key) {
      setState({ key: null, result: null });
      return;
    }

    const cached = artworkCache.get(key);
    if (cached) {
      setState({ key, result: cached });
      return;
    }

    let cancelled = false;
    resolveTrackArtwork(mediaId, sourceId, maxSize, includePalette).then(
      result => {
        if (!cancelled) {
          setState({ key, result });
        }
      },
    );

    return () => {
      cancelled = true;
    };
  }, [includePalette, key, maxSize, mediaId, sourceId]);

  if (!key) return { artwork: null, loading: false };
  if (state.key === key) return { artwork: state.result, loading: false };
  const immediate = artworkCache.get(key);
  if (immediate) return { artwork: immediate, loading: false };
  return { artwork: null, loading: true };
}
