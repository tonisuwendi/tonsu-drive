import { useMemo, useEffect, useRef } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { monotonicNow } from '../../speed/monotonicTime';
import type { Departure } from '../hooks/useDeparture';
import { NativePreviewRoad } from '../native/dashboardViews';
import { DrivingRoadMotion, REFERENCE_SPEED_KMH } from './drivingMotion';

// Positions follow the road's vanishing point in the 16:9 artwork.
// Start outside the car silhouette and accelerate towards the camera.
const phases = [0, 0.25, 0.5, 0.75];
const samples = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
const distances = samples.map(t => 0.082 * Math.pow(6.2, t));

export type RoadMotionProps = {
  driving: boolean;
  departure: Departure;
  active: boolean;
  speedKmh: number | null;
  reducedMotion?: boolean;
  forceAnimations?: boolean;
  visible: boolean;
  previewStart?: number;
  imageWidth: number;
  imageHeight: number;
  height: number;
};

export function RoadMotionLayer({
  active,
  speedKmh,
  reducedMotion,
  forceAnimations = false,
  visible,
  previewStart,
  driving,
  departure,
  imageWidth,
  imageHeight,
  height,
}: RoadMotionProps) {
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

  const horizon = height / 2 - imageHeight * 0.065;
  const length = imageHeight * 0.14;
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
    <>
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
    </>
  );
}
const styles = StyleSheet.create({
  stripe: {
    position: 'absolute',
    left: '50%',
    marginLeft: -3,
    width: 6,
    borderRadius: 3,
    backgroundColor: '#E6F6FF',
  },
});
