import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

export function useForegroundRefresh<T>(
  load: () => Promise<T> | undefined,
  enabled: boolean,
  intervalMs?: number,
  refreshKey?: number,
) {
  const [value, setValue] = useState<T>();
  useEffect(() => {
    if (!enabled) return;
    let active = false;
    let disposed = false;
    let request = 0;
    let timer: ReturnType<typeof setInterval> | undefined;
    function refresh() {
      const id = ++request;
      load()?.then(
        result => {
          if (!disposed && active && id === request) setValue(result);
        },
        () => {
          if (!disposed && active && id === request) setValue(undefined);
        },
      );
    }
    function setActive(next: boolean) {
      if (active === next) return;
      active = next;
      clearInterval(timer);
      if (!active) return;
      refresh();
      if (intervalMs) timer = setInterval(refresh, intervalMs);
    }
    const subscription = AppState.addEventListener('change', state =>
      setActive(state === 'active'),
    );
    setActive(
      AppState.currentState !== 'background' &&
        AppState.currentState !== 'inactive',
    );
    return () => {
      disposed = true;
      clearInterval(timer);
      subscription.remove();
    };
  }, [enabled, intervalMs, load, refreshKey]);
  return value;
}
