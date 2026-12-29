import { memo, useMemo, useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useTheme } from '../../../design-system/ThemeProvider';
import { monotonicNow } from '../../speed/monotonicTime';
import { useVehicle } from '../../settings/useVehicle';
import type { Departure } from '../hooks/useDeparture';
import { keyframes } from '../hooks/useStartupAnimation';
import { NativePreviewRoad } from '../native/dashboardViews';
import { DepartureScene } from './DepartureScene';
import { roadCamera, roadEntersAt } from './departureCamera';
import { DrivingRoadMotion, REFERENCE_SPEED_KMH } from './drivingMotion';

// Positions follow the road's vanishing point in the 16:9 artwork.
// Start outside the car silhouette and accelerate towards the camera.
const phases = [0, 0.25, 0.5, 0.75];
const samples = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
const distances = samples.map(t => 0.082 * Math.pow(6.2, t));

type Props = {
  driving: boolean;
  departure: Departure;
  active: boolean;
  speedKmh: number | null;
  reducedMotion?: boolean;
  forceAnimations?: boolean;
  visible: boolean;
  previewStart?: number;
  width: number;
  height: number;
};

export const EnvironmentLayer = memo(function RoadScene({
  active,
  speedKmh,
  reducedMotion,
  forceAnimations = false,
  visible,
  previewStart,
  driving,
  departure,
  width,
  height,
}: Props) {
  const { mode } = useTheme();
  const vehicle = useVehicle();
  const reduced =
    !forceAnimations && Boolean(reducedMotion || departure.reduced);
  const useNativeRoad = NativePreviewRoad !== null;
  const progress = useRef(new Animated.Value(0)).current;
  const motion = useRef(new DrivingRoadMotion()).current;
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (useNativeRoad) return;

    const stopLoop = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };

    if (!active || !driving) {
      motion.resetMotion();
      stopLoop();
      return;
    }

    const fallbackSpeed =
      previewStart !== undefined ? REFERENCE_SPEED_KMH : speedKmh;
    motion.setTargetSpeedKmh(fallbackSpeed);

    if (reduced) {
      motion.freeze();
      stopLoop();
      return;
    }

    if (!visible) {
      motion.pause();
      stopLoop();
      return;
    }

    const tick = () => {
      rafRef.current = null;
      const previousPhase = motion.phase;
      motion.advance(monotonicNow());
      if (motion.phase !== previousPhase) {
        progress.setValue(motion.phase);
      }
      if (motion.needsNextFrame()) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    if (motion.needsNextFrame() && rafRef.current === null) {
      rafRef.current = requestAnimationFrame(tick);
    }
  }, [
    useNativeRoad,
    active,
    driving,
    speedKmh,
    previewStart,
    reduced,
    visible,
    motion,
    progress,
  ]);

  useEffect(
    () => () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    },
    [],
  );

  const imageHeight = Math.max((width * 9) / 16, height);
  const imageWidth = (imageHeight * 16) / 9;
  const horizon = height / 2 - imageHeight * 0.065;
  const length = imageHeight * 0.14;
  const cameraTransform = useMemo(
    () => roadCamera(departure.progress, imageWidth / 1440),
    [departure.progress, imageWidth],
  );

  // Retain the same native nodes across the departure-to-driving handoff,
  // including when backgrounding forces the clock straight to the last frame.
  const { roadOpacity, stripeOpacity } = useMemo(() => {
    const clock = departure.progress;
    return {
      roadOpacity: keyframes(clock, [400, 500], [0, 1]),
      stripeOpacity: keyframes(
        clock,
        [roadEntersAt, 900, 1330, 1700],
        [0, 0.18, 0.68, 1],
      ),
    };
  }, [departure.progress]);

  const fallbackStripes = useMemo(() => {
    if (useNativeRoad) return null;
    return phases.flatMap(offset => {
      const phase = Animated.modulo(Animated.add(progress, offset), 1);
      const distance = phase.interpolate({
        inputRange: samples,
        outputRange: distances,
      });
      const opacity = phase.interpolate({
        inputRange: [0, 0.12, 0.87, 1],
        outputRange: [0, 0.48, 0.85, 0],
      });
      return [-1, 1].map(side => ({
        key: `${offset}-${side}`,
        style: [
          styles.stripe,
          {
            opacity,
            height: length,
            top: horizon - length / 2,
            transform: [
              {
                translateX: Animated.multiply(
                  distance,
                  side * imageWidth * 1.12,
                ),
              },
              { translateY: Animated.multiply(distance, imageHeight) },
              { rotate: side === 1 ? '-63.3deg' : '63.3deg' },
              { scale: Animated.multiply(distance, 2.4) },
            ],
          },
        ],
      }));
    });
  }, [useNativeRoad, progress, length, horizon, imageWidth, imageHeight]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.Image
        testID="vehicle-image"
        style={[
          styles.image,
          { opacity: roadOpacity, transform: cameraTransform },
        ]}
        onLoad={() => departure.onLoad('road')}
        onError={departure.onError}
        source={vehicle.driving[mode]}
        resizeMode="cover"
        fadeDuration={0}
      />
      {!driving && !reduced && (
        <DepartureScene departure={departure} unit={imageWidth / 1440} />
      )}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { opacity: stripeOpacity, transform: cameraTransform },
        ]}
      >
        {NativePreviewRoad ? (
          <NativePreviewRoad
            style={StyleSheet.absoluteFill}
            previewStart={previewStart ?? 0}
            visualsVisible={visible}
            active={active}
            speedKmh={speedKmh ?? -1}
            reducedMotion={Boolean(reducedMotion || departure.reduced)}
            forceAnimations={forceAnimations}
            importantForAccessibility="no"
          />
        ) : (
          fallbackStripes?.map(stripe => (
            <Animated.View key={stripe.key} style={stripe.style} />
          ))
        )}
      </Animated.View>
    </View>
  );
});
const styles = StyleSheet.create({
  image: { width: '100%', height: '100%' },
  stripe: {
    position: 'absolute',
    left: '50%',
    marginLeft: -3,
    width: 6,
    borderRadius: 3,
    backgroundColor: '#E6F6FF',
  },
});
