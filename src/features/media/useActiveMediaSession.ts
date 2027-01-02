import { useEffect, useState } from 'react';
import { AppState, NativeEventEmitter } from 'react-native';
import { dashboardDevice } from '../dashboard/native/dashboardDevice';
import { activeMedia, type MediaSnapshot } from './activeMedia';

// Overlapping dashboard roots share one native discovery and one JS event subscription.
const observers = new Set<(snapshot: MediaSnapshot) => void>();
let events: { remove(): void } | undefined;

function subscribe(observer: (snapshot: MediaSnapshot) => void) {
  if (!activeMedia) return () => {};
  const bridge = activeMedia;
  observers.add(observer);
  if (observers.size === 1) {
    events = new NativeEventEmitter(bridge).addListener(
      'ActiveMediaChanged',
      (value: Object) =>
        observers.forEach(notify => notify(value as MediaSnapshot)),
    );
    bridge.start();
  } else {
    bridge.refreshSessions();
  }
  return () => {
    if (!observers.delete(observer) || observers.size > 0) return;
    events?.remove();
    events = undefined;
    bridge.stop();
  };
}

function isAppInForeground() {
  return (
    AppState.currentState !== 'background' &&
    AppState.currentState !== 'inactive'
  );
}

export function useActiveMediaSession(enabled: boolean) {
  const [snapshot, setSnapshot] = useState<MediaSnapshot>({
    status: activeMedia ? 'loading' : 'unavailable',
  });
  const [receivedAt, setReceivedAt] = useState(0);
  const [clock, setClock] = useState(0);
  const [foreground, setForeground] = useState(isAppInForeground);

  useEffect(() => {
    if (!enabled || !activeMedia) return;
    let unsubscribe: (() => void) | undefined;
    const update = (active: boolean) => {
      setForeground(active);
      if (active && !unsubscribe) {
        unsubscribe = subscribe(value => {
          const now = Date.now();
          setSnapshot(value);
          setReceivedAt(now);
          setClock(now);
        });
      } else if (!active && unsubscribe) {
        unsubscribe();
        unsubscribe = undefined;
        setSnapshot({ status: 'loading' });
      }
    };
    const nativeVisibility = Boolean(dashboardDevice?.getVisualVisibility);
    update(nativeVisibility || isAppInForeground());
    const appState = nativeVisibility
      ? undefined
      : AppState.addEventListener('change', state =>
          update(state === 'active'),
        );

    return () => {
      unsubscribe?.();
      appState?.remove();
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
