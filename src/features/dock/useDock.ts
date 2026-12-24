import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { discoverApps, launcher } from './applications';
import { defaultDock, type AppIdentity, type InstalledApp } from './model';
import { encodePreferences, readPreferences } from './preferences';

export function useDock(ready: boolean) {
  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [pins, setPins] = useState<AppIdentity[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const queue = useRef(Promise.resolve());
  const mounted = useRef(true);
  const enqueue = useCallback((operation: () => Promise<void>) => {
    queue.current = queue.current.then(async () => {
      if (!mounted.current) return;
      setBusy(true);
      try {
        await operation();
        if (mounted.current) setError(undefined);
      } catch (e) {
        if (mounted.current)
          setError(e instanceof Error ? e.message : 'Unable to update dock');
      } finally {
        if (mounted.current) setBusy(false);
      }
    });
  }, []);
  const refresh = useCallback(
    () =>
      enqueue(async () => {
        const discovered = await discoverApps();
        if (!launcher) return;
        let saved = await readPreferences(launcher);
        if (saved === null) {
          saved = defaultDock(discovered);
          await launcher.writePreferences(encodePreferences(saved));
        }
        if (mounted.current) {
          setApps(discovered);
          setPins(saved);
          setLoaded(true);
        }
      }),
    [enqueue],
  );
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (!ready) return;
    refresh();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, [ready, refresh]);
  const update = (change: (current: AppIdentity[]) => AppIdentity[]) =>
    enqueue(async () => {
      if (!launcher)
        throw new Error('Android application service is unavailable');
      const saved = await readPreferences(launcher);
      if (saved === null) throw new Error('Load dock configuration first');
      const next = change(saved);
      await launcher.writePreferences(encodePreferences(next));
      if (mounted.current) setPins(next);
    });
  const restore = () =>
    enqueue(async () => {
      const discovered = await discoverApps();
      if (!launcher) return;
      const next = defaultDock(discovered);
      await launcher.writePreferences(encodePreferences(next));
      if (mounted.current) {
        setApps(discovered);
        setPins(next);
        setLoaded(true);
      }
    });
  return { apps, pins, loaded, error, busy, refresh, update, restore };
}
