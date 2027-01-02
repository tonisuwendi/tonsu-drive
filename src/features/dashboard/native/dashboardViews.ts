import {
  Platform,
  requireNativeComponent,
  UIManager,
  type NativeSyntheticEvent,
  type ViewProps,
} from 'react-native';

import type { ThemeMode } from '../../../design-system/themes';
import type { SpeedometerStyle } from '../personalization';
import type { RoadCalibration, VehicleProfile } from '../scene/vehicleProfile';

const showroomName = 'TonsuShowroomLighting';
export type StartupPlaybackEvent = NativeSyntheticEvent<
  { runId: number } & (
    | { kind: 'ready' | 'ended' | 'showroom-ready' | 'showroom-error' }
    | { kind: 'error'; reason: string }
    | {
        kind: 'clock';
        positionMs: number;
        sampledAtMs: number;
        advancing: boolean;
      }
  )
>;
export type StartupPlaybackListener = (event: StartupPlaybackEvent) => void;

const startupName = 'TonsuStartupVideo';
export const NativeStartupVideo =
  Platform.OS === 'android' && UIManager.hasViewManagerConfig(startupName)
    ? requireNativeComponent<
        ViewProps & {
          asset: string;
          runId: number;
          windowId?: number;
          syncAtMs: number;
          wakeStartup?: boolean;
          onStartupPlayback: StartupPlaybackListener;
        }
      >(startupName)
    : null;

const wakeHudName = 'TonsuWakeHud';
export const NativeWakeHud =
  Platform.OS === 'android' && UIManager.hasViewManagerConfig(wakeHudName)
    ? requireNativeComponent<
        ViewProps & {
          windowId?: number;
          artworkReady?: boolean;
          wakePresenting?: boolean;
        }
      >(wakeHudName)
    : null;

export const NativeShowroomLighting =
  Platform.OS === 'android' && UIManager.hasViewManagerConfig(showroomName)
    ? requireNativeComponent<
        ViewProps & {
          artwork: NonNullable<VehicleProfile['showroomAmbience']>;
          theme: ThemeMode;
          active: boolean;
          handoffRunId?: number;
          onStartupPlayback?: StartupPlaybackListener;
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
