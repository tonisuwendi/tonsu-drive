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
        motionMultiplier: 1.75,
        maxMotionRate: 3.5,
        // M3 road calibration through the centered 0.86x reframe, y + 51.725.
        vanishingPoint: { x: 718.76, y: 279.56 },
        lanes: [
          { slope: -1.151, endY: sceneCanvas.height },
          { slope: 0, endY: 349.29 },
          { slope: 1.179, endY: sceneCanvas.height },
        ],
        occlusion: [
          [644.32, 349.29],
          [788.8, 349.29],
          [818.9, 386.27],
          [855.02, 386.27],
          [860.18, 410.35],
          [834.38, 412.93],
          [874.8, 461.94],
          [884.26, 576.33],
          [866.2, 598.69],
          [571.22, 598.69],
          [553.16, 581.49],
          [559.18, 461.94],
          [599.6, 412.93],
          [580.68, 410.35],
          [579.82, 394.0],
          [621.1, 386.27],
        ].map(([x, y]) => ({ x, y })),
      },
      patches: {
        dark: {
          source: require('../assets/vehicles/bmw-m4-f82/drive-dark-road-clean-patch.webp'),
          bounds: bounds(347, 278, 759, 313),
        },
        light: {
          source: require('../assets/vehicles/bmw-m4-f82/drive-light-road-clean-patch.webp'),
          bounds: bounds(347, 278, 759, 313),
        },
      },
      colors: { dark: 0xb8c3d7, light: 0xf7f9fa },
    },
  },
  startup: {
    kind: 'cinematic',
    duration: 9950,
    revealAt: 7360,
    hudAt: 9010,
    variants: {
      dark: { on: 'bmw_startup_night_on', off: 'bmw_startup_night_off' },
      light: { on: 'bmw_startup_day_on', off: 'bmw_startup_day_off' },
    },
    // M6.2.7 composites the HUD with a 4.66 s offset from the source timings.
    shading: [8260, 9210],
    hud: {
      clock: [9010, 9460, -10],
      header: [9140, 9580, -10],
      left: [9310, 9760, 14],
      media: [9440, 9880, 14],
      dock: [9580, 10040, 18],
    },
  },
  departure: {
    kind: 'crossfade',
    duration: 600,
  },
  showroomAmbience: 'bmw-m4-f82',
  lighting: {
    driving: {
      dark: {
        channels: { 'rear-running': { periodMs: 5200, peakIntensity: 0.22 } },
        layers: [
          {
            kind: 'ground-reflection',
            source: require('../assets/vehicles/bmw-m4-f82/lighting-drive-dark-ground.webp'),
            bounds: bounds(586, 620, 268, 190),
            channel: 'rear-running',
            maxOpacity: 0.28,
          },
          {
            kind: 'taillight-emission',
            source: require('../assets/vehicles/bmw-m4-f82/lighting-drive-dark-taillights.webp'),
            bounds: bounds(588, 462, 263, 32),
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
