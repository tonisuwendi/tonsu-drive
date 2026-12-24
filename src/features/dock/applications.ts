import { NativeModules, Platform } from 'react-native';
import type { InstalledApp } from './model';
import type { PreferenceStorage } from './preferences';
type Launcher = PreferenceStorage & {
  discover(): Promise<InstalledApp[]>;
  launch(
    componentName: string,
  ): Promise<'launched' | 'unavailable' | 'video-blocked'>;
  testAppPair?(
    firstComponent: string | null,
    adjacentComponent: string,
  ): Promise<
    | 'requested'
    | 'first-requested'
    | 'unavailable'
    | 'requires-12l'
    | 'video-blocked'
  >;
};
export const launcher: Launcher | undefined =
  Platform.OS === 'android' ? NativeModules.LauncherApps : undefined;
export async function discoverApps() {
  if (!launcher)
    throw new Error('Installed applications are available on Android only.');
  return (await launcher.discover()).sort(
    (a, b) =>
      a.label.localeCompare(b.label) ||
      a.componentName.localeCompare(b.componentName),
  );
}
export async function launchApp(app: InstalledApp) {
  const result = await launcher?.launch(app.componentName);
  if (result === 'video-blocked')
    throw new Error(
      'Video apps require verified parking. Parking status is unavailable on this device.',
    );
  if (result !== 'launched') throw new Error(`${app.label} is unavailable.`);
}
