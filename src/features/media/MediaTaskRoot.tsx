import { useCallback, useEffect, useState } from 'react';
import { DeviceEventEmitter } from 'react-native';
import { dashboardDevice } from '../dashboard/native/dashboardDevice';
import { TonsuMusicScreen, type MusicTab } from '../music/TonsuMusicScreen';
import { TonsuVideoScreen } from '../video/TonsuVideoScreen';
import type { VideoPlaybackRequest } from '../playback/playback';

type MediaRoute = {
  kind: 'music' | 'video';
  initialTab?: string | null;
  player?: boolean;
  autoSwitch?: boolean;
  currentEntryId?: string | null;
  selectedEntryId?: string | null;
};

export function MediaTaskRoot({ route }: { route: MediaRoute }) {
  const [request, setRequest] = useState({ route, id: 0 });
  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener(
      'TonsuMediaRoute',
      (next: MediaRoute) => {
        if (next.kind !== route.kind) return;
        if (next.initialTab || next.player || next.currentEntryId) {
          setRequest(current => ({ route: next, id: current.id + 1 }));
        }
      },
    );
    return () => subscription.remove();
  }, [route.kind]);

  const close = useCallback(() => dashboardDevice?.closeMediaTask?.(), []);
  const openMusic = useCallback(() => {
    dashboardDevice?.openMediaTask?.(
      'music',
      'nowPlaying',
      false,
      false,
      null,
      null,
    );
  }, []);
  const watchVideo = useCallback(() => {
    dashboardDevice?.openMediaTask?.('video', null, true, true, null, null);
  }, []);
  const current = request.route;
  const playbackRequest: VideoPlaybackRequest | undefined =
    current.currentEntryId
      ? {
          currentEntryId: current.currentEntryId,
          selectedEntryId: current.selectedEntryId ?? undefined,
        }
      : undefined;

  return route.kind === 'music' ? (
    <TonsuMusicScreen
      key={request.id}
      initialTab={current.initialTab as MusicTab | undefined}
      onClose={close}
      onWatchVideo={watchVideo}
    />
  ) : (
    <TonsuVideoScreen
      key={request.id}
      initialPlayerOpen={current.player}
      autoSwitchToVideo={current.autoSwitch}
      playbackRequest={playbackRequest}
      onClose={close}
      onOpenMusicNowPlaying={openMusic}
    />
  );
}
