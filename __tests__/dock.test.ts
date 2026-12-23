import {
  addApp,
  availablePins,
  defaultDock,
  moveApp,
  removeApp,
  systemShortcuts,
  type InstalledApp,
} from '../src/features/dock/model';
import {
  encodePreferences,
  readPreferences,
} from '../src/features/dock/preferences';
const app = (
  packageName: string,
  overrides: Partial<InstalledApp> = {},
): InstalledApp => ({
  kind: 'app',
  packageName,
  componentName: `${packageName}/.Main`,
  label: packageName,
  oemVideo: false,
  oemMusic: false,
  videoRestricted: false,
  ...overrides,
});
const maps = app('com.google.android.apps.maps');
const youtube = app('com.google.android.youtube');
const music = app('com.google.android.apps.youtube.music');
const video = app('device.video', { oemVideo: true });
const local = app('device.music', { oemMusic: true });
test('adds additional apps without a five-app limit and prevents duplicates', () => {
  const pins = [maps, youtube, music, video, local];
  expect(addApp(pins, maps)).toBe(pins);
  expect(addApp(pins, app('org.videolan.vlc'))).toHaveLength(6);
});
test('removes pins, reorders both directions, and ignores invalid moves', () => {
  const pins = [maps, youtube, music];
  expect(removeApp(pins, youtube.componentName)).toEqual([maps, music]);
  expect(moveApp(pins, maps.componentName, 1)).toEqual([youtube, maps, music]);
  expect(moveApp(pins, music.componentName, -1)).toEqual([
    maps,
    music,
    youtube,
  ]);
  expect(moveApp(pins, maps.componentName, -1)).toBe(pins);
  expect(moveApp(pins, 'missing', 1)).toBe(pins);
});
test('defaults use the required order, omit VLC and unavailable or ambiguous OEM apps', () => {
  const apps = [local, video, music, youtube, maps, app('org.videolan.vlc')];
  expect(defaultDock(apps).map(pin => pin.packageName)).toEqual(
    [maps, youtube, music, video, local].map(item => item.packageName),
  );
  expect(
    defaultDock([maps, video, app('other.video', { oemVideo: true })]).map(
      pin => pin.packageName,
    ),
  ).toEqual([maps.packageName]);
  expect(defaultDock([])).toEqual([]);
});
test('missing or replaced components stay saved but are absent from visible dock', () => {
  expect(availablePins([maps, youtube], [maps])).toEqual([maps]);
  expect(
    availablePins(
      [maps],
      [app(maps.packageName, { componentName: `${maps.packageName}/.Other` })],
    ),
  ).toEqual([]);
});
test('preferences survive restart, distinguish empty from uninitialized, deduplicate and exclude icons', async () => {
  let raw: string | null = null;
  const storage = {
    readPreferences: async () => raw,
    writePreferences: async (value: string) => {
      raw = value;
    },
  };
  expect(await readPreferences(storage)).toBeNull();
  await storage.writePreferences(encodePreferences([youtube, maps, youtube]));
  expect((await readPreferences(storage))?.map(pin => pin.packageName)).toEqual(
    [youtube.packageName, maps.packageName],
  );
  expect(raw).not.toContain('iconUri');
  await storage.writePreferences(encodePreferences([]));
  expect(await readPreferences(storage)).toEqual([]);
  raw = '{"version":2,"pins":[]}';
  await expect(readPreferences(storage)).rejects.toThrow();
  raw = '{"version":1,"pins":[{"kind":"system","id":"apps"}]}';
  await expect(readPreferences(storage)).rejects.toThrow();
});
test('system shortcuts remain separate and permanent after clearing user pins', () => {
  expect(removeApp([maps], maps.componentName)).toEqual([]);
  expect(systemShortcuts).toEqual([
    { kind: 'system', id: 'apps' },
    { kind: 'system', id: 'settings' },
  ]);
});
