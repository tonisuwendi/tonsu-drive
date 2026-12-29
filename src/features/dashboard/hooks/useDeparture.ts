import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AccessibilityInfo, Animated, AppState, Easing } from 'react-native';
import type { ThemeMode } from '../../../design-system/themes';
import type { SceneState } from '../state/sceneMachine';

import {
  departureAssets,
  type DepartureAsset,
  type DepartureTransition,
} from '../scene/vehicleProfile';

export function useDeparture(
  transition: DepartureTransition | undefined,
  vehicleId: string,
  phase: SceneState['phase'],
  mode: ThemeMode,
  revealing: boolean,
  onComplete: () => void,
  visible?: boolean,
  forceDashboardAnimations = false,
  dashboardReducedMotion = false,
) {
  const transitioning = phase === 'transitioning';
  const end = transition?.duration ?? 1;
  const progress = useRef(
    new Animated.Value(phase === 'driving' ? end : 0),
  ).current;
  const [appActive, setActive] = useState(
    AppState.currentState !== 'background' &&
      AppState.currentState !== 'inactive',
  );
  const active = visible ?? appActive;
  const [systemReduced, setSystemReduced] = useState(false);
  const reduced =
    (dashboardReducedMotion || systemReduced) && !forceDashboardAnimations;
  const hasStage =
    transition?.kind === 'rush-pan' &&
    !revealing &&
    !reduced &&
    (phase === 'showroom' || transitioning);
  // Keep the driving image ready across trips. The atlas and other stage
  // textures unmount in Driving and need fresh load events on return.
  const road = useMemo(
    () => ({
      vehicleId,
      mode,
      revealing,
      transition,
      ready: false,
      failed: false,
    }),
    [mode, revealing, transition, vehicleId],
  );
  const stage = useMemo(
    () => ({
      road,
      enabled: hasStage,
      loaded: new Set<DepartureAsset>(),
      failed: false,
    }),
    [road, hasStage],
  );
  const currentRoad = useRef(road);
  const currentStage = useRef(stage);
  useLayoutEffect(() => {
    currentRoad.current = road;
    currentStage.current = stage;
  }, [road, stage]);

  const [, setAssetVersion] = useState(0);
  const initialRoad = useRef<typeof road | null>(null);
  const completed = useRef(false);
  const required = departureAssets(road.transition);
  const status =
    road.failed || stage.failed
      ? 'failed'
      : required.every(asset =>
          asset === 'road' ? road.ready : stage.loaded.has(asset),
        )
      ? 'ready'
      : 'loading';
  const onRoadLoad = useCallback(() => {
    if (currentRoad.current !== road || road.ready) return;
    road.ready = true;
    setAssetVersion(version => version + 1);
  }, [road]);
  const onRoadError = useCallback(() => {
    if (currentRoad.current !== road || road.failed) return;
    road.failed = true;
    setAssetVersion(version => version + 1);
  }, [road]);
  const onLoad = useCallback(
    (asset: Exclude<DepartureAsset, 'road'>) => {
      if (
        !stage.enabled ||
        currentStage.current !== stage ||
        stage.loaded.has(asset)
      )
        return;
      stage.loaded.add(asset);
      if (required.every(key => key === 'road' || stage.loaded.has(key)))
        setAssetVersion(version => version + 1);
    },
    [required, stage],
  );
  const onError = useCallback(() => {
    if (!stage.enabled || currentStage.current !== stage || stage.failed)
      return;
    stage.failed = true;
    setAssetVersion(version => version + 1);
  }, [stage]);
  useLayoutEffect(() => {
    if (phase === 'showroom') {
      completed.current = false;
      initialRoad.current = null;
      progress.setValue(0);
    }
    if (phase === 'driving' || phase === 'returning') progress.setValue(end);
  }, [end, phase, progress]);
  const finish = useCallback(() => {
    if (completed.current) return;
    completed.current = true;
    progress.setValue(end);
    onComplete();
  }, [end, onComplete, progress]);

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
    initialRoad.current ??= road;
    // A new theme needs different textures. Commit directly to its driving
    // view instead of letting the two sets of textures appear out of sync.
    if (
      !transition ||
      !active ||
      status === 'failed' ||
      reduced ||
      initialRoad.current !== road
    ) {
      finish();
      return;
    }
    if (status === 'loading') {
      const timeout = setTimeout(finish, 1500);
      return () => clearTimeout(timeout);
    }
    const animation = Animated.timing(progress, {
      toValue: end,
      duration: end,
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
  }, [
    transitioning,
    road,
    active,
    status,
    reduced,
    finish,
    progress,
    transition,
    end,
  ]);

  return {
    progress,
    active,
    reduced,
    onLoad,
    onError,
    onRoadLoad,
    onRoadError,
  };
}

export type Departure = ReturnType<typeof useDeparture>;
