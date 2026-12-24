import type { ThemeMode } from '../../design-system/themes';
import {
  defaultVehicle,
  vehicles,
  type VehicleId,
} from '../dashboard/scene/sceneArtwork';

export const themeOptions = ['light', 'dark', 'auto'] as const;
export const clockFormats = ['12-hour', '24-hour'] as const;
export const showroomDelays = [30, 60, 180, 300] as const;

export type LauncherPreferences = {
  vehicle: VehicleId;
  theme: (typeof themeOptions)[number];
  clockFormat: (typeof clockFormats)[number];
  startupAnimation: boolean;
  automaticDriving: boolean;
  showroomDelaySeconds: (typeof showroomDelays)[number];
};

export const defaultPreferences: LauncherPreferences = {
  vehicle: defaultVehicle,
  theme: 'dark',
  clockFormat: '24-hour',
  startupAnimation: true,
  automaticDriving: true,
  showroomDelaySeconds: 60,
};

function option<T>(options: readonly T[], value: unknown, fallback: T): T {
  return options.find(candidate => candidate === value) ?? fallback;
}

export function decodePreferences(raw: string | null): LauncherPreferences {
  let decoded: unknown;
  try {
    decoded = raw === null ? null : JSON.parse(raw);
  } catch {
    return defaultPreferences;
  }
  if (
    !decoded ||
    typeof decoded !== 'object' ||
    !('version' in decoded) ||
    decoded.version !== 1
  )
    return defaultPreferences;

  const saved = decoded as Record<string, unknown>;
  return {
    vehicle: option(
      vehicles.map(vehicle => vehicle.id),
      saved.vehicle,
      defaultPreferences.vehicle,
    ),
    theme: option(themeOptions, saved.theme, defaultPreferences.theme),
    clockFormat: option(
      clockFormats,
      saved.clockFormat,
      defaultPreferences.clockFormat,
    ),
    startupAnimation: option(
      [true, false],
      saved.startupAnimation,
      defaultPreferences.startupAnimation,
    ),
    automaticDriving: option(
      [true, false],
      saved.automaticDriving,
      defaultPreferences.automaticDriving,
    ),
    showroomDelaySeconds: option(
      showroomDelays,
      saved.showroomDelaySeconds,
      defaultPreferences.showroomDelaySeconds,
    ),
  };
}

export function encodePreferences(preferences: LauncherPreferences) {
  return JSON.stringify({ version: 1, ...preferences });
}

export function resolveTheme(
  theme: LauncherPreferences['theme'],
  now: Date,
): ThemeMode {
  if (theme !== 'auto') return theme;
  const hour = now.getHours();
  return hour >= 6 && hour < 18 ? 'light' : 'dark';
}
