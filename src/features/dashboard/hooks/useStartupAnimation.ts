import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing } from 'react-native';
import { startupDuration } from '../scene/startupTiming';

let startupPlayedInSession = false;
type StartupAsset = 'turn' | 'mask' | 'showroom';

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
  playOnStartup = true,
  replayOnMount = false,
  forceStartupAnimation = false,
) {
  const autoPlay = useRef(
    replayOnMount || (playOnStartup && !startupPlayedInSession),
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
    new Animated.Value(autoPlay ? 0 : startupDuration),
  ).current;
  const animationRef = useRef<Animated.CompositeAnimation | null>(null);
  const run = useRef(0);
  const playing = useRef(autoPlay);
  const ready = useRef(new Set<StartupAsset>()).current;
  const pending = useRef<number | null>(null);
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mounted = useRef(false);

  const cancel = useCallback(() => {
    clearTimeout(timeout.current);
    timeout.current = undefined;
    const animation = animationRef.current;
    animationRef.current = null;
    animation?.stop();
  }, []);

  const finish = useCallback(
    (reason: string) => {
      run.current++;
      pending.current = null;
      cancel();
      progress.setValue(startupDuration);
      playing.current = false;
      setIsPlaying(false);
      setStatus(current => ({ ...current, result: reason }));
    },
    [cancel, progress],
  );
  const skip = useCallback(() => finish('Skipped by user'), [finish]);

  const startIfReady = useCallback(() => {
    const id = pending.current;
    if (
      id === null ||
      !ready.has('turn') ||
      !ready.has('mask') ||
      !ready.has('showroom')
    )
      return;
    if (!mounted.current || run.current !== id) return;
    pending.current = null;
    clearTimeout(timeout.current);
    timeout.current = undefined;
    // Android's native Animated frames follow Choreographer timestamps, independently of
    // the global animator duration scale. Reduce Motion eligibility is decided in begin().
    const animation = Animated.timing(progress, {
      toValue: startupDuration,
      duration: startupDuration,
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

  const assetReady = useCallback(
    (asset: StartupAsset) => {
      ready.add(asset);
      startIfReady();
    },
    [ready, startIfReady],
  );
  const assetFailed = useCallback(() => {
    if (playing.current) finish('Skipped: startup image failed to load');
  }, [finish]);

  const begin = useCallback(
    (trigger: 'startup' | 'replay', force: boolean) => {
      const wasPlaying = playing.current;
      cancel();
      const id = ++run.current;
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
        if (run.current === id) finish('Skipped: startup images timed out');
      }, 8000);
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

  return { progress, isPlaying, skip, replay, status, assetReady, assetFailed };
}
