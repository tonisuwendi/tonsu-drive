import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AccessibilityInfo, Animated, AppState, Easing } from 'react-native';
import type { StartupPlaybackListener } from '../native/dashboardViews';
import {
  startupAssets,
  type StartupAsset,
  type StartupTransition,
} from '../scene/vehicleProfile';

let startupPlayedInSession = false;
const preparationTimeoutMs = 8000;
const playbackGraceMs = 4000;
const showroomTimeoutMs = 1500;

type CinematicOptions = {
  asset: string;
  supported: boolean;
  showroomLoop: boolean;
};

export type CinematicRun = {
  id: number;
  asset: string;
  awaitingShowroom: boolean;
};

const endOf = (transition?: StartupTransition) =>
  transition?.kind === 'cinematic'
    ? Math.max(
        transition.duration,
        transition.shading[1],
        ...Object.values(transition.hud).map(([, end]) => end),
      )
    : transition?.duration ?? 0;

export function keyframes(
  time: Animated.Value,
  inputRange: number[],
  outputRange: number[],
) {
  return time.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
}

export type StartupStatus = {
  reducedMotion: boolean | null;
  trigger: 'startup' | 'replay' | 'none';
  result: string;
};
let lastStatus: StartupStatus = {
  reducedMotion: null,
  trigger: 'none',
  result: 'Not started',
};

export function useStartupAnimation(
  transition: StartupTransition | undefined,
  artworkKey: string,
  playOnStartup = true,
  replayOnMount = false,
  forceStartupAnimation = false,
  visible = true,
  cinematic?: CinematicOptions,
) {
  const autoPlay = useRef(
    Boolean(transition) &&
      (replayOnMount || (playOnStartup && !startupPlayedInSession)),
  ).current;
  const initialForce = useRef(forceStartupAnimation).current;
  const forceThisRun = useRef(false);
  const initialTrigger = useRef<'startup' | 'replay'>(
    replayOnMount ? 'replay' : 'startup',
  ).current;
  const [isPlaying, setIsPlaying] = useState(autoPlay);
  const [status, setStatus] = useState<StartupStatus>(() =>
    autoPlay
      ? { reducedMotion: null, trigger: initialTrigger, result: 'Preparing' }
      : lastStatus,
  );
  useEffect(() => {
    lastStatus = status;
  }, [status]);
  const progress = useRef(
    new Animated.Value(autoPlay ? 0 : endOf(transition)),
  ).current;
  const animationRef = useRef<Animated.CompositeAnimation | null>(null);
  const run = useRef(0);
  const playing = useRef(autoPlay);
  const ready = useRef(new Set<StartupAsset>()).current;
  const showroomFailed = useRef(false);
  const pending = useRef<number | null>(null);
  const [cinematicRun, setCinematicRun] = useState<CinematicRun>();
  const phase = useRef<'preparing' | 'playing' | 'handoff' | undefined>(
    undefined,
  );
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mounted = useRef(false);
  const { asset: cinematicAsset, supported, showroomLoop } = cinematic ?? {};
  const canHandoff = useRef(showroomLoop);
  useLayoutEffect(() => {
    canHandoff.current = showroomLoop;
  }, [showroomLoop]);
  const assets = useMemo(
    () => ({ artworkKey, transition, asset: cinematicAsset, supported }),
    [artworkKey, transition, cinematicAsset, supported],
  );
  const currentAssets = useRef(assets);

  const cancel = useCallback(() => {
    clearTimeout(timeout.current);
    timeout.current = undefined;
    const animation = animationRef.current;
    animationRef.current = null;
    animation?.stop();
  }, []);

  const finish = useCallback(
    (reason: string, finishHud = false) => {
      run.current++;
      pending.current = null;
      phase.current = undefined;
      setCinematicRun(undefined);
      if (finishHud) {
        clearTimeout(timeout.current);
        timeout.current = undefined;
      } else {
        cancel();
        progress.setValue(endOf(currentAssets.current.transition));
      }
      playing.current = false;
      setIsPlaying(false);
      setStatus(current => ({ ...current, result: reason }));
    },
    [cancel, progress],
  );
  useLayoutEffect(() => {
    if (currentAssets.current === assets) return;
    currentAssets.current = assets;
    ready.clear();
    showroomFailed.current = false;
    if (playing.current) finish('Skipped: startup artwork changed');
    else {
      cancel();
      progress.setValue(endOf(transition));
    }
  }, [assets, cancel, finish, progress, ready, transition]);

  const skip = useCallback(() => finish('Skipped by user'), [finish]);
  const interruptForMotion = useCallback(() => {
    if (
      playing.current &&
      currentAssets.current.transition?.kind === 'cinematic'
    )
      finish('Skipped: vehicle is moving');
  }, [finish]);

  const startIfReady = useCallback(() => {
    const id = pending.current;
    const {
      transition: config,
      asset: source,
      supported: available,
    } = currentAssets.current;
    if (id === null || !config || !mounted.current || run.current !== id)
      return;
    if (config.kind === 'cinematic' && (!available || !source)) {
      finish('Skipped: cinematic playback unavailable');
      return;
    }
    if (showroomFailed.current) {
      finish('Skipped: startup image failed to load');
      return;
    }
    if (!startupAssets(config).every(asset => ready.has(asset))) return;
    pending.current = null;
    if (config.kind === 'cinematic' && source) {
      phase.current = 'preparing';
      setCinematicRun({ id, asset: source, awaitingShowroom: false });
      return;
    }
    clearTimeout(timeout.current);
    timeout.current = undefined;
    // Android's native Animated frames follow Choreographer timestamps, independently of
    // the global animator duration scale. Reduce Motion eligibility is decided in begin().
    const animation = Animated.timing(progress, {
      toValue: config.duration,
      duration: config.duration,
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    });
    animationRef.current = animation;
    setStatus(current => ({ ...current, result: 'Playing' }));
    animation.start(({ finished }) => {
      if (run.current !== id || animationRef.current !== animation) return;
      animationRef.current = null;
      finish(finished ? 'Completed' : 'Skipped: animation interrupted');
    });
  }, [finish, progress, ready]);

  const onStartupPlayback = useCallback<StartupPlaybackListener>(
    ({ nativeEvent: event }) => {
      const config = currentAssets.current.transition;
      if (
        !mounted.current ||
        event.runId !== run.current ||
        config?.kind !== 'cinematic' ||
        !phase.current
      )
        return;
      if (event.kind === 'error') {
        finish(`Skipped: ${event.reason}`);
      } else if (event.kind === 'ready' && phase.current === 'preparing') {
        phase.current = 'playing';
        clearTimeout(timeout.current);
        setStatus(current => ({ ...current, result: 'Playing' }));
        timeout.current = setTimeout(() => {
          if (run.current === event.runId)
            finish('Skipped: cinematic playback timed out');
        }, config.duration + playbackGraceMs);
      } else if (event.kind === 'clock' && phase.current === 'playing') {
        animationRef.current?.stop();
        animationRef.current = null;
        // Android timestamps the position at dispatch. Compensate for event delivery,
        // then let Native Animated advance until Media3 sends another clock anchor.
        const age = Math.min(250, Math.max(0, Date.now() - event.sampledAtMs));
        const position = Math.min(
          config.duration,
          event.positionMs + (event.advancing ? age : 0),
        );
        progress.setValue(position);
        if (event.advancing && position < config.duration) {
          const animation = Animated.timing(progress, {
            toValue: config.duration,
            duration: config.duration - position,
            easing: Easing.linear,
            useNativeDriver: true,
            isInteraction: false,
          });
          animationRef.current = animation;
          animation.start();
        }
      } else if (event.kind === 'ended' && phase.current === 'playing') {
        cancel();
        phase.current = 'handoff';
        progress.setValue(config.duration);
        const end = endOf(config);
        if (end > config.duration) {
          const tail = Animated.timing(progress, {
            toValue: end,
            duration: end - config.duration,
            easing: Easing.linear,
            useNativeDriver: true,
            isInteraction: false,
          });
          animationRef.current = tail;
          tail.start();
        }
        if (!canHandoff.current) {
          finish('Completed', true);
          return;
        }
        setCinematicRun(
          current => current && { ...current, awaitingShowroom: true },
        );
        timeout.current = setTimeout(() => {
          if (run.current === event.runId)
            finish('Completed: Showroom frame timed out', true);
        }, showroomTimeoutMs);
      } else if (phase.current === 'handoff') {
        if (event.kind === 'showroom-ready') finish('Completed', true);
        if (event.kind === 'showroom-error')
          finish('Completed: Showroom loop unavailable', true);
      }
    },
    [cancel, finish, progress],
  );

  const assetReady = useCallback(
    (asset: StartupAsset) => {
      if (
        currentAssets.current !== assets ||
        !startupAssets(transition).includes(asset)
      )
        return;
      ready.add(asset);
      startIfReady();
    },
    [assets, ready, startIfReady, transition],
  );
  const assetUnready = useCallback(
    (asset: StartupAsset) => {
      if (currentAssets.current !== assets) return;
      ready.delete(asset);
      if (asset === 'showroom') showroomFailed.current = false;
    },
    [assets, ready],
  );
  const assetFailed = useCallback(
    (asset?: StartupAsset) => {
      if (currentAssets.current !== assets) return;
      if (asset === 'showroom') showroomFailed.current = true;
      if (playing.current) finish('Skipped: startup image failed to load');
    },
    [assets, finish],
  );

  const begin = useCallback(
    (trigger: 'startup' | 'replay', force: boolean) => {
      const config = currentAssets.current.transition;
      if (!config) {
        setStatus(currentStatus => ({
          ...currentStatus,
          trigger,
          result: 'Skipped: vehicle has no startup animation',
        }));
        return;
      }
      const wasPlaying = playing.current;
      cancel();
      const id = ++run.current;
      phase.current = undefined;
      setCinematicRun(undefined);
      forceThisRun.current = force;
      pending.current = null;
      if (!wasPlaying) {
        ready.delete('turn');
        ready.delete('mask');
      }
      progress.setValue(0);
      playing.current = true;
      setIsPlaying(true);
      setStatus(current => ({ ...current, trigger, result: 'Preparing' }));
      timeout.current = setTimeout(() => {
        if (run.current === id)
          finish(
            config.kind === 'cinematic'
              ? 'Skipped: cinematic first frame timed out'
              : 'Skipped: startup images timed out',
          );
      }, preparationTimeoutMs);
      AccessibilityInfo.isReduceMotionEnabled()
        .then(reduced => {
          if (!mounted.current || run.current !== id) return;
          setStatus(current => ({ ...current, reducedMotion: reduced }));
          if (reduced && !force) {
            finish('Skipped: Android Reduce motion is enabled');
            return;
          }
          if (
            AppState.currentState === 'background' ||
            AppState.currentState === 'inactive'
          ) {
            finish('Skipped: app left foreground');
            return;
          }
          pending.current = id;
          startIfReady();
        })
        .catch(() => {
          if (mounted.current && run.current === id) {
            pending.current = id;
            startIfReady();
          }
        });
    },
    [cancel, finish, progress, ready, startIfReady],
  );
  const replay = useCallback(
    () => begin('replay', forceStartupAnimation),
    [begin, forceStartupAnimation],
  );

  useEffect(() => {
    mounted.current = true;
    const currentRun = run;
    const motion = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      enabled => {
        setStatus(current => ({ ...current, reducedMotion: enabled }));
        if (enabled && playing.current && !forceThisRun.current)
          finish('Skipped: Android Reduce motion is enabled');
      },
    );
    const lifecycle = AppState.addEventListener('change', state => {
      if (state !== 'active' && playing.current)
        finish('Skipped: app left foreground');
    });
    startupPlayedInSession = true;
    if (autoPlay) begin(initialTrigger, initialForce);
    else
      AccessibilityInfo.isReduceMotionEnabled()
        .then(enabled => {
          if (mounted.current)
            setStatus(current => ({ ...current, reducedMotion: enabled }));
        })
        .catch(() => {});
    return () => {
      mounted.current = false;
      currentRun.current++;
      motion.remove();
      lifecycle.remove();
      cancel();
    };
  }, [autoPlay, begin, cancel, finish, initialForce, initialTrigger]);

  useEffect(() => {
    if (!visible && isPlaying && playing.current)
      finish('Skipped: dashboard left view');
  }, [finish, isPlaying, visible]);

  return {
    progress,
    isPlaying,
    skip,
    replay,
    status,
    cinematicRun,
    onStartupPlayback,
    interruptForMotion,
    assetReady,
    assetUnready,
    assetFailed,
  };
}
