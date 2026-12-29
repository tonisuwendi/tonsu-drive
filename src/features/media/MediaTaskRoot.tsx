import { useCallback, useEffect, useState } from 'react';
import { DeviceEventEmitter } from 'react-native';
import { dashboardDevice } from '../dashboard/native/dashboardDevice';
import { TonsuMusicScreen, type MusicTab } from '../music/TonsuMusicScreen';
import { TonsuVideoScreen } from '../video/TonsuVideoScreen';
import { playback, type VideoPlaybackRequest } from '../playback/playback';

type MediaRoute = {
  kind: 'music' | 'video';
  initialTab?: string | null;
  player?: boolean;
  autoSwitch?: boolean;
  currentEntryId?: string | null;
};

export function MediaTaskRoot({ route }: { route: MediaRoute }) {
  const [request, setRequest] = useState({ route, id: 0 });
  useEffect(() => {
    let routeGeneration = 0;
    const subscription = DeviceEventEmitter.addListener(
      'TonsuMediaRoute',
      (next: MediaRoute) => {
        if (next.kind !== route.kind) return;
        const generation = ++routeGeneration;
        const applyRoute = () =>
          setRequest(current => ({ route: next, id: current.id + 1 }));
        if (next.initialTab || next.player || next.currentEntryId) {
          applyRoute();
          return;
        }
        // The launcher sends a plain route. Recents resumes the existing task
        // without sending a route, so its screen and scroll position survive.
        playback
          .getState()
          .then(state => {
            if (generation !== routeGeneration || !state.current) return;
            const mode = state.requestedMode ?? state.mode;
            if ((mode === 'video') !== (next.kind === 'video')) applyRoute();
          })
          .catch(() => {});
      },
    );
    return () => {
      routeGeneration++;
      subscription.remove();
    };
  }, [route.kind]);

  const close = useCallback(() => dashboardDevice?.closeMediaTask?.(), []);
  const openMusic = useCallback(() => {
    dashboardDevice?.openMediaTask?.('music', 'nowPlaying', false, false, null);
  }, []);
  const watchVideo = useCallback(() => {
    dashboardDevice?.openMediaTask?.('video', null, true, true, null);
  }, []);
  const current = request.route;
  const playbackRequest: VideoPlaybackRequest | undefined =
    current.currentEntryId
      ? {
          currentEntryId: current.currentEntryId,
        }
      : undefined;

  return route.kind === 'music' ? (
    <TonsuMusicScreen
      key={request.id}
      initialTab={(current.initialTab ?? undefined) as MusicTab | undefined}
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
