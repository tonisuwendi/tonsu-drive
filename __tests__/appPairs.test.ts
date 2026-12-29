jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  NativeModules: { LauncherApps: { launchAppPair: jest.fn() } },
}));

import {
  createAppPairStore,
  launchAppPair,
} from '../src/features/app-pairs/appPairs';
import {
  MAX_APP_PAIRS,
  decodeAppPairs,
  encodeAppPairs,
} from '../src/features/app-pairs/model';
import { launcher } from '../src/features/dock/applications';

const maps = {
  kind: 'app',
  packageName: 'com.google.android.apps.maps',
  componentName: 'com.google.android.apps.maps/.MapsActivity',
} as const;
const music = { kind: 'builtin', id: 'tonsu-music' } as const;
const video = { kind: 'builtin', id: 'tonsu-video' } as const;
const unavailable = {
  kind: 'app',
  packageName: 'example.unavailable',
  componentName: 'example.unavailable/.Main',
} as const;
const draft = { name: ' Commute ', first: maps, second: music };

function setup(initial: string | null = null) {
  let raw = initial;
  const storage = {
    readAppPairs: jest.fn(async () => raw),
    writeAppPairs: jest.fn(async value => {
      raw = value;
    }),
  };
  return { storage, store: createAppPairStore(storage) };
}

test('serializes CRUD and keeps pair order, target order and unavailable identities across reloads', async () => {
  const { store, storage } = setup();
  await expect(store.list()).resolves.toEqual([]);
  const [first, second] = await Promise.all([
    store.create(draft),
    store.create({ name: 'Offline', first: unavailable, second: maps }),
  ]);
  expect(first.id).not.toBe(second.id);
  expect(first.name).toBe('Commute');
  const updated = await store.update(first.id, {
    name: 'Way home',
    first: music,
    second: maps,
  });
  expect(updated).toEqual({
    id: first.id,
    name: 'Way home',
    first: music,
    second: maps,
  });
  await expect(store.move(second.id, 0)).resolves.toBe(true);
  const reloaded = createAppPairStore(storage);
  await expect(reloaded.list()).resolves.toEqual([second, updated]);
  await expect(reloaded.delete(first.id)).resolves.toBe(true);
  await expect(reloaded.delete(first.id)).resolves.toBe(false);
  await expect(reloaded.move(second.id, 2)).resolves.toBe(false);
  await expect(reloaded.list()).resolves.toEqual([second]);
});

test('rejects unsupported, duplicate and malformed records without persisting changes', async () => {
  const { storage, store } = setup();
  await expect(store.create({ ...draft, name: ' ' })).rejects.toThrow();
  await expect(store.create({ ...draft, second: video })).rejects.toThrow();
  await expect(
    store.create({
      ...draft,
      second: { ...maps, componentName: `${maps.packageName}/.Other` },
    }),
  ).rejects.toThrow();
  await expect(
    store.create({
      ...draft,
      first: { ...maps, componentName: 'wrong.package/.Main' },
    }),
  ).rejects.toThrow();
  expect(storage.writeAppPairs).not.toHaveBeenCalled();
  const pair = { ...draft, id: 'one' };
  expect(() =>
    decodeAppPairs(JSON.stringify({ version: 1, pairs: [pair, pair] })),
  ).toThrow('Duplicate App Pair IDs');
});

test.each(['{', '{"version":2,"pairs":[]}'])(
  'leaves unreadable storage intact for %s',
  async raw => {
    const { storage, store } = setup(raw);
    await expect(store.list()).rejects.toThrow();
    await expect(store.create(draft)).rejects.toThrow();
    expect(storage.writeAppPairs).not.toHaveBeenCalled();
  },
);

test('a failed write never becomes visible and does not stall future edits', async () => {
  const { storage, store } = setup();
  storage.writeAppPairs.mockRejectedValueOnce(new Error('disk full'));
  await expect(store.create(draft)).rejects.toThrow('disk full');
  await expect(store.list()).resolves.toEqual([]);
  const pair = await store.create(draft);
  await expect(store.list()).resolves.toEqual([pair]);
});

test('passes only app identities to native in launch order and preserves its result', async () => {
  const launch = jest.mocked(launcher!.launchAppPair!);
  launch.mockResolvedValueOnce('first-requested');
  const installed = { ...maps, label: 'Maps' };
  await expect(launchAppPair(installed, music)).resolves.toBe(
    'first-requested',
  );
  expect(launch).toHaveBeenCalledWith(maps, music);
});

test('enforces the five-pair creation limit without deleting pre-existing pairs above the limit', async () => {
  const { store, storage } = setup();
  for (let i = 0; i < MAX_APP_PAIRS; i++) {
    await store.create({ ...draft, name: `Pair ${i + 1}` });
  }
  storage.writeAppPairs.mockClear();
  await expect(store.create({ ...draft, name: 'Sixth' })).rejects.toThrow(
    `up to ${MAX_APP_PAIRS} App Pairs`,
  );
  expect(storage.writeAppPairs).not.toHaveBeenCalled();

  const existingSix = Array.from({ length: 6 }, (_, i) => ({
    id: `existing-${i + 1}`,
    name: `Existing ${i + 1}`,
    first: maps,
    second: music,
  }));
  const { store: overLimitStore, storage: overLimitStorage } = setup(
    encodeAppPairs(existingSix),
  );
  await expect(overLimitStore.list()).resolves.toHaveLength(6);
  expect(overLimitStorage.writeAppPairs).not.toHaveBeenCalled();
  await expect(
    overLimitStore.create({ ...draft, name: 'Seventh' }),
  ).rejects.toThrow(`up to ${MAX_APP_PAIRS} App Pairs`);
  await expect(
    overLimitStore.update('existing-1', { ...draft, name: 'Renamed' }),
  ).resolves.toMatchObject({ id: 'existing-1', name: 'Renamed' });
  await expect(overLimitStore.move('existing-6', 0)).resolves.toBe(true);
  await expect(overLimitStore.delete('existing-6')).resolves.toBe(true);
  await expect(overLimitStore.list()).resolves.toHaveLength(5);
});
