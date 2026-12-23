import { useState, useEffect, useRef, type ComponentProps } from 'react';
import { MediaPanel } from '../dashboard/components/MediaPanel';
import {
  activeMedia,
  playbackPosition,
  type TransportAction,
} from './activeMedia';
import { useActiveMediaSession } from './useActiveMediaSession';
type Props = Omit<ComponentProps<typeof MediaPanel>, 'session'> & {
  enabled: boolean;
  preview?: ComponentProps<typeof MediaPanel>['session'];
};
export function ConnectedMediaPanel({ enabled, preview, ...props }: Props) {
  const { snapshot, elapsedMs } = useActiveMediaSession(enabled);
  const [error, setError] = useState<string>();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    setError(undefined);
  }, [snapshot.status, snapshot.session?.id]);
  const native = snapshot.session;
  const send = (action: TransportAction) => async () => {
    const success = await activeMedia
      ?.transport(native!.id, action)
      .catch(() => false);
    if (mounted.current)
      setError(success ? undefined : 'Playback control is unavailable.');
    activeMedia?.refreshSessions();
  };
  const toggle = native?.playback === 'playing' ? 'pause' : 'play';
  const session =
    snapshot.status === 'ready' && native
      ? {
          title: native.title?.trim() || undefined,
          artist: native.artist?.trim() || native.sourceLabel,
          artworkUri: native.artworkUri,
          playing: native.playback === 'playing',
          elapsedSeconds: playbackPosition(native, elapsedMs),
          durationSeconds:
            native.duration > 0 ? native.duration / 1000 : undefined,
          previous: native.actions.includes('previous')
            ? send('previous')
            : undefined,
          next: native.actions.includes('next') ? send('next') : undefined,
          togglePlayback: native.actions.includes(toggle)
            ? send(toggle)
            : undefined,
        }
      : activeMedia
      ? undefined
      : preview;
  const permission = !session && snapshot.status === 'permission-required';
  const message =
    error ||
    (permission
      ? 'Allow notification access to show and control your music.'
      : !session && snapshot.status === 'loading'
      ? 'Connecting to media…'
      : !session && snapshot.status === 'unavailable' && activeMedia
      ? 'Media access is disconnected. Check notification access.'
      : undefined);
  return (
    <MediaPanel
      {...props}
      session={session}
      statusMessage={message}
      accessRequired={permission}
      onEnableMediaAccess={
        !session &&
        activeMedia &&
        (permission || snapshot.status === 'unavailable')
          ? async () => {
              const opened = await activeMedia
                ?.openAccessSettings()
                .catch(() => false);
              if (!opened && mounted.current)
                setError('Unable to open media access settings.');
            }
          : undefined
      }
    />
  );
}
