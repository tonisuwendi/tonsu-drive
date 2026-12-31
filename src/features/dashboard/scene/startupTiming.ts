// Absolute milliseconds on the shared native animation clock.
export const approachAt = 1150;
export const centerAt = approachAt + 1100;
export const exitAt = centerAt + 540;
export const revealAt = exitAt + 180;
export const hudAt = revealAt + 370;
export const startupDuration = hudAt + 900;
import type { Animated } from 'react-native';

// The compositor uses smoothstep for alpha and (1 - alpha)^3 for the remaining slide.
// Sample the curves once when constructing the native interpolation nodes.
const steps = Array.from({ length: 21 }, (_, index) => index / 20);
const smooth = steps.map(step => step * step * (3 - 2 * step));

export function cinematicEntrance(
  progress: Animated.Value,
  [start, end, offset = 0]: readonly [number, number, number?],
) {
  const inputRange = steps.map(step => start + (end - start) * step);
  const opacity = progress.interpolate({
    inputRange,
    outputRange: smooth,
    extrapolate: 'clamp',
  });
  return offset
    ? {
        opacity,
        transform: [
          {
            translateY: progress.interpolate({
              inputRange,
              outputRange: smooth.map(alpha => offset * (1 - alpha) ** 3),
              extrapolate: 'clamp',
            }),
          },
        ],
      }
    : { opacity };
}
