import type { Animated } from 'react-native';
import { keyframes } from '../hooks/useStartupAnimation';
import { departureDuration } from '../hooks/useDeparture';

export const rearViewAt = 1700;
export const roadEntersAt = 670;

// Match the rear view's roof-to-tyre height (220 px) to the showroom
// car (315 px). The rear view is naturally narrower at that size.
export const rearCloseScale = 1.43;
export const rearCloseOffset = -65;

export function roadCamera(
  progress: Animated.Value,
  unit: number,
  layer: 'road' | 'entrance' | 'vehicle' = 'road',
) {
  const times = [
    roadEntersAt,
    870,
    1030,
    1200,
    1410,
    rearViewAt,
    2070,
    departureDuration,
  ];
  const amounts = [1, 0.98, 0.94, 0.84, 0.69, 0.49, 0.21, 0];
  const entranceOffsets = [135, 115, 80, 49, 0, 0, 0, 0];
  const scales = amounts.map(amount => 1 + (rearCloseScale - 1) * amount);
  const carLayer = layer === 'vehicle';
  // The sprite is laid out for the close rear view. Apply the same
  // camera motion relative to that starting position.
  const ratios = scales.map(scale => scale / rearCloseScale);
  return [
    {
      translateY: keyframes(
        progress,
        times,
        amounts.map(
          (amount, i) =>
            (rearCloseOffset * amount +
              (carLayer ? -rearCloseOffset * ratios[i] : 0) +
              (layer === 'entrance' ? entranceOffsets[i] : 0)) *
            unit,
        ),
      ),
    },
    {
      scale: keyframes(progress, times, carLayer ? ratios : scales),
    },
  ];
}
