import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';

// Temporary configuration.
// Later this will come from the user's launcher settings.
const STARTUP_ANIMATION_ENABLED = true;
const STARTUP_DURATION_MS = 2800;

// This flag survives component remounts within the
// current JavaScript runtime, but not a JS reload.
let startupPlayedInSession = false;

export function useStartupAnimation() {
  const shouldPlay = useRef(
    STARTUP_ANIMATION_ENABLED && !startupPlayedInSession,
  ).current;

  const progress = useRef(new Animated.Value(shouldPlay ? 0 : 1)).current;

  const animationRef = useRef<Animated.CompositeAnimation | null>(null);

  const [isPlaying, setIsPlaying] = useState(shouldPlay);

  useEffect(() => {
    if (!shouldPlay) {
      return;
    }

    startupPlayedInSession = true;

    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: STARTUP_DURATION_MS,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
      isInteraction: false,
    });

    animationRef.current = animation;

    animation.start(({ finished }) => {
      if (finished) {
        setIsPlaying(false);
      }
    });

    return () => {
      animation.stop();
      animationRef.current = null;
    };
  }, [progress, shouldPlay]);

  const skip = useCallback(() => {
    animationRef.current?.stop();

    progress.setValue(1);
    setIsPlaying(false);
  }, [progress]);

  return {
    progress,
    isPlaying,
    skip,
  };
}
