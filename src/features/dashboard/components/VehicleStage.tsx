import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Easing,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { revealAt } from '../scene/startupTiming';

import { useTheme } from '../../../design-system/ThemeProvider';
import { keyframes } from '../hooks/useStartupAnimation';
import { EnvironmentLayer } from '../scene/EnvironmentLayer';
import type { SceneState } from '../state/sceneMachine';
import { ShowroomScene } from './ShowroomScene';

type VehicleStageProps = {
  scene: SceneState;
  introProgress: Animated.Value;
  revealing: boolean;
  onTransitionComplete: () => void;
};

export function VehicleStage({
  scene,
  introProgress,
  revealing,
  onTransitionComplete,
}: VehicleStageProps) {
  const { mode } = useTheme();
  const { width, height } = useWindowDimensions();
  const [appActive, setAppActive] = useState(
    AppState.currentState === 'active',
  );
  const transition = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state =>
      setAppActive(state === 'active'),
    );
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (scene.phase !== 'transitioning') return;
    transition.setValue(0);
    const animation = Animated.timing(transition, {
      toValue: 1,
      duration: 900,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
      isInteraction: false,
    });
    animation.start(({ finished }) => {
      if (finished) onTransitionComplete();
    });
    return () => animation.stop();
  }, [scene.phase, onTransitionComplete, transition]);

  return (
    <View pointerEvents="none" style={styles.root}>
      {scene.phase !== 'driving' && (
        <ShowroomScene progress={introProgress} revealing={revealing} />
      )}
      {scene.phase !== 'showroom' && (
        <Animated.View
          style={[StyleSheet.absoluteFill, { opacity: transition }]}
        >
          <EnvironmentLayer
            width={width}
            height={height}
            moving={
              appActive &&
              scene.phase === 'driving' &&
              scene.motion === 'moving'
            }
          />
        </Animated.View>
      )}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            opacity: keyframes(
              introProgress,
              [revealAt - 230, revealAt + 520],
              [0, 1],
            ),
          },
          mode === 'dark' ? styles.night : styles.day,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  night: {
    experimental_backgroundImage:
      'linear-gradient(180deg, rgba(4,10,27,0.28), transparent 36%, transparent 72%, rgba(3,9,25,0.5))',
  },
  day: {
    experimental_backgroundImage:
      'linear-gradient(180deg, rgba(246,251,255,0.4), transparent 38%, transparent 72%, rgba(225,237,255,0.36))',
  },
});
