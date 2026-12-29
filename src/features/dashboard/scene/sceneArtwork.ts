import { hudAt, revealAt, startupDuration } from './startupTiming';
import type { VehicleProfile } from './vehicleProfile';

const sceneCanvas = { width: 1440, height: 810 };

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
  environment: { dashboardShading: true },
  startup: {
    kind: 'fade',
    duration: 2350,
    revealAt: 1150,
    hudAt: 1450,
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
            bounds: { x: 0.238194, y: 0.774074, width: 0.3, height: 0.225926 },
            channel: 'angel-eyes',
          },
          {
            kind: 'glow',
            source: require('../assets/vehicles/bmw-m4-f82/lighting-showroom-dark-glow.webp'),
            bounds: {
              x: 0.254167,
              y: 0.528395,
              width: 0.293056,
              height: 0.135802,
            },
            channel: 'angel-eyes',
          },
          {
            kind: 'headlight-emission',
            source: require('../assets/vehicles/bmw-m4-f82/lighting-showroom-dark-angel-eyes.webp'),
            bounds: {
              x: 0.269444,
              y: 0.553086,
              width: 0.256944,
              height: 0.08642,
            },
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
            bounds: {
              x: 0.270833,
              y: 0.55679,
              width: 0.2375,
              height: 0.081481,
            },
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
            bounds: {
              x: 0.375694,
              y: 0.865432,
              width: 0.248611,
              height: 0.134568,
            },
            channel: 'rear-running',
            maxOpacity: 0.28,
          },
          {
            kind: 'taillight-emission',
            source: require('../assets/vehicles/bmw-m4-f82/lighting-drive-dark-taillights.webp'),
            bounds: {
              x: 0.377778,
              y: 0.616049,
              width: 0.243056,
              height: 0.064198,
            },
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
