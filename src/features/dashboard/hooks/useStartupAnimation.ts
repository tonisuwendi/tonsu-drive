import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AccessibilityInfo,
  Animated,
  AppState,
  DeviceEventEmitter,
  Easing,
} from 'react-native';
import {
  lifecycleDiagnostics,
  recordAnimation,
} from '../../settings/lifecycleDiagnostics';
import { useActivityWindowId } from './useVisualVisibility';
import { monotonicNow } from '../../speed/monotonicTime';
import type { StartupPlaybackListener } from '../native/dashboardViews';
import {
  startupAssets,
  type StartupAsset,
  type StartupTransition,
} from '../scene/vehicleProfile';

let startupPlayedInSession = false;
const preparationTimeoutMs = 8000;
const wakePreparationTimeoutMs = 2500;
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
  trigger: 'startup' | 'replay' | 'wake' | 'none';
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
  const windowId = useRef(useActivityWindowId()).current;
  const triggerForDiagnostics = useRef<
    Exclude<StartupStatus['trigger'], 'none'> | undefined
  >(undefined);
  const releaseWake = useRef<(() => void) | undefined>(undefined);
  const releaseWakeRun = useCallback(() => {
    releaseWake.current?.();
    releaseWake.current = undefined;
  }, []);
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
  const recoveryAllowed = useRef(true);
  const recoveryRun = useRef<number | null>(null);
  const interruption = useRef<{
    id: number;
    position?: number;
    eligible: boolean;
    claiming: boolean;
  } | null>(null);
  const recovered = useRef(false);
  const clearRecovery = useCallback(
    (resetContinuation = true) => {
      if (windowId !== undefined && recoveryRun.current !== null)
        lifecycleDiagnostics?.finishStartupRecovery?.(
          windowId,
          recoveryRun.current,
        );
      recoveryRun.current = null;
      interruption.current = null;
      if (resetContinuation) recovered.current = false;
    },
    [windowId],
  );
  const armRecovery = useCallback(
    (id: number, video: boolean) => {
      if (
        windowId === undefined ||
        !lifecycleDiagnostics?.armStartupRecovery ||
        !recoveryAllowed.current
      )
        return;
      recoveryRun.current = id;
      lifecycleDiagnostics.armStartupRecovery(windowId, id, video);
    },
    [windowId],
  );
  const run = useRef(0);
  const playing = useRef(autoPlay);
  const ready = useRef(new Set<StartupAsset>()).current;
  const showroomFailed = useRef(false);
  const [showroomReady, setShowroomReady] = useState(false);
  const pending = useRef<number | null>(null);
  const [cinematicRun, setCinematicRun] = useState<CinematicRun>();
  const phase = useRef<
    'preparing' | 'playing' | 'interrupted' | 'handoff' | undefined
  >(undefined);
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
      if (recovered.current && reason.startsWith('Completed'))
        recordAnimation(
          windowId,
          'recovery completed',
          triggerForDiagnostics.current,
          reason,
        );
      clearRecovery();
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
      recordAnimation(
        windowId,
        'result',
        triggerForDiagnostics.current,
        reason,
      );
      triggerForDiagnostics.current = undefined;
      releaseWakeRun();
    },
    [cancel, clearRecovery, progress, releaseWakeRun, windowId],
  );
  useLayoutEffect(() => {
    if (currentAssets.current === assets) return;
    currentAssets.current = assets;
    ready.clear();
    setShowroomReady(false);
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

  const playTimeline = useCallback(
    (id: number, duration: number, position = 0) => {
      clearTimeout(timeout.current);
      timeout.current = undefined;
      // Android's native Animated frames follow Choreographer timestamps, independently of
      // the global animator duration scale. Reduce Motion eligibility is decided in begin().
      phase.current = 'playing';
      progress.setValue(position);
      const animation = Animated.timing(progress, {
        toValue: duration,
        duration: duration - position,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      });
      animationRef.current = animation;
      setStatus(current => ({ ...current, result: 'Playing' }));
      if (position === 0) {
        armRecovery(id, false);
        recordAnimation(windowId, 'playing', triggerForDiagnostics.current);
      } else {
        recordAnimation(
          windowId,
          'recovery resumed',
          triggerForDiagnostics.current,
          `Position ${position} ms`,
        );
      }
      animation.start(({ finished }) => {
        if (run.current !== id || animationRef.current !== animation) return;
        animationRef.current = null;
        finish(finished ? 'Completed' : 'Skipped: animation interrupted');
      });
    },
    [armRecovery, finish, progress, windowId],
  );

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
    playTimeline(id, config.duration);
  }, [finish, playTimeline, ready]);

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
        if (!recovered.current) {
          armRecovery(event.runId, true);
          recordAnimation(windowId, 'playing', triggerForDiagnostics.current);
        }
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
        clearRecovery(false);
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
    [armRecovery, cancel, clearRecovery, finish, progress, windowId],
  );

  const assetReady = useCallback(
    (asset: StartupAsset) => {
      if (
        currentAssets.current !== assets ||
        !startupAssets(transition).includes(asset)
      )
        return;
      ready.add(asset);
      if (asset === 'showroom') setShowroomReady(true);
      startIfReady();
    },
    [assets, ready, startIfReady, transition],
  );
  const assetUnready = useCallback(
    (asset: StartupAsset) => {
      if (currentAssets.current !== assets) return;
      ready.delete(asset);
      if (asset === 'showroom') {
        showroomFailed.current = false;
        setShowroomReady(false);
      }
    },
    [assets, ready],
  );
  const assetFailed = useCallback(
    (asset?: StartupAsset) => {
      if (currentAssets.current !== assets) return;
      if (asset === 'showroom') {
        showroomFailed.current = true;
        setShowroomReady(false);
      }
      if (playing.current) finish('Skipped: startup image failed to load');
    },
    [assets, finish],
  );

  const begin = useCallback(
    (trigger: Exclude<StartupStatus['trigger'], 'none'>, force: boolean) => {
      if (triggerForDiagnostics.current) {
        recordAnimation(
          windowId,
          'result',
          triggerForDiagnostics.current,
          'Superseded by another animation request',
        );
        releaseWakeRun();
      }
      clearRecovery();
      recordAnimation(windowId, 'requested', trigger);
      const config = currentAssets.current.transition;
      if (!config) {
        triggerForDiagnostics.current = undefined;
        recordAnimation(
          windowId,
          'result',
          trigger,
          'Skipped: vehicle has no startup animation',
        );
        setStatus(currentStatus => ({
          ...currentStatus,
          trigger,
          result: 'Skipped: vehicle has no startup animation',
        }));
        return;
      }
      triggerForDiagnostics.current = trigger;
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
      timeout.current = setTimeout(
        () => {
          if (run.current === id)
            finish(
              config.kind === 'cinematic'
                ? 'Skipped: cinematic first frame timed out'
                : 'Skipped: startup images timed out',
            );
        },
        trigger === 'wake' ? wakePreparationTimeoutMs : preparationTimeoutMs,
      );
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
            if (trigger === 'wake' && !force) {
              finish('Skipped: Android Reduce motion state unavailable');
              return;
            }
            pending.current = id;
            startIfReady();
          }
        });
    },
    [
      cancel,
      clearRecovery,
      finish,
      progress,
      ready,
      releaseWakeRun,
      startIfReady,
      windowId,
    ],
  );
  const replay = useCallback(
    () => begin('replay', forceStartupAnimation),
    [begin, forceStartupAnimation],
  );

  const startWake = useCallback(
    (release: () => void) => {
      if (
        !mounted.current ||
        playing.current ||
        !currentAssets.current.transition
      )
        return false;
      releaseWake.current = release;
      begin('wake', forceStartupAnimation);
      return true;
    },
    [begin, forceStartupAnimation],
  );
  const foregroundLost = useCallback(
    (reason: string) => {
      const id = recoveryRun.current;
      const native = lifecycleDiagnostics;
      if (interruption.current) return;
      if (
        windowId === undefined ||
        id === null ||
        !native?.startupRecoveryPending
      ) {
        finish(`Skipped: ${reason}`);
        return;
      }
      const wasRecovered = recovered.current;
      const finishUnlessInterrupted = (pendingRecovery: boolean) => {
        if (
          mounted.current &&
          run.current === id &&
          wasRecovered === recovered.current &&
          !pendingRecovery &&
          !interruption.current
        )
          finish(`Skipped: ${reason}`);
      };
      native
        .startupRecoveryPending(windowId, id)
        .then(finishUnlessInterrupted, () => finishUnlessInterrupted(false));
    },
    [finish, windowId],
  );

  const cancelWake = useCallback(
    (reason: string) => {
      if (!playing.current || triggerForDiagnostics.current !== 'wake') return;
      if (
        reason === 'Dashboard lost interactive visibility' ||
        reason === 'Dashboard is no longer visible'
      )
        foregroundLost(reason);
      else finish(`Skipped: ${reason}`);
    },
    [finish, foregroundLost],
  );

  const setRecoveryAllowed = useCallback(
    (allowed: boolean) => {
      recoveryAllowed.current = allowed;
      if (!allowed && (interruption.current || recovered.current))
        finish('Skipped: dashboard no longer eligible for startup recovery');
    },
    [finish],
  );

  useEffect(() => {
    const native = lifecycleDiagnostics;
    if (windowId === undefined || !native?.claimStartupRecovery) return;
    const resumeIfReady = async () => {
      const saved = interruption.current;
      const config = currentAssets.current.transition;
      if (
        !saved ||
        !config ||
        saved.position === undefined ||
        !saved.eligible ||
        saved.claiming
      )
        return;
      if (!recoveryAllowed.current) {
        finish('Skipped: dashboard no longer eligible for startup recovery');
        return;
      }
      saved.claiming = true;
      const video = config.kind === 'cinematic';
      recovered.current = true;
      if (video) {
        phase.current = 'preparing';
        setStatus(current => ({ ...current, result: 'Recovering' }));
        timeout.current = setTimeout(() => {
          if (
            interruption.current === saved ||
            (run.current === saved.id && phase.current === 'preparing')
          )
            finish('Skipped: startup recovery first frame timed out');
        }, wakePreparationTimeoutMs);
      }
      const requestedAt = monotonicNow();
      const accepted = await native
        .claimStartupRecovery(windowId, saved.id)
        .catch(() => false);
      if (interruption.current !== saved || run.current !== saved.id) return;
      if (
        !accepted ||
        !recoveryAllowed.current ||
        monotonicNow() - requestedAt >= 500
      ) {
        finish('Skipped: startup recovery no longer eligible');
        return;
      }
      interruption.current = null;
      if (video) {
        recordAnimation(
          windowId,
          'recovery resumed',
          triggerForDiagnostics.current,
          `Position ${saved.position} ms`,
        );
      } else playTimeline(saved.id, config.duration, saved.position);
    };

    const subscription = DeviceEventEmitter.addListener(
      'TonsuStartupRecovery',
      (event: {
        windowId: number;
        id: number;
        kind: 'interrupted' | 'eligible' | 'rejected';
        reason?: string;
        positionMs?: number;
        timelineLimitMs?: number;
      }) => {
        if (
          event.windowId !== windowId ||
          event.id !== recoveryRun.current ||
          !playing.current
        )
          return;
        if (event.kind === 'rejected') {
          finish(`Skipped: ${event.reason ?? 'startup recovery rejected'}`);
        } else if (event.kind === 'eligible') {
          if (!interruption.current) return;
          interruption.current.eligible = true;
          resumeIfReady();
        } else {
          const config = currentAssets.current.transition;
          if (
            !config ||
            !recoveryAllowed.current ||
            phase.current !== 'playing' ||
            recovered.current
          ) {
            finish('Skipped: no recoverable startup playback');
            return;
          }
          const saved = {
            id: event.id,
            eligible: false,
            claiming: false,
            position: undefined as number | undefined,
          };
          interruption.current = saved;
          phase.current = 'interrupted';
          clearTimeout(timeout.current);
          timeout.current = undefined;
          animationRef.current = null;
          setStatus(current => ({ ...current, result: 'Interrupted' }));
          const capture = (position: number) => {
            if (interruption.current !== saved || run.current !== saved.id)
              return;
            if (
              !Number.isFinite(position) ||
              position <= 0 ||
              position >= config.duration
            ) {
              finish('Skipped: no valid startup recovery position');
              return;
            }
            saved.position = position;
            progress.setValue(position);
            recordAnimation(
              windowId,
              'recovery saved',
              triggerForDiagnostics.current,
              `Position ${position} ms`,
            );
            resumeIfReady();
          };
          if (config.kind === 'cinematic') {
            progress.stopAnimation();
            capture(event.positionMs ?? NaN);
          } else {
            progress.stopAnimation(position => {
              // Discard progress made after screen-off if the bridge delivered the interruption late.
              capture(
                position < config.duration
                  ? Math.min(position, event.timelineLimitMs ?? position)
                  : position,
              );
            });
          }
        }
      },
    );
    return () => subscription.remove();
  }, [finish, playTimeline, progress, windowId]);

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
        foregroundLost('app left foreground');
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
      clearRecovery();
      motion.remove();
      lifecycle.remove();
      cancel();
      recordAnimation(
        windowId,
        'result',
        triggerForDiagnostics.current,
        'Dashboard unmounted',
      );
      triggerForDiagnostics.current = undefined;
      releaseWakeRun();
    };
  }, [
    autoPlay,
    begin,
    cancel,
    clearRecovery,
    finish,
    foregroundLost,
    initialForce,
    initialTrigger,
    releaseWakeRun,
    windowId,
  ]);

  useEffect(() => {
    if (!visible && isPlaying && playing.current)
      foregroundLost('dashboard left view');
  }, [foregroundLost, isPlaying, visible]);

  return {
    progress,
    isPlaying,
    skip,
    replay,
    startWake,
    cancelWake,
    setRecoveryAllowed,
    status,
    cinematicRun,
    onStartupPlayback,
    interruptForMotion,
    assetReady,
    showroomReady,
    assetUnready,
    assetFailed,
  };
}
