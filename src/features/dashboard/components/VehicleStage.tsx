import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { useDeparture } from '../hooks/useDeparture';
import { useActivityWindowId } from '../hooks/useVisualVisibility';
import { useTheme } from '../../../design-system/ThemeProvider';
import { keyframes, type CinematicRun } from '../hooks/useStartupAnimation';
import {
  NativeStartupVideo,
  type StartupPlaybackListener,
} from '../native/dashboardViews';
import {
  artworkLayerStyle,
  coverArtwork,
  fullArtwork,
} from '../scene/artworkGeometry';
import { cinematicEntrance } from '../scene/startupTiming';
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
  lightingAnimations?: boolean;
  previewStart?: number;
  onTransitionComplete: () => void;
  onStartupAssetReady?: (asset: StartupAsset) => void;
  onStartupAssetUnready?: (asset: StartupAsset) => void;
  onStartupAssetError?: (asset?: StartupAsset) => void;
  cinematicRun?: CinematicRun;
  wakePreparing?: boolean;
  wakeStartup?: boolean;
  onStartupPlayback?: StartupPlaybackListener;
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
  lightingAnimations = true,
  onTransitionComplete,
  previewStart,
  onStartupAssetReady,
  onStartupAssetUnready,
  onStartupAssetError,
  cinematicRun,
  wakePreparing = false,
  wakeStartup = false,
  onStartupPlayback,
}: VehicleStageProps) {
  const { mode } = useTheme();
  const windowId = useActivityWindowId();
  const window = useWindowDimensions();
  const [size, setSize] = useState<{ width: number; height: number }>();
  const trackArtworkFrame =
    Boolean(vehicle.lighting) ||
    typeof vehicle.environment.roadMotion === 'object';
  const onLayout = useCallback(({ nativeEvent }: LayoutChangeEvent) => {
    const { width, height } = nativeEvent.layout;
    setSize(current =>
      current?.width === width && current?.height === height
        ? current
        : { width, height },
    );
  }, []);
  const { width, height } = (trackArtworkFrame && size) || window;
  const revealAt = vehicle.startup?.revealAt;
  const cinematic =
    vehicle.startup?.kind === 'cinematic' ? vehicle.startup : undefined;
  const cinematicShading = useMemo(
    () => cinematic && cinematicEntrance(introProgress, cinematic.shading),
    [cinematic, introProgress],
  );
  const shading =
    cinematicShading ??
    (revealAt === undefined
      ? undefined
      : {
          opacity: keyframes(
            introProgress,
            [revealAt - 230, revealAt + 520],
            [0, 1],
          ),
        });
  const crossfade = vehicle.departure?.kind === 'crossfade';
  const returning = scene.phase === 'returning';
  const clockShading = vehicle.environment.clockShading?.[mode];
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
  const returnArtwork = useMemo(
    () => (returning && crossfade ? { vehicle, mode } : null),
    [crossfade, mode, returning, vehicle],
  );
  const [settledReturn, setSettledReturn] =
    useState<typeof returnArtwork>(null);
  const onReturnArtworkSettled = useCallback(
    () => setSettledReturn(returnArtwork),
    [returnArtwork],
  );
  useEffect(() => {
    if (!returning) {
      returnOpacity.setValue(0);
      return;
    }
    const animateReturn = visible && !departure.reduced;
    if (animateReturn && returnArtwork && settledReturn !== returnArtwork) {
      returnOpacity.setValue(0);
      const timeout = setTimeout(onReturnArtworkSettled, 1500);
      return () => clearTimeout(timeout);
    }
    const animation = Animated.timing(returnOpacity, {
      toValue: 1,
      duration: animateReturn ? 700 : 0,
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
    returning,
    returnOpacity,
    departure.reduced,
    onTransitionComplete,
    visible,
    returnArtwork,
    settledReturn,
    onReturnArtworkSettled,
  ]);

  return (
    <View
      pointerEvents="none"
      style={styles.root}
      onLayout={trackArtworkFrame ? onLayout : undefined}
    >
      {scene.phase !== 'driving' && (!returning || crossfade) && (
        <ShowroomScene
          key={`showroom-${vehicle.id}`}
          vehicle={vehicle}
          progress={introProgress}
          revealing={revealing}
          size={size ?? window}
          returnOpacity={returning ? returnOpacity : undefined}
          lightingAnimations={lightingAnimations}
          animateLighting={
            visible && !departure.reduced && scene.phase === 'showroom'
          }
          onStartupAssetReady={onStartupAssetReady}
          onStartupAssetUnready={onStartupAssetUnready}
          onStartupAssetError={onStartupAssetError}
          onArtworkSettled={returnArtwork ? onReturnArtworkSettled : undefined}
          handoffRunId={
            cinematicRun?.awaitingShowroom ? cinematicRun.id : undefined
          }
          onStartupPlayback={onStartupPlayback}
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
          lightingAnimations={lightingAnimations}
        />
      )}
      {returning && !crossfade && (
        <Animated.View
          style={[StyleSheet.absoluteFill, { opacity: returnOpacity }]}
        >
          <ShowroomScene
            vehicle={vehicle}
            progress={introProgress}
            revealing={false}
            size={window}
          />
        </Animated.View>
      )}
      {revealing && cinematic && (
        <View
          style={[styles.cinematic, !wakePreparing && styles.cinematicBackdrop]}
          importantForAccessibility="no-hide-descendants"
        >
          {cinematicRun && NativeStartupVideo && onStartupPlayback && (
            <NativeStartupVideo
              key={cinematicRun.id}
              testID="startup-video"
              asset={cinematicRun.asset}
              runId={cinematicRun.id}
              windowId={windowId}
              syncAtMs={cinematic.shading[0]}
              wakeStartup={wakeStartup}
              onStartupPlayback={onStartupPlayback}
              style={artworkLayerStyle(
                coverArtwork(vehicle.scene.showroom.canvas, width, height),
                fullArtwork,
              )}
            />
          )}
        </View>
      )}
      {(vehicle.environment.dashboardShading || clockShading) && (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            crossfade && styles.shadingOrder,
            shading,
            vehicle.environment.dashboardShading &&
              (mode === 'dark' ? styles.night : styles.day),
          ]}
        >
          {clockShading && (
            <View
              style={[
                styles.clockShading,
                { experimental_backgroundImage: clockShading },
              ]}
            />
          )}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  cinematic: { ...StyleSheet.absoluteFill, zIndex: 1 },
  cinematicBackdrop: { backgroundColor: '#000' },
  shadingOrder: { zIndex: 2 },
  clockShading: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '64%',
    height: '72%',
  },
  night: {
    experimental_backgroundImage:
      'linear-gradient(180deg, rgba(4,10,27,0.28), transparent 36%, transparent 72%, rgba(3,9,25,0.5))',
  },
  day: {
    experimental_backgroundImage:
      'linear-gradient(180deg, rgba(246,251,255,0.4), transparent 38%, transparent 72%, rgba(225,237,255,0.36))',
  },
});
