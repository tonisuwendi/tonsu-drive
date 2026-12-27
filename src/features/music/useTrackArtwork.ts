import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import {
  mediaLibrary,
  type ResolvedArtwork,
} from '../media-library/mediaLibrary';

const emptyArtwork: ResolvedArtwork = { uri: null, palette: null };
const pending = new Map<string, ArtworkJob>();
const waiting: ArtworkJob[] = [];
let active = 0;

type ArtworkJob = {
  key: string;
  run: () => Promise<ResolvedArtwork>;
  listeners: Set<(result: ResolvedArtwork) => void>;
  started: boolean;
};

let revision = 0;
const observers = new Set<() => void>();
let stopObserving: (() => void) | undefined;

function invalidateArtwork() {
  revision++;
  observers.forEach(listener => listener());
}

function observeArtwork(listener: () => void) {
  observers.add(listener);
  if (!stopObserving) {
    const library = mediaLibrary?.subscribe(event => {
      if (event.type === 'storage' || event.type === 'catalog')
        invalidateArtwork();
    });
    const app = AppState.addEventListener('change', next => {
      if (next === 'active') invalidateArtwork();
    });
    stopObserving = () => {
      library?.remove?.();
      app?.remove();
    };
  }
  return () => {
    observers.delete(listener);
    if (observers.size === 0) {
      stopObserving?.();
      stopObserving = undefined;
    }
  };
}

const artworkRevision = () => revision;

function drain() {
  while (active < 2 && waiting.length) {
    const job = waiting.pop()!;
    job.started = true;
    active++;
    job
      .run()
      .catch(() => emptyArtwork)
      .then(result => job.listeners.forEach(listener => listener(result)))
      .finally(() => {
        pending.delete(job.key);
        active--;
        drain();
      });
  }
}

function loadArtwork(
  key: string,
  run: ArtworkJob['run'],
  listener: (result: ResolvedArtwork) => void,
) {
  let job = pending.get(key);
  if (!job) {
    job = { key, run, listeners: new Set(), started: false };
    pending.set(key, job);
    waiting.push(job);
  }
  const request = job;
  request.listeners.add(listener);
  drain();
  return () => {
    request.listeners.delete(listener);
    if (request.started || request.listeners.size) return;
    waiting.splice(waiting.indexOf(request), 1);
    pending.delete(key);
  };
}

export function useTrackArtwork(
  mediaId: string | null | undefined,
  sourceId: string | null | undefined,
  options?: { maxSize?: number; includePalette?: boolean; enabled?: boolean },
): { artwork: ResolvedArtwork | null; loading: boolean } {
  const maxSize = options?.maxSize ?? 160;
  const bucket = maxSize <= 240 ? 240 : maxSize <= 540 ? 512 : 640;
  const includePalette = options?.includePalette ?? false;
  const enabled = options?.enabled ?? true;
  const version = useSyncExternalStore(observeArtwork, artworkRevision);
  const key = mediaId
    ? JSON.stringify([
        mediaId,
        sourceId ?? null,
        bucket,
        includePalette,
        version,
      ])
    : null;
  const [state, setState] = useState<{
    key: string;
    result: ResolvedArtwork;
  }>();

  useEffect(() => {
    const resolver = mediaLibrary?.native.resolveArtwork;
    if (!enabled || !mediaId || !key || !resolver || state?.key === key) return;

    return loadArtwork(
      key,
      () => resolver(mediaId, sourceId ?? null, bucket, includePalette),
      result => setState({ key, result }),
    );
  }, [bucket, enabled, includePalette, key, mediaId, sourceId, state?.key]);

  const artwork = key && state?.key === key ? state.result : null;
  return { artwork, loading: !!key && enabled && !artwork };
}
