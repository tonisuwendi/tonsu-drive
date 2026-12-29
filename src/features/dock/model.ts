const builtInAppNames = {
  'tonsu-music': 'Tonsu Music',
  'tonsu-video': 'Tonsu Video',
} as const;

export type BuiltInAppId = keyof typeof builtInAppNames;

export type ExternalAppIdentity = {
  kind: 'app';
  packageName: string;
  componentName: string;
};

export type BuiltInAppIdentity = {
  kind: 'builtin';
  id: BuiltInAppId;
};

export type AppIdentity = ExternalAppIdentity | BuiltInAppIdentity;

export type ExternalInstalledApp = ExternalAppIdentity & {
  label: string;
  iconUri?: string;
  oemVideo: boolean;
  oemMusic: boolean;
  videoRestricted: boolean;
};

export type BuiltInApp = BuiltInAppIdentity & {
  label: string;
  videoRestricted: false;
};

export type InstalledApp = ExternalInstalledApp | BuiltInApp;

export const dockSlots = 5;

export type SystemShortcut = {
  kind: 'system';
  id: 'app-pairs' | 'apps' | 'settings';
};

export const systemShortcuts: readonly SystemShortcut[] = [
  { kind: 'system', id: 'app-pairs' },
  { kind: 'system', id: 'apps' },
  { kind: 'system', id: 'settings' },
];

/** First-class built-in Tonsu Drive applications. */
export const builtInApps: readonly BuiltInApp[] = (
  Object.keys(builtInAppNames) as BuiltInAppId[]
).map(id => ({
  kind: 'builtin',
  id,
  label: builtInAppNames[id],
  videoRestricted: false,
}));

export function builtInAppName(id: BuiltInAppId): string {
  return builtInAppNames[id];
}

export function isBuiltInAppId(value: unknown): value is BuiltInAppId {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(builtInAppNames, value)
  );
}

export function isBuiltInApp(app: AppIdentity): app is BuiltInAppIdentity {
  return app.kind === 'builtin';
}

export function appKey(app: AppIdentity): string {
  return app.kind === 'builtin' ? `builtin:${app.id}` : app.componentName;
}

export function identity(app: AppIdentity): AppIdentity {
  return app.kind === 'builtin'
    ? { kind: 'builtin', id: app.id }
    : {
        kind: 'app',
        packageName: app.packageName,
        componentName: app.componentName,
      };
}

export function addApp(pins: AppIdentity[], app: AppIdentity): AppIdentity[] {
  const key = appKey(app);
  return pins.some(pin => appKey(pin) === key)
    ? pins
    : [...pins, identity(app)];
}

export function replaceApp(
  pins: AppIdentity[],
  key: string,
  app: AppIdentity,
): AppIdentity[] {
  if (pins.some(pin => appKey(pin) === appKey(app))) return pins;
  return pins.map(pin => (appKey(pin) === key ? identity(app) : pin));
}

export function removeApp(pins: AppIdentity[], key: string): AppIdentity[] {
  return pins.filter(pin => appKey(pin) !== key);
}

export function moveApp(
  pins: AppIdentity[],
  key: string,
  offset: number,
): AppIdentity[] {
  const from = pins.findIndex(pin => appKey(pin) === key);
  const to = from + offset;
  if (from < 0 || to < 0 || to >= pins.length) return pins;
  const next = [...pins];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export function defaultDock(apps: InstalledApp[]): AppIdentity[] {
  const result: AppIdentity[] = [];
  const external = apps.filter(
    (app): app is ExternalInstalledApp => app.kind === 'app',
  );
  const tonsuMusic = apps.find(
    (app): app is BuiltInApp =>
      app.kind === 'builtin' && app.id === 'tonsu-music',
  );

  const maps = external.find(
    candidate => candidate.packageName === 'com.google.android.apps.maps',
  );
  if (maps) result.push(identity(maps));

  // Include Tonsu Music as a default dock app on fresh installations while
  // keeping slot count compact and avoiding duplicate OEM music slots.
  if (tonsuMusic) result.push(identity(tonsuMusic));

  for (const pkg of [
    'com.google.android.youtube',
    'com.google.android.apps.youtube.music',
  ]) {
    const app = external.find(candidate => candidate.packageName === pkg);
    if (app) result.push(identity(app));
  }

  const roles: readonly ('oemVideo' | 'oemMusic')[] = tonsuMusic
    ? ['oemVideo']
    : ['oemVideo', 'oemMusic'];
  for (const role of roles) {
    const candidates = external.filter(
      app => app[role] && app.packageName !== 'org.videolan.vlc',
    );
    // Multiple launcher activities or multiple OEM candidates are ambiguous.
    if (
      candidates.length === 1 &&
      !result.some(pin => appKey(pin) === appKey(candidates[0]))
    ) {
      result.push(identity(candidates[0]));
    }
  }
  return result;
}

export function availablePins(
  pins: AppIdentity[],
  apps: InstalledApp[],
): InstalledApp[] {
  return pins.flatMap(pin =>
    apps.filter(app => {
      if (pin.kind === 'builtin') {
        return app.kind === 'builtin' && app.id === pin.id;
      }
      return (
        app.kind === 'app' &&
        app.componentName === pin.componentName &&
        app.packageName === pin.packageName
      );
    }),
  );
}
