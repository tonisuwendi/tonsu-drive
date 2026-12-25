import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { playback, type PlaybackState } from './playback';

export function usePlaybackState(enabled = true) {
  const [state, setState] = useState<PlaybackState>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let version = 0;
    async function refresh() {
      const request = ++version;
      try {
        const snapshot = await playback.getState();
        if (active && version === request) {
          setState(snapshot);
          setError(undefined);
        }
      } catch {
        if (active && version === request) {
          setState(undefined);
          setError('Unable to connect to playback.');
        }
      }
    }

    const listener = playback.subscribe(event => {
      version++;
      if ('disconnected' in event) {
        setState(undefined);
        setError('Playback disconnected. Reopen the test to reconnect.');
      } else {
        setState(event);
        setError(undefined);
      }
    });
    const app = AppState.addEventListener('change', next => {
      if (next === 'active') refresh();
    });
    refresh();
    return () => {
      active = false;
      listener?.remove();
      app?.remove();
    };
  }, [enabled]);

  return {
    state: enabled ? state : undefined,
    error: enabled ? error : undefined,
  };
}
