import {
  Platform,
  requireNativeComponent,
  UIManager,
  type ViewProps,
} from 'react-native';

type NativeGaugeProps = ViewProps & {
  reading: { kind: 'verified' | 'simulation'; kmh: number } | null;
  previewStart?: number;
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
    ? requireNativeComponent<ViewProps & { previewStart: number }>(name)
    : null;
