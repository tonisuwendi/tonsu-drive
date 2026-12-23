import { Animated, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useDeparture } from '../hooks/useDeparture';
import { useTheme } from '../../../design-system/ThemeProvider';
import { keyframes } from '../hooks/useStartupAnimation';
import { revealAt } from '../scene/startupTiming';
import { EnvironmentLayer } from '../scene/EnvironmentLayer';
import type { SceneState } from '../state/sceneMachine';
import { ShowroomScene } from './ShowroomScene';

type VehicleStageProps = {
  scene: SceneState;
  introProgress: Animated.Value;
  revealing: boolean;
  previewStart?: number;
  onTransitionComplete: () => void;
};

export function VehicleStage({
  scene,
  introProgress,
  revealing,
  onTransitionComplete,
  previewStart,
}: VehicleStageProps) {
  const { mode } = useTheme();
  const { width, height } = useWindowDimensions();
  const departure = useDeparture(
    scene.phase,
    mode,
    revealing,
    onTransitionComplete,
  );

  return (
    <View pointerEvents="none" style={styles.root}>
      {scene.phase !== 'driving' && (
        <ShowroomScene progress={introProgress} revealing={revealing} />
      )}
      {/* Decode only the current theme, after the startup overlay unmounts. */}
      {!revealing && (
        <EnvironmentLayer
          width={width}
          height={height}
          departure={departure}
          previewStart={previewStart}
          driving={scene.phase === 'driving'}
          moving={
            departure.active &&
            scene.phase === 'driving' &&
            scene.motion === 'moving'
          }
        />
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
