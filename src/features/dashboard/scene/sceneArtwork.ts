import type { ImageSourcePropType } from 'react-native';
import type { ThemeMode } from '../../../design-system/themes';

type ThemedArtwork = Record<ThemeMode, ImageSourcePropType>;

type VehicleSkin = {
  id: string;
  name: string;
  showroom: ThemedArtwork;
  driving: ThemedArtwork;
  departure: ThemedArtwork;
  startup: { turn: ImageSourcePropType; mask: ImageSourcePropType };
};

export const vehicles = [
  {
    id: 'toyota-rush',
    name: 'Toyota Rush',
    showroom: {
      dark: require('../assets/scenes/showroom-dark.webp'),
      light: require('../assets/scenes/showroom-light.webp'),
    },
    driving: {
      dark: require('../assets/scenes/drive-dark.webp'),
      light: require('../assets/scenes/drive-light.webp'),
    },
    departure: {
      dark: require('../assets/departure/leave-dark.webp'),
      light: require('../assets/departure/leave-light.webp'),
    },
    startup: {
      turn: require('../assets/startup/rush-turn.webp'),
      mask: require('../assets/startup/showroom-mask.webp'),
    },
  },
] as const satisfies readonly VehicleSkin[];

export type VehicleId = (typeof vehicles)[number]['id'];
export const defaultVehicle: VehicleId = 'toyota-rush';

export function getVehicle(id: VehicleId) {
  return vehicles.find(vehicle => vehicle.id === id) ?? vehicles[0];
}
