import { normalizedBounds } from './artworkGeometry';
import { hudAt, revealAt, startupDuration } from './startupTiming';
import type { VehicleProfile } from './vehicleProfile';

const sceneCanvas = { width: 1440, height: 810 };
const bounds = (x: number, y: number, width: number, height: number) =>
  normalizedBounds(sceneCanvas, x, y, width, height);

const rush = {
  id: 'toyota-rush',
  manufacturer: 'Toyota',
  name: 'Toyota Rush',
  branding: { displayName: 'TOYOTA RUSH' },
  showroom: {
    dark: require('../assets/scenes/showroom-dark.webp'),
    light: require('../assets/scenes/showroom-light.webp'),
  },
  driving: {
    dark: require('../assets/scenes/drive-dark.webp'),
    light: require('../assets/scenes/drive-light.webp'),
  },
  scene: {
    showroom: { canvas: sceneCanvas, viewpoint: 'rear-three-quarter-left' },
    driving: { canvas: sceneCanvas, viewpoint: 'rear' },
  },
  environment: { roadMotion: 'rush-stripes', dashboardShading: true },
  startup: {
    kind: 'rush-turn',
    duration: startupDuration,
    revealAt,
    hudAt,
    turn: require('../assets/startup/rush-turn.webp'),
    mask: require('../assets/startup/showroom-mask.webp'),
  },
  departure: {
    kind: 'rush-pan',
    duration: 2500,
    layers: {
      dark: {
        lake: require('../assets/departure/lake-dark.webp'),
        asphalt: require('../assets/departure/asphalt-dark.webp'),
        atlas: require('../assets/departure/leave-dark.webp'),
      },
      light: {
        lake: require('../assets/departure/lake-light.webp'),
        asphalt: require('../assets/departure/asphalt-light.webp'),
        atlas: require('../assets/departure/leave-light.webp'),
      },
    },
  },
} as const satisfies VehicleProfile;

const bmwM4 = {
  id: 'bmw-m4-f82',
  manufacturer: 'BMW',
  name: 'BMW M4 F82',
  branding: { displayName: 'BMW M4' },
  showroom: {
    dark: require('../assets/vehicles/bmw-m4-f82/showroom-dark.webp'),
    light: require('../assets/vehicles/bmw-m4-f82/showroom-light.webp'),
  },
  driving: {
    dark: require('../assets/vehicles/bmw-m4-f82/drive-dark.webp'),
    light: require('../assets/vehicles/bmw-m4-f82/drive-light.webp'),
  },
  scene: {
    showroom: { canvas: sceneCanvas, viewpoint: 'front-three-quarter-left' },
    driving: { canvas: sceneCanvas, viewpoint: 'rear' },
  },
  environment: {
    dashboardShading: true,
    clockShading: {
      light:
        'radial-gradient(ellipse at 0% 0%, rgba(246,251,255,0.78), rgba(240,247,254,0.5) 31%, transparent 68%)',
    },
    roadMotion: {
      calibration: {
        ...sceneCanvas,
        // M2 road calibration through the 0.90x centered-x reframe, y + 24.
        vanishingPoint: { x: 718.56, y: 264.93 },
        lanes: [
          { slope: -1.151, endY: sceneCanvas.height },
          { slope: 0, endY: 346 },
          { slope: 1.179, endY: sceneCanvas.height },
        ],
        occlusion: [
          [632, 346],
          [800, 346],
          [835, 389],
          [877, 389],
          [883, 417],
          [853, 420],
          [900, 477],
          [911, 610],
          [890, 636],
          [547, 636],
          [526, 616],
          [533, 477],
          [580, 420],
          [558, 417],
          [557, 398],
          [605, 389],
        ].map(([x, y]) => ({ x, y })),
      },
      patches: {
        dark: {
          source: require('../assets/vehicles/bmw-m4-f82/drive-dark-road-clean-patch.webp'),
          bounds: bounds(286, 263, 883, 364),
        },
        light: {
          source: require('../assets/vehicles/bmw-m4-f82/drive-light-road-clean-patch.webp'),
          bounds: bounds(286, 263, 883, 364),
        },
      },
      colors: { dark: 0xb8c3d7, light: 0xf7f9fa },
    },
  },
  startup: {
    kind: 'fade',
    duration: 3500,
    revealAt: 1100,
    sceneVisibleAt: 1510,
    lighting: { startAt: 1650, fullAt: 2540 },
    hudAt: 2520,
  },
  departure: {
    kind: 'crossfade',
    duration: 600,
  },
  lighting: {
    showroom: {
      dark: {
        base: require('../assets/vehicles/bmw-m4-f82/showroom-dark-lights-off.webp'),
        channels: { 'angel-eyes': { periodMs: 4200, peakIntensity: 1 } },
        layers: [
          {
            kind: 'ground-reflection',
            source: require('../assets/vehicles/bmw-m4-f82/lighting-showroom-dark-ground.webp'),
            bounds: bounds(394, 596, 369, 214),
            channel: 'angel-eyes',
          },
          {
            kind: 'glow',
            source: require('../assets/vehicles/bmw-m4-f82/lighting-showroom-dark-glow.webp'),
            bounds: bounds(414, 422, 360, 89),
            channel: 'angel-eyes',
          },
          {
            kind: 'headlight-emission',
            source: require('../assets/vehicles/bmw-m4-f82/lighting-showroom-dark-angel-eyes.webp'),
            bounds: bounds(433, 439, 315, 54),
            channel: 'angel-eyes',
          },
        ],
      },
      light: {
        channels: { 'daytime-drl': { periodMs: 5600, peakIntensity: 0.35 } },
        layers: [
          {
            kind: 'headlight-emission',
            source: require('../assets/vehicles/bmw-m4-f82/lighting-showroom-light-drl.webp'),
            bounds: bounds(435, 442, 291, 50),
            channel: 'daytime-drl',
            maxOpacity: 0.45,
          },
        ],
      },
    },
    driving: {
      dark: {
        channels: { 'rear-running': { periodMs: 5200, peakIntensity: 0.22 } },
        layers: [
          {
            kind: 'ground-reflection',
            source: require('../assets/vehicles/bmw-m4-f82/lighting-drive-dark-ground.webp'),
            bounds: bounds(564, 659, 313, 151),
            channel: 'rear-running',
            maxOpacity: 0.28,
          },
          {
            kind: 'taillight-emission',
            source: require('../assets/vehicles/bmw-m4-f82/lighting-drive-dark-taillights.webp'),
            bounds: bounds(566, 477, 307, 38),
            channel: 'rear-running',
            maxOpacity: 0.25,
          },
        ],
      },
    },
  },
} as const satisfies VehicleProfile;

const registry = [rush, bmwM4] as const satisfies readonly VehicleProfile[];
export type VehicleId = (typeof registry)[number]['id'];
export const vehicles: readonly VehicleProfile<VehicleId>[] = registry;
export const defaultVehicle = rush.id;

export function getVehicle(id: unknown): VehicleProfile<VehicleId> {
  return vehicles.find(vehicle => vehicle.id === id) ?? rush;
}
