import { useCallback, useState, type ComponentProps } from 'react';
import { Platform } from 'react-native';
import {
  MediaPanel,
  type MediaSession,
} from '../dashboard/components/MediaPanel';
import { PlaybackSkipNotice } from '../playback/PlaybackSkipNotice';
import type { VideoPlaybackRequest } from '../playback/playback';
import { activeMedia } from './activeMedia';
import { DashboardQueuePopup } from './DashboardQueuePopup';
import { useUnifiedMedia } from './useUnifiedMedia';

type Props = Omit<ComponentProps<typeof MediaPanel>, 'session'> & {
  enabled: boolean;
  preview?: MediaSession;
  onOpenMusicNowPlaying?: () => void;
  onOpenVideo?: (request?: VideoPlaybackRequest) => void;
};

export function ConnectedMediaPanel({
  enabled,
  preview,
  onOpenMusic,
  onOpenMusicNowPlaying = onOpenMusic,
  onOpenVideo,
  ...props
}: Props) {
  const unified = useUnifiedMedia({
    enabled,
    onOpenTonsuMusic: onOpenMusicNowPlaying,
    onOpenTonsuVideo: onOpenVideo,
  });
  const [queueOpen, setQueueOpen] = useState(false);
  const closeQueue = useCallback(() => setQueueOpen(false), []);
  const { selectQueueEntry } = unified;
  const selectEntry = useCallback(
    (entryId: string, showVideo: boolean) => {
      if (showVideo) closeQueue();
      selectQueueEntry?.(entryId, showVideo);
    },
    [closeQueue, selectQueueEntry],
  );

  const active = unified.session;
  const session: MediaSession | undefined = active
    ? {
        id: active.id,
        origin: active.origin,
        sourceName: active.sourceName,
        builtInAppId: active.builtInAppId,
        sourceIconUri: active.sourceIconUri,
        mediaId: active.mediaId,
        mediaSourceId: active.mediaSourceId,
        togglePauses:
          active.builtInAppId === 'tonsu-video'
            ? active.togglePauses
            : undefined,
        title: active.title,
        artist: active.artist,
        artworkUri: active.artworkUri,
        artworkPalette: active.artworkPalette,
        playing: active.playing,
        buffering: active.buffering,
        unavailable: active.status === 'unavailable',
        positionMs: active.positionMs,
        durationMs: active.durationMs,
        canSeek: active.canSeek,
        shuffle: active.shuffle,
        canShuffle: active.canShuffle,
        canViewQueue: active.canViewQueue,
        previous: unified.previous,
        togglePlayback: unified.togglePlayback,
        next: unified.next,
        seek: unified.seek,
        toggleShuffle: unified.toggleShuffle,
        openQueue: active.canViewQueue ? () => setQueueOpen(true) : undefined,
        openApp: unified.openActiveApp,
      }
    : activeMedia || Platform.OS === 'android'
    ? undefined
    : preview;

  const accessRequired =
    !session && unified.externalStatus === 'permission-required';

  const statusMessage =
    unified.commandError ??
    active?.statusMessage ??
    (!session && unified.externalStatus === 'unavailable'
      ? 'External media access disconnected.'
      : undefined);

  return (
    <>
      <MediaPanel
        {...props}
        session={session}
        onOpenMusic={onOpenMusic}
        statusMessage={statusMessage}
        accessRequired={accessRequired}
        onEnableMediaAccess={unified.enableExternalAccess}
      />
      <PlaybackSkipNotice
        notice={active?.skipNotice}
        visible={enabled && !queueOpen}
        bottom={12}
      />
      <DashboardQueuePopup
        visible={queueOpen}
        session={active}
        onSelectEntry={selectQueueEntry ? selectEntry : undefined}
        onClose={closeQueue}
      />
    </>
  );
}
