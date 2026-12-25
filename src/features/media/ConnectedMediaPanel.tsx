import { useState, type ComponentProps } from 'react';
import { Platform } from 'react-native';
import {
  MediaPanel,
  type MediaSession,
} from '../dashboard/components/MediaPanel';
import { activeMedia } from './activeMedia';
import { DashboardQueuePopup } from './DashboardQueuePopup';
import { useUnifiedMedia } from './useUnifiedMedia';

type Props = Omit<ComponentProps<typeof MediaPanel>, 'session'> & {
  enabled: boolean;
  preview?: MediaSession;
};

export function ConnectedMediaPanel({
  enabled,
  preview,
  onOpenMusic,
  ...props
}: Props) {
  const unified = useUnifiedMedia({
    enabled,
    onOpenTonsuMusic: onOpenMusic,
  });
  const [queueOpen, setQueueOpen] = useState(false);

  const active = unified.session;
  const session: MediaSession | undefined = active
    ? {
        id: active.id,
        origin: active.origin,
        sourceName: active.sourceName,
        sourceIconUri: active.sourceIconUri,
        mediaId: active.mediaId,
        mediaSourceId: active.mediaSourceId,
        mediaKind: active.mediaKind,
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
      <DashboardQueuePopup
        visible={queueOpen}
        session={active}
        onSelectEntry={unified.selectQueueEntry}
        onClose={() => setQueueOpen(false)}
      />
    </>
  );
}
