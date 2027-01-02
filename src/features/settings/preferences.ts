import {
  accentOptions,
  type AccentColor,
  type ThemeMode,
} from '../../design-system/themes';
import {
  dashboardLayouts,
  dockIconSizes,
  speedometerStyles,
  type DashboardLayout,
  type DockIconSize,
  type SpeedometerStyle,
} from '../dashboard/personalization';
import {
  defaultVehicle,
  getVehicle,
  type VehicleId,
} from '../dashboard/scene/sceneArtwork';

import {
  decodeSetup,
  initialSetup,
  type SetupProgress,
} from '../onboarding/progress';

export const themeOptions = ['light', 'dark', 'auto'] as const;
export const clockFormats = ['12-hour', '24-hour'] as const;
export const showroomDelays = [30, 60, 180, 300] as const;
export const tripCompletionDelays = [15, 30, 60] as const;
export const videoViewModes = ['grid', 'list'] as const;
export const videoAspects = ['fit', 'fill', 'original'] as const;
export type VideoAspect = (typeof videoAspects)[number];
export type VideoViewMode = (typeof videoViewModes)[number];

type DashboardPreferences = {
  dashboardLayout: DashboardLayout;
  speedometerStyle: SpeedometerStyle;
  accentColor: AccentColor;
  dockIconSize: DockIconSize;
  dockLabelsVisible: boolean;
  showAppPairsDockShortcut: boolean;
  showCompass: boolean;
  showElevation: boolean;
  showGpsStatus: boolean;
};

export const defaultDashboardPreferences: DashboardPreferences = {
  dashboardLayout: 'signature',
  speedometerStyle: 'modern-arc',
  accentColor: 'blue',
  dockIconSize: 'standard',
  dockLabelsVisible: false,
  showAppPairsDockShortcut: true,
  showCompass: true,
  showElevation: true,
  showGpsStatus: true,
};

export type LauncherPreferences = DashboardPreferences & {
  vehicle: VehicleId;
  theme: (typeof themeOptions)[number];
  clockFormat: (typeof clockFormats)[number];
  startupAnimation: boolean;
  startupAnimationOnWake: boolean;
  forceStartupAnimation: boolean;
  forceDashboardAnimations: boolean;
  vehicleLightingAnimations: boolean;
  automaticDriving: boolean;
  showroomDelaySeconds: (typeof showroomDelays)[number];
  showTripOnDashboard: boolean;
  automaticTripRecording: boolean;
  tripCompletionDelayMinutes: (typeof tripCompletionDelays)[number];
  videoViewMode: VideoViewMode;
  videoGestures: boolean;
  videoBackgroundPlayback: boolean;
  videoAspect: VideoAspect;
};

export const defaultPreferences: LauncherPreferences = {
  ...defaultDashboardPreferences,
  vehicle: defaultVehicle,
  theme: 'dark',
  clockFormat: '24-hour',
  startupAnimation: true,
  startupAnimationOnWake: false,
  forceStartupAnimation: false,
  forceDashboardAnimations: false,
  vehicleLightingAnimations: true,
  automaticDriving: true,
  showroomDelaySeconds: 60,
  showTripOnDashboard: true,
  automaticTripRecording: true,
  tripCompletionDelayMinutes: 30,
  videoViewMode: 'grid',
  videoGestures: true,
  videoBackgroundPlayback: true,
  videoAspect: 'fit',
};

function option<T>(options: readonly T[], value: unknown, fallback: T): T {
  return options.find(candidate => candidate === value) ?? fallback;
}

export function decodePreferences(raw: string | null): LauncherPreferences {
  return decodeLauncherSnapshot(raw).preferences;
}

export function decodeLauncherSnapshot(raw: string | null): {
  preferences: LauncherPreferences;
  setup: SetupProgress;
} {
  const fallback = {
    preferences: defaultPreferences,
    setup: raw === null ? initialSetup : 'complete',
  } as const;
  let decoded: unknown;
  try {
    decoded = raw === null ? null : JSON.parse(raw);
  } catch {
    return fallback;
  }
  if (
    !decoded ||
    typeof decoded !== 'object' ||
    !('version' in decoded) ||
    decoded.version !== 1
  )
    return fallback;

  const saved = decoded as Record<string, unknown>;
  return {
    setup: decodeSetup(saved.setup),
    preferences: {
      dashboardLayout: option(
        dashboardLayouts.map(item => item.value),
        saved.dashboardLayout,
        defaultDashboardPreferences.dashboardLayout,
      ),
      speedometerStyle: option(
        speedometerStyles.map(item => item.value),
        saved.speedometerStyle,
        defaultDashboardPreferences.speedometerStyle,
      ),
      accentColor: option(
        accentOptions.map(item => item.value),
        saved.accentColor,
        defaultDashboardPreferences.accentColor,
      ),
      dockIconSize: option(
        dockIconSizes.map(item => item.value),
        saved.dockIconSize,
        defaultDashboardPreferences.dockIconSize,
      ),
      dockLabelsVisible: option(
        [true, false],
        saved.dockLabelsVisible,
        defaultDashboardPreferences.dockLabelsVisible,
      ),
      showAppPairsDockShortcut: option(
        [true, false],
        saved.showAppPairsDockShortcut,
        defaultDashboardPreferences.showAppPairsDockShortcut,
      ),
      showCompass: option(
        [true, false],
        saved.showCompass,
        defaultDashboardPreferences.showCompass,
      ),
      showElevation: option(
        [true, false],
        saved.showElevation,
        defaultDashboardPreferences.showElevation,
      ),
      showGpsStatus: option(
        [true, false],
        saved.showGpsStatus,
        defaultDashboardPreferences.showGpsStatus,
      ),
      vehicle: getVehicle(saved.vehicle).id,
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
      startupAnimationOnWake: option(
        [true, false],
        saved.startupAnimationOnWake,
        defaultPreferences.startupAnimationOnWake,
      ),
      forceStartupAnimation: option(
        [true, false],
        saved.forceStartupAnimation,
        defaultPreferences.forceStartupAnimation,
      ),
      forceDashboardAnimations: option(
        [true, false],
        saved.forceDashboardAnimations,
        defaultPreferences.forceDashboardAnimations,
      ),
      vehicleLightingAnimations: option(
        [true, false],
        saved.vehicleLightingAnimations,
        defaultPreferences.vehicleLightingAnimations,
      ),
      automaticDriving: option(
        [true, false],
        saved.automaticDriving,
        defaultPreferences.automaticDriving,
      ),
      showTripOnDashboard: option(
        [true, false],
        saved.showTripOnDashboard,
        defaultPreferences.showTripOnDashboard,
      ),
      automaticTripRecording: option(
        [true, false],
        saved.automaticTripRecording,
        defaultPreferences.automaticTripRecording,
      ),
      tripCompletionDelayMinutes: option(
        tripCompletionDelays,
        saved.tripCompletionDelayMinutes,
        defaultPreferences.tripCompletionDelayMinutes,
      ),
      showroomDelaySeconds: option(
        showroomDelays,
        saved.showroomDelaySeconds,
        defaultPreferences.showroomDelaySeconds,
      ),
      videoBackgroundPlayback: option(
        [true, false],
        saved.videoBackgroundPlayback,
        defaultPreferences.videoBackgroundPlayback,
      ),
      videoGestures: option(
        [true, false],
        saved.videoGestures,
        defaultPreferences.videoGestures,
      ),
      videoAspect: option(
        videoAspects,
        saved.videoAspect,
        defaultPreferences.videoAspect,
      ),
      videoViewMode: option(
        videoViewModes,
        saved.videoViewMode,
        defaultPreferences.videoViewMode,
      ),
    },
  };
}

export function encodePreferences(
  preferences: LauncherPreferences,
  setup: SetupProgress = 'complete',
) {
  return JSON.stringify({ version: 1, ...preferences, setup });
}

export function resolveTheme(
  theme: LauncherPreferences['theme'],
  now: Date,
): ThemeMode {
  if (theme !== 'auto') return theme;
  const hour = now.getHours();
  return hour >= 6 && hour < 18 ? 'light' : 'dark';
}
