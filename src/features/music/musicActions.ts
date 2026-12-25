import {
  mediaLibrary,
  type MediaEntry,
  type MediaQuery,
} from '../media-library/mediaLibrary';
import {
  maxPlaybackQueue,
  playback,
  playbackRef,
  type PlaybackMediaRef,
} from '../playback/playback';

export type CollectionScope = Omit<MediaQuery, 'offset' | 'limit'>;

export async function collectScopeRefs(
  scope: CollectionScope,
): Promise<PlaybackMediaRef[]> {
  if (!mediaLibrary) {
    throw new Error('Media library is unavailable.');
  }
  const refs: PlaybackMediaRef[] = [];
  while (refs.length < maxPlaybackQueue) {
    const page = await mediaLibrary.native.getMedia({
      ...scope,
      offset: refs.length,
      limit: 100,
    });
    for (const item of page) {
      refs.push(playbackRef(item));
    }
    if (page.length < 100) break;
  }
  return refs;
}

export async function playCollectionScope(
  scope: CollectionScope,
  options?: {
    selected?: MediaEntry;
    shuffle?: boolean;
  },
): Promise<boolean> {
  const refs = await collectScopeRefs(scope);
  const selectedRef = options?.selected
    ? playbackRef(options.selected)
    : undefined;

  if (refs.length === 0) {
    if (selectedRef) {
      return playback.playEntry(selectedRef);
    }
    return false;
  }

  if (options?.shuffle === true) {
    await playback.setShuffle(true);
    const startIndex = Math.floor(Math.random() * refs.length);
    return playback.playQueue(refs, startIndex);
  }

  if (options?.shuffle === false) {
    await playback.setShuffle(false);
    return playback.playQueue(refs, 0);
  }

  if (selectedRef) {
    const matchIndex = refs.findIndex(
      ref =>
        ref.mediaId === selectedRef.mediaId &&
        ref.sourceId === selectedRef.sourceId,
    );
    if (matchIndex >= 0) {
      return playback.playQueue(refs, matchIndex);
    }
    const bounded = [selectedRef, ...refs.slice(0, maxPlaybackQueue - 1)];
    return playback.playQueue(bounded, 0);
  }

  return playback.playQueue(refs, 0);
}
