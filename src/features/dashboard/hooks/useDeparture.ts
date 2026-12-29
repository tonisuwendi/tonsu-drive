import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { AccessibilityInfo, Animated, AppState, Easing } from 'react-native';
import type { ThemeMode } from '../../../design-system/themes';
import type { SceneState } from '../state/sceneMachine';

export const departureDuration = 2500;
type Layer = 'lake' | 'asphalt' | 'rush' | 'road';

export function useDeparture(
  phase: SceneState['phase'],
  mode: ThemeMode,
  revealing: boolean,
  onComplete: () => void,
  visible?: boolean,
  forceDashboardAnimations = false,
) {
  const transitioning = phase === 'transitioning';
  const progress = useRef(
    new Animated.Value(phase === 'driving' ? departureDuration : 0),
  ).current;
  const [appActive, setActive] = useState(
    AppState.currentState !== 'background' &&
      AppState.currentState !== 'inactive',
  );
  const active = visible ?? appActive;
  const loaded = useRef(new Set<Layer>()).current;
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>(
    'loading',
  );
  // A theme change or replay mounts new textures. The previous load
  // notifications no longer describe the images that will be displayed.
  useLayoutEffect(() => {
    loaded.clear();
    setStatus('loading');
  }, [loaded, mode, revealing]);

  const [systemReduced, setSystemReduced] = useState(false);
  const reduced = systemReduced && !forceDashboardAnimations;
  const initialMode = useRef<ThemeMode | null>(null);
  const completed = useRef(false);
  const onLoad = useCallback(
    (layer: Layer) => {
      loaded.add(layer);
      if (loaded.size === 4) setStatus('ready');
    },
    [loaded],
  );
  const onError = useCallback(() => setStatus('failed'), []);
  useLayoutEffect(() => {
    if (phase === 'showroom') {
      completed.current = false;
      initialMode.current = null;
      progress.setValue(0);
    }
  }, [phase, progress]);
  const finish = useCallback(() => {
    if (completed.current) return;
    completed.current = true;
    progress.setValue(departureDuration);
    onComplete();
  }, [onComplete, progress]);

  useEffect(() => {
    if (visible !== undefined) return;
    const state = AppState.addEventListener('change', next =>
      setActive(next === 'active'),
    );
    return () => state.remove();
  }, [visible]);

  useEffect(() => {
    if (phase === 'driving') return;
    let pending = true;
    const preference = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      enabled => {
        pending = false;
        setSystemReduced(enabled);
      },
    );
    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => {
        if (pending) setSystemReduced(enabled);
      })
      .catch(() => {
        /* The preference is optional on older hosts. */
      });
    return () => {
      pending = false;
      preference.remove();
    };
  }, [phase]);

  useEffect(() => {
    if (!transitioning || completed.current) return;
    initialMode.current ??= mode;
    // A new theme needs different textures. Commit directly to its driving
    // view instead of letting the two sets of textures appear out of sync.
    if (
      !active ||
      status === 'failed' ||
      reduced ||
      initialMode.current !== mode
    ) {
      finish();
      return;
    }
    if (status === 'loading') {
      const timeout = setTimeout(finish, 1500);
      return () => clearTimeout(timeout);
    }
    const animation = Animated.timing(progress, {
      toValue: departureDuration,
      duration: departureDuration,
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    });
    let disposed = false;
    animation.start(() => {
      if (!disposed) finish();
    });
    return () => {
      disposed = true;
      animation.stop();
    };
  }, [transitioning, mode, active, status, reduced, finish, progress]);

  return { progress, active, reduced, onLoad, onError };
}

export type Departure = ReturnType<typeof useDeparture>;
