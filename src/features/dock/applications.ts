import { NativeModules, Platform } from 'react-native';
import {
  appKey,
  builtInApps,
  type AppIdentity,
  type ExternalInstalledApp,
  type InstalledApp,
} from './model';
import type { AppPairLaunchResult } from '../app-pairs/model';
import type { PreferenceStorage } from './preferences';

type Launcher = PreferenceStorage & {
  discover(): Promise<ExternalInstalledApp[]>;
  launch(
    componentName: string,
  ): Promise<'launched' | 'unavailable' | 'video-blocked'>;
  launchAppPair?(
    first: AppIdentity,
    second: AppIdentity,
  ): Promise<AppPairLaunchResult>;
  readAppPairs(): Promise<string | null>;
  writeAppPairs(value: string): Promise<unknown>;
};

export const launcher: Launcher | undefined =
  Platform.OS === 'android' ? NativeModules.LauncherApps : undefined;

export async function discoverApps(): Promise<InstalledApp[]> {
  if (!launcher) {
    throw new Error('Installed applications are available on Android only.');
  }
  const external = await launcher.discover();
  return [...builtInApps, ...external].sort(
    (a, b) =>
      a.label.localeCompare(b.label) || appKey(a).localeCompare(appKey(b)),
  );
}

export async function launchApp(app: InstalledApp) {
  if (app.kind === 'builtin') {
    throw new Error(`${app.label} must be opened through Tonsu Drive.`);
  }
  const result = await launcher?.launch(app.componentName);
  if (result === 'video-blocked') {
    throw new Error(
      'Video apps require verified parking. Parking status is unavailable on this device.',
    );
  }
  if (result !== 'launched') throw new Error(`${app.label} is unavailable.`);
}
