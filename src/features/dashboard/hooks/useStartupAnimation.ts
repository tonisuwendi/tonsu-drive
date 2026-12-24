import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing } from 'react-native';
import { startupDuration } from '../scene/startupTiming';

let startupPlayedInSession = false;

// One native clock in milliseconds keeps lighting and controls in sync.
export function keyframes(
  time: Animated.Value,
  inputRange: number[],
  outputRange: number[],
) {
  return time.interpolate({ inputRange, outputRange, extrapolate: 'clamp' });
}

export function useStartupAnimation(
  playOnStartup = true,
  replayOnMount = false,
) {
  const autoPlay = useRef(
    playOnStartup && (replayOnMount || !startupPlayedInSession),
  ).current;
  const [isPlaying, setIsPlaying] = useState(autoPlay);
  const progress = useRef(
    new Animated.Value(autoPlay ? 0 : startupDuration),
  ).current;
  const animationRef = useRef<Animated.CompositeAnimation | null>(null);
  const reducedMotion = useRef(false);

  const cancel = useCallback(() => {
    const animation = animationRef.current;
    animationRef.current = null;
    animation?.stop();
  }, []);

  const skip = useCallback(() => {
    cancel();
    progress.setValue(startupDuration);
    setIsPlaying(false);
  }, [cancel, progress]);

  const replay = useCallback(() => {
    if (reducedMotion.current || AppState.currentState === 'background') {
      skip();
      return;
    }
    cancel();
    progress.setValue(0);
    setIsPlaying(true);
    const animation = Animated.timing(progress, {
      toValue: startupDuration,
      duration: startupDuration,
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    });
    animationRef.current = animation;
    animation.start(({ finished }) => {
      if (animationRef.current !== animation) return;
      animationRef.current = null;
      if (!finished) progress.setValue(startupDuration);
      setIsPlaying(false);
    });
  }, [cancel, progress, skip]);

  useEffect(() => {
    let pending = true;
    function updatePreference(enabled: boolean) {
      pending = false;
      reducedMotion.current = enabled;
      if (enabled && animationRef.current) skip();
    }
    const motion = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      updatePreference,
    );
    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => {
        if (pending) updatePreference(enabled);
      })
      .catch(() => {
        /* The system preference is optional on older hosts. */
      });
    const lifecycle = AppState.addEventListener('change', state => {
      if (state !== 'active' && animationRef.current) skip();
    });
    startupPlayedInSession = true;
    if (autoPlay) replay();
    return () => {
      pending = false;
      motion.remove();
      lifecycle.remove();
      cancel();
    };
  }, [autoPlay, cancel, replay, skip]);

  return { progress, isPlaying, skip, replay };
}
