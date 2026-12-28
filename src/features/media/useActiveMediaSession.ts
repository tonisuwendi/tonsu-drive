import { useEffect, useState } from 'react';
import { AppState, NativeEventEmitter } from 'react-native';
import { dashboardDevice } from '../dashboard/native/dashboardDevice';
import { activeMedia, type MediaSnapshot } from './activeMedia';
// The React host shares one external discovery bridge across all roots.
let observers = 0;

export function useActiveMediaSession(enabled: boolean) {
  const [snapshot, setSnapshot] = useState<MediaSnapshot>({
    status: activeMedia ? 'loading' : 'unavailable',
  });
  const [receivedAt, setReceivedAt] = useState(0);
  const [clock, setClock] = useState(0);
  const [foreground, setForeground] = useState(
    AppState.currentState !== 'background' &&
      AppState.currentState !== 'inactive',
  );
  useEffect(() => {
    if (!enabled || !activeMedia) return;
    const bridge = activeMedia;
    let disposed = false;
    let observing = false;
    const events = new NativeEventEmitter(bridge).addListener(
      'ActiveMediaChanged',
      (event: Object) => {
        const value = event as MediaSnapshot;
        if (disposed || !observing) return;
        setSnapshot(value);
        setReceivedAt(Date.now());
        setClock(Date.now());
      },
    );
    const update = (active: boolean) => {
      setForeground(active);
      if (active === observing) return;
      observing = active;
      if (active) {
        if (++observers === 1) bridge.start();
        else bridge.refreshSessions();
      } else if (--observers === 0) {
        bridge.stop();
      }
    };
    const nativeVisibility = Boolean(dashboardDevice?.getVisualVisibility);
    update(
      nativeVisibility ||
        (AppState.currentState !== 'background' &&
          AppState.currentState !== 'inactive'),
    );
    const appState = nativeVisibility
      ? undefined
      : AppState.addEventListener('change', state =>
          update(state === 'active'),
        );
    return () => {
      disposed = true;
      events.remove();
      appState?.remove();
      if (observing && --observers === 0) bridge.stop();
      setSnapshot({ status: 'loading' });
    };
  }, [enabled]);
  useEffect(() => {
    if (!enabled || !foreground || snapshot.session?.playback !== 'playing')
      return;
    const interval = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [enabled, foreground, snapshot.session?.playback]);
  return { snapshot, elapsedMs: Math.max(0, clock - receivedAt) };
}
