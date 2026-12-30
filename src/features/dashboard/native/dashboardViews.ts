import {
  Platform,
  requireNativeComponent,
  UIManager,
  type ViewProps,
} from 'react-native';

import type { ThemeMode } from '../../../design-system/themes';
import type { SpeedometerStyle } from '../personalization';
import type { RoadCalibration, VehicleProfile } from '../scene/vehicleProfile';

const showroomName = 'TonsuShowroomLighting';
export const NativeShowroomLighting =
  Platform.OS === 'android' && UIManager.hasViewManagerConfig(showroomName)
    ? requireNativeComponent<
        ViewProps & {
          artwork: NonNullable<VehicleProfile['showroomAmbience']>;
          theme: ThemeMode;
          active: boolean;
        }
      >(showroomName)
    : null;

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
type RoadViewConfig = { NativeProps?: { calibration?: string } };
const roadViewConfig =
  Platform.OS === 'android' && UIManager.hasViewManagerConfig(name)
    ? (UIManager.getViewManagerConfig(name) as RoadViewConfig | null)
    : null;
export const hasCalibratedRoad = Boolean(
  roadViewConfig?.NativeProps?.calibration,
);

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
          calibration?: RoadCalibration & { color: number };
        }
      >(name)
    : null;
