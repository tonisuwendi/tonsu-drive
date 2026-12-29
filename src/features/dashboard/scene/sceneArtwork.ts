import { hudAt, revealAt, startupDuration } from './startupTiming';
import type { VehicleProfile } from './vehicleProfile';

const rushCanvas = { width: 1440, height: 810 };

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
    showroom: { canvas: rushCanvas, viewpoint: 'rear-three-quarter-left' },
    driving: { canvas: rushCanvas, viewpoint: 'rear' },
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

const registry = [rush] as const satisfies readonly VehicleProfile[];
export type VehicleId = (typeof registry)[number]['id'];
export const vehicles: readonly VehicleProfile<VehicleId>[] = registry;
export const defaultVehicle = rush.id;

export function getVehicle(id: unknown): VehicleProfile<VehicleId> {
  return vehicles.find(vehicle => vehicle.id === id) ?? rush;
}
