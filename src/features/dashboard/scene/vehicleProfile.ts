import type { ImageSourcePropType } from 'react-native';
import type { ThemeMode } from '../../../design-system/themes';

export type Themed<T> = Record<ThemeMode, T>;
type VehicleScene = 'showroom' | 'driving';

export type VehicleBranding = {
  displayName: string;
  emblem?: ImageSourcePropType;
};

export type ArtworkBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ArtworkLayer = {
  source: ImageSourcePropType;
  // Fractions of the uncropped scene artwork.
  bounds: ArtworkBounds;
};

export type LightingLayer = ArtworkLayer & {
  kind:
    | 'headlight-emission'
    | 'taillight-emission'
    | 'glow'
    | 'ground-reflection'
    | 'body-illumination'
    | 'ambient-sweep';
  // Layers with the same channel use a shared animation clock and intensity.
  channel: string;
  maxOpacity?: number;
};

export type LightingScene = {
  // Optional unlit base artwork used by lighting playback so overlays can
  // animate cleanly from 0% to 100% without doubling illumination.
  base?: ImageSourcePropType;
  layers: readonly LightingLayer[];
  channels: Record<string, { periodMs: number; peakIntensity: number }>;
};

export type VehicleLighting = Partial<
  Record<VehicleScene, Partial<Themed<LightingScene>>>
>;

type SceneGeometry = {
  canvas: { width: number; height: number };
  viewpoint:
    | 'front-three-quarter-left'
    | 'front-three-quarter-right'
    | 'rear-three-quarter-left'
    | 'rear';
};

// Milliseconds, with 0 < revealAt < hudAt < duration.
type StartupTiming = { duration: number; revealAt: number; hudAt: number };
export type RushStartup = StartupTiming & {
  kind: 'rush-turn';
  turn: ImageSourcePropType;
  mask: ImageSourcePropType;
};
export type CinematicStartup = StartupTiming & {
  kind: 'cinematic';
  variants: Themed<{ on: string; off: string }>;
  shading: readonly [number, number];
  hud: Record<CinematicHudGroup, readonly [number, number, number]>;
};
export type CinematicHudGroup = 'clock' | 'header' | 'left' | 'media' | 'dock';
export type StartupTransition =
  | RushStartup
  | CinematicStartup
  | (StartupTiming & {
      kind: 'fade';
      sceneVisibleAt?: number;
      lighting?: { startAt: number; fullAt: number };
    });

export function resolveCinematicAsset(
  startup: StartupTransition | undefined,
  mode: ThemeMode,
  decorative: boolean,
) {
  return startup?.kind === 'cinematic'
    ? startup.variants[mode][decorative ? 'on' : 'off']
    : undefined;
}

export type RoadCalibration = {
  motionMultiplier?: number;
  maxMotionRate?: number;
  width: number;
  height: number;
  vanishingPoint: { x: number; y: number };
  lanes: readonly { slope: number; endY: number }[];
  occlusion: readonly { x: number; y: number }[];
};

export type CalibratedRoad = {
  calibration: RoadCalibration;
  patches: Themed<ArtworkLayer>;
  colors: Themed<number>;
};

export type RushDeparture = {
  kind: 'rush-pan';
  duration: number;
  layers: Themed<{
    lake: ImageSourcePropType;
    asphalt: ImageSourcePropType;
    atlas: ImageSourcePropType;
  }>;
};
export type DepartureTransition =
  | RushDeparture
  | { kind: 'crossfade'; duration: number };

export type VehicleProfile<Id extends string = string> = {
  id: Id;
  manufacturer: string;
  name: string;
  branding: VehicleBranding;
  showroom: Themed<ImageSourcePropType>;
  driving: Themed<ImageSourcePropType>;
  scene: Record<VehicleScene, SceneGeometry>;
  environment: {
    roadMotion?: 'rush-stripes' | CalibratedRoad;
    dashboardShading?: boolean;
    clockShading?: Partial<Themed<string>>;
  };
  startup?: StartupTransition;
  departure?: DepartureTransition;
  lighting?: VehicleLighting;
  showroomAmbience?: 'bmw-m4-f82';
};

export type StartupAsset = 'showroom' | 'turn' | 'mask';
export type DepartureAsset = 'road' | 'lake' | 'asphalt' | 'atlas';

const noAssets = [] as const;
const showroomAssets = ['showroom'] as const;
const turnAssets = ['showroom', 'turn', 'mask'] as const;
const roadAssets = ['road'] as const;
const panAssets = ['road', 'lake', 'asphalt', 'atlas'] as const;

export function startupAssets(
  transition?: StartupTransition,
): readonly StartupAsset[] {
  if (!transition) return noAssets;
  return transition.kind === 'rush-turn' ? turnAssets : showroomAssets;
}

export function departureAssets(
  transition?: DepartureTransition,
): readonly DepartureAsset[] {
  if (!transition) return noAssets;
  return transition.kind === 'rush-pan' ? panAssets : roadAssets;
}
