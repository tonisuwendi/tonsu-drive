export type AppIdentity = {
  kind: 'app';
  packageName: string;
  componentName: string;
};
export type InstalledApp = AppIdentity & {
  label: string;
  iconUri?: string;
  oemVideo: boolean;
  oemMusic: boolean;
  videoRestricted: boolean;
};
export type SystemShortcut = { kind: 'system'; id: 'apps' | 'settings' };
export const systemShortcuts: readonly SystemShortcut[] = [
  { kind: 'system', id: 'apps' },
  { kind: 'system', id: 'settings' },
];
export const identity = ({
  packageName,
  componentName,
}: AppIdentity): AppIdentity => ({
  kind: 'app',
  packageName,
  componentName,
});
export function addApp(pins: AppIdentity[], app: AppIdentity) {
  return pins.some(pin => pin.componentName === app.componentName)
    ? pins
    : [...pins, identity(app)];
}
export function removeApp(pins: AppIdentity[], component: string) {
  return pins.filter(pin => pin.componentName !== component);
}
export function moveApp(
  pins: AppIdentity[],
  component: string,
  offset: number,
) {
  const from = pins.findIndex(pin => pin.componentName === component);
  const to = from + offset;
  if (from < 0 || to < 0 || to >= pins.length) return pins;
  const next = [...pins];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
export function defaultDock(apps: InstalledApp[]): AppIdentity[] {
  const result: AppIdentity[] = [];
  for (const pkg of [
    'com.google.android.apps.maps',
    'com.google.android.youtube',
    'com.google.android.apps.youtube.music',
  ]) {
    const app = apps.find(candidate => candidate.packageName === pkg);
    if (app) result.push(identity(app));
  }
  for (const role of ['oemVideo', 'oemMusic'] as const) {
    const candidates = apps.filter(
      app => app[role] && app.packageName !== 'org.videolan.vlc',
    );
    // Multiple launcher activities or multiple OEM candidates are ambiguous.
    if (
      candidates.length === 1 &&
      !result.some(pin => pin.componentName === candidates[0].componentName)
    )
      result.push(identity(candidates[0]));
  }
  return result;
}
export function availablePins(pins: AppIdentity[], apps: InstalledApp[]) {
  return pins.flatMap(pin =>
    apps.filter(
      app =>
        app.componentName === pin.componentName &&
        app.packageName === pin.packageName,
    ),
  );
}
