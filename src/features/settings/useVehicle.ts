import { getVehicle } from '../dashboard/scene/sceneArtwork';
import { useLauncherPreferences } from './LauncherPreferencesProvider';

export function useVehicle() {
  return getVehicle(useLauncherPreferences().preferences.vehicle);
}
