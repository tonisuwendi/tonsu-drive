import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useDeparture } from '../hooks/useDeparture';
import { useTheme } from '../../../design-system/ThemeProvider';
import { keyframes } from '../hooks/useStartupAnimation';
import type { StartupAsset, VehicleProfile } from '../scene/vehicleProfile';
import { EnvironmentLayer } from '../scene/EnvironmentLayer';
import type { SceneState } from '../state/sceneMachine';
import { ShowroomScene } from './ShowroomScene';

type VehicleStageProps = {
  vehicle: VehicleProfile;
  scene: SceneState;
  introProgress: Animated.Value;
  revealing: boolean;
  visible: boolean;
  speedKmh?: number | null;
  reducedMotion?: boolean;
  forceAnimations?: boolean;
  previewStart?: number;
  onTransitionComplete: () => void;
  onStartupAssetReady?: (asset: StartupAsset) => void;
  onStartupAssetError?: () => void;
};

export function VehicleStage({
  vehicle,
  scene,
  introProgress,
  revealing,
  visible,
  speedKmh = null,
  reducedMotion,
  forceAnimations = false,
  onTransitionComplete,
  previewStart,
  onStartupAssetReady,
  onStartupAssetError,
}: VehicleStageProps) {
  const { mode } = useTheme();
  const { width, height } = useWindowDimensions();
  const revealAt = vehicle.startup?.revealAt;
  const departure = useDeparture(
    vehicle.departure,
    vehicle.id,
    scene.phase,
    mode,
    revealing,
    onTransitionComplete,
    visible,
    forceAnimations,
    reducedMotion,
  );

  const returnOpacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (scene.phase !== 'returning') {
      returnOpacity.setValue(0);
      return;
    }
    const animation = Animated.timing(returnOpacity, {
      toValue: 1,
      duration: departure.reduced || !visible ? 0 : 700,
      useNativeDriver: true,
      isInteraction: false,
    });
    let disposed = false;
    animation.start(({ finished }) => {
      if (finished && !disposed) onTransitionComplete();
    });
    return () => {
      disposed = true;
      animation.stop();
    };
  }, [
    scene.phase,
    returnOpacity,
    departure.reduced,
    onTransitionComplete,
    visible,
  ]);

  return (
    <View pointerEvents="none" style={styles.root}>
      {scene.phase !== 'driving' && scene.phase !== 'returning' && (
        <ShowroomScene
          key={`showroom-${vehicle.id}`}
          vehicle={vehicle}
          progress={introProgress}
          revealing={revealing}
          onStartupAssetReady={onStartupAssetReady}
          onStartupAssetError={onStartupAssetError}
        />
      )}
      {/* Decode only the current theme, after the startup overlay unmounts. */}
      {!revealing && (vehicle.departure || scene.phase !== 'showroom') && (
        <EnvironmentLayer
          key={`driving-${vehicle.id}`}
          vehicle={vehicle}
          width={width}
          height={height}
          departure={departure}
          previewStart={previewStart}
          driving={scene.phase === 'driving' || scene.phase === 'returning'}
          visible={visible && departure.active}
          active={scene.phase !== 'showroom'}
          speedKmh={speedKmh}
          reducedMotion={Boolean(reducedMotion)}
          forceAnimations={forceAnimations}
        />
      )}
      {scene.phase === 'returning' && (
        <Animated.View
          style={[StyleSheet.absoluteFill, { opacity: returnOpacity }]}
        >
          <ShowroomScene
            vehicle={vehicle}
            progress={introProgress}
            revealing={false}
          />
        </Animated.View>
      )}
      {vehicle.environment.dashboardShading && (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            revealAt !== undefined && {
              opacity: keyframes(
                introProgress,
                [revealAt - 230, revealAt + 520],
                [0, 1],
              ),
            },
            mode === 'dark' ? styles.night : styles.day,
          ]}
        />
      )}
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
