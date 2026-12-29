import {
  Platform,
  requireNativeComponent,
  UIManager,
  type ViewProps,
} from 'react-native';

import type { SpeedometerStyle } from '../personalization';

type NativeGaugeProps = ViewProps & {
  reading: { kind: 'verified' | 'simulation'; kmh: number } | null;
  previewStart?: number;
  instrumentStyle: SpeedometerStyle;
  illustration?: boolean;
  palette: Record<string, number | null | undefined>;
};

const gaugeName = 'TonsuSpeedometer';
export const NativeGauge =
  Platform.OS === 'android' && UIManager.hasViewManagerConfig(gaugeName)
    ? requireNativeComponent<NativeGaugeProps>(gaugeName)
    : null;

const name = 'TonsuPreviewRoad';
export const NativePreviewRoad =
  Platform.OS === 'android' && UIManager.hasViewManagerConfig(name)
    ? requireNativeComponent<
        ViewProps & {
          previewStart: number;
          visualsVisible: boolean;
          active: boolean;
          speedKmh: number;
          reducedMotion: boolean;
          forceAnimations: boolean;
        }
      >(name)
    : null;
