import { BackHandler, DeviceEventEmitter, TextInput } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { AppText } from '../src/components/ui/AppText';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import { createAppPairStore } from '../src/features/app-pairs/appPairs';
import { AppPairsPopup } from '../src/features/app-pairs/AppPairsPopup';
import { MAX_APP_PAIRS, encodeAppPairs } from '../src/features/app-pairs/model';
import {
  DockScreens,
  type DockController,
} from '../src/features/dock/DockScreens';
import { builtInApps, type InstalledApp } from '../src/features/dock/model';

const maps: InstalledApp = {
  kind: 'app',
  packageName: 'com.google.android.apps.maps',
  componentName: 'com.google.android.apps.maps/.MapsActivity',
  label: 'Google Maps',
  oemMusic: false,
  oemVideo: false,
  videoRestricted: false,
};

const mapsSecondary: InstalledApp = {
  kind: 'app',
  packageName: 'com.google.android.apps.maps',
  componentName: 'com.google.android.apps.maps/.NavigationActivity',
  label: 'Maps Navigation',
  oemMusic: false,
  oemVideo: false,
  videoRestricted: false,
};

const ytMusic: InstalledApp = {
  kind: 'app',
  packageName: 'com.google.android.apps.youtube.music',
  componentName: 'com.google.android.apps.youtube.music/.MainActivity',
  label: 'YouTube Music',
  oemMusic: false,
  oemVideo: false,
  videoRestricted: false,
};

const youtubeVideo: InstalledApp = {
  kind: 'app',
  packageName: 'com.google.android.youtube',
  componentName: 'com.google.android.youtube/.HomeActivity',
  label: 'YouTube',
  oemMusic: false,
  oemVideo: false,
  videoRestricted: true,
};

const tonsuMusic = builtInApps.find(app => app.id === 'tonsu-music')!;
const tonsuVideo = builtInApps.find(app => app.id === 'tonsu-video')!;

const defaultApps: InstalledApp[] = [
  maps,
  mapsSecondary,
  tonsuMusic,
  tonsuVideo,
  youtubeVideo,
  ytMusic,
];

function createMemoryStore(initial: string | null = null) {
  let raw = initial;
  const storage = {
    readAppPairs: jest.fn(async () => raw),
    writeAppPairs: jest.fn(async (value: string) => {
      raw = value;
    }),
  };
  return {
    storage,
    getRaw: () => raw,
    setRaw: (next: string | null) => {
      raw = next;
    },
    store: createAppPairStore(storage),
  };
}

function wrap(node: React.ReactElement) {
  return (
    <SafeAreaInsetsContext.Provider
      value={{ top: 24, bottom: 24, left: 0, right: 0 }}
    >
      <ThemeProvider>{node}</ThemeProvider>
    </SafeAreaInsetsContext.Provider>
  );
}

function readAllText(tree: ReactTestRenderer): string {
  return tree.root
    .findAllByType(AppText)
    .map(node => String(node.props.children))
    .join(' ');
}

test('creates, swaps, renames, reorders, and deletes pairs via compact form and on-demand picker', async () => {
  const { store } = createMemoryStore();
  const discover = jest.fn(async () => defaultApps);
  const launch = jest.fn(async () => 'requested' as const);
  let tree!: ReactTestRenderer;

  try {
    await act(async () => {
      tree = create(
        wrap(
          <AppPairsPopup
            visible
            onClose={jest.fn()}
            store={store}
            discover={discover}
            launch={launch}
            launchCooldownMs={0}
          />,
        ),
      );
    });

    expect(tree.root.findByProps({ testID: 'app-pairs-empty' })).toBeDefined();
    expect(
      tree.root.findByProps({ testID: 'app-pairs-count' }).props.children,
    ).toBe('0 of 5 saved pairs');

    // Open Create App Pair -> simplified form with no permanent app picker.
    await act(async () => {
      tree.root
        .findByProps({ testID: 'app-pairs-empty-create' })
        .props.onPress();
    });
    expect(tree.root.findByProps({ testID: 'app-pair-editor' })).toBeDefined();
    expect(
      tree.root.findAllByProps({ testID: 'app-pair-picker' }),
    ).toHaveLength(0);

    const formText = readAllText(tree);
    expect(formText).toContain('Left Application');
    expect(formText).toContain('Right Application');
    expect(formText).not.toContain('Primary');
    expect(formText).not.toContain('Adjacent');
    expect(formText).not.toContain('Slot 1');
    expect(formText).not.toContain('Slot 2');

    // Save button disabled until two distinct eligible apps are selected.
    expect(
      tree.root.findByProps({ testID: 'app-pair-save-button' }).props.disabled,
    ).toBe(true);

    // Open Left Application picker on demand.
    await act(async () => {
      tree.root.findByProps({ testID: 'app-pair-slot-left' }).props.onPress();
    });
    expect(tree.root.findByProps({ testID: 'app-pair-picker' })).toBeDefined();
    expect(readAllText(tree)).toContain('Select Left Application');

    // Tonsu Video and video-restricted YouTube must never appear.
    expect(
      tree.root.findAllByProps({
        testID: 'app-pair-picker-item-builtin:tonsu-video',
      }),
    ).toHaveLength(0);
    expect(
      tree.root.findAllByProps({
        testID: `app-pair-picker-item-${youtubeVideo.componentName}`,
      }),
    ).toHaveLength(0);

    // Pick Google Maps -> automatically returns to editor.
    await act(async () => {
      tree.root
        .findByProps({
          testID: `app-pair-picker-item-${maps.componentName}`,
        })
        .props.onPress();
    });
    expect(
      tree.root.findAllByProps({ testID: 'app-pair-picker' }),
    ).toHaveLength(0);
    expect(tree.root.findByProps({ testID: 'app-pair-editor' })).toBeDefined();

    // Open Right Application picker.
    await act(async () => {
      tree.root.findByProps({ testID: 'app-pair-slot-right' }).props.onPress();
    });
    expect(readAllText(tree)).toContain('Select Right Application');

    // Same-package secondary activity must be disabled on the right side.
    expect(
      tree.root.findByProps({
        testID: `app-pair-picker-item-${mapsSecondary.componentName}`,
      }).props.disabled,
    ).toBe(true);

    // Pick Tonsu Music -> automatically returns to editor.
    await act(async () => {
      tree.root
        .findByProps({ testID: 'app-pair-picker-item-builtin:tonsu-music' })
        .props.onPress();
    });

    // Auto-generated default name placeholder is "Google Maps + Tonsu Music".
    expect(
      tree.root.findByProps({ testID: 'app-pair-name-input' }).props
        .placeholder,
    ).toBe('Google Maps + Tonsu Music');

    // Save without typing a custom name -> uses auto-generated default.
    await act(async () => {
      tree.root.findByProps({ testID: 'app-pair-save-button' }).props.onPress();
    });

    let saved = await store.list();
    expect(saved).toHaveLength(1);
    expect(saved[0].name).toBe('Google Maps + Tonsu Music');
    expect(
      tree.root.findByProps({ testID: 'app-pairs-count' }).props.children,
    ).toBe('1 of 5 saved pairs');

    // Create a second pair with custom name typed BEFORE opening picker -> must preserve unsaved name!
    await act(async () => {
      tree.root
        .findByProps({ testID: 'app-pairs-create-button' })
        .props.onPress();
    });
    await act(async () => {
      tree.root
        .findByProps({ testID: 'app-pair-name-input' })
        .props.onChangeText('Commute Mix');
    });
    await act(async () => {
      tree.root.findByProps({ testID: 'app-pair-slot-left' }).props.onPress();
    });
    await act(async () => {
      tree.root
        .findByProps({ testID: `app-pair-picker-item-${maps.componentName}` })
        .props.onPress();
    });
    // Unsaved custom name survived picker round-trip.
    expect(
      tree.root.findByProps({ testID: 'app-pair-name-input' }).props.value,
    ).toBe('Commute Mix');

    await act(async () => {
      tree.root.findByProps({ testID: 'app-pair-slot-right' }).props.onPress();
    });
    await act(async () => {
      tree.root
        .findByProps({
          testID: `app-pair-picker-item-${ytMusic.componentName}`,
        })
        .props.onPress();
    });
    // Swapping preserves custom name verbatim.
    await act(async () => {
      tree.root.findByProps({ testID: 'app-pair-swap-button' }).props.onPress();
    });
    expect(
      tree.root.findByProps({ testID: 'app-pair-name-input' }).props.value,
    ).toBe('Commute Mix');
    // Swap back and save.
    await act(async () => {
      tree.root.findByProps({ testID: 'app-pair-swap-button' }).props.onPress();
    });
    await act(async () => {
      tree.root.findByProps({ testID: 'app-pair-save-button' }).props.onPress();
    });

    saved = await store.list();
    expect(saved.map(p => p.name)).toEqual([
      'Google Maps + Tonsu Music',
      'Commute Mix',
    ]);

    // Open overflow menu on second pair and Move Up.
    const secondId = saved[1].id;
    await act(async () => {
      tree.root
        .findByProps({ testID: `app-pair-menu-${secondId}` })
        .props.onPress();
    });
    await act(async () => {
      tree.root
        .findByProps({ testID: `app-pair-move-up-${secondId}` })
        .props.onPress();
    });

    saved = await store.list();
    expect(saved.map(p => p.name)).toEqual([
      'Commute Mix',
      'Google Maps + Tonsu Music',
    ]);

    // Edit first pair (auto-default name), swap order -> default name syncs automatically.
    const firstId = saved[1].id;
    await act(async () => {
      tree.root
        .findByProps({ testID: `app-pair-menu-${firstId}` })
        .props.onPress();
    });
    await act(async () => {
      tree.root
        .findByProps({ testID: `app-pair-edit-${firstId}` })
        .props.onPress();
    });
    await act(async () => {
      tree.root.findByProps({ testID: 'app-pair-swap-button' }).props.onPress();
    });
    expect(
      tree.root.findByProps({ testID: 'app-pair-name-input' }).props.value,
    ).toBe('Tonsu Music + Google Maps');

    await act(async () => {
      tree.root.findByProps({ testID: 'app-pair-save-button' }).props.onPress();
    });

    saved = await store.list();
    const swapped = saved.find(p => p.id === firstId)!;
    expect(swapped.first).toEqual({ kind: 'builtin', id: 'tonsu-music' });
    expect(swapped.second).toEqual({
      kind: 'app',
      packageName: maps.packageName,
      componentName: maps.componentName,
    });

    // Confirm delete: Cancel preserves pair, Confirm deletes it.
    await act(async () => {
      tree.root
        .findByProps({ testID: `app-pair-menu-${secondId}` })
        .props.onPress();
    });
    await act(async () => {
      tree.root
        .findByProps({ testID: `app-pair-delete-${secondId}` })
        .props.onPress();
    });
    expect(
      tree.root.findByProps({ testID: 'app-pair-delete-confirm' }),
    ).toBeDefined();
    await act(async () => {
      tree.root
        .findByProps({ testID: 'app-pair-delete-cancel' })
        .props.onPress();
    });
    expect(await store.list()).toHaveLength(2);

    await act(async () => {
      tree.root
        .findByProps({ testID: `app-pair-delete-${secondId}` })
        .props.onPress();
    });
    await act(async () => {
      tree.root
        .findByProps({ testID: 'app-pair-delete-confirm-button' })
        .props.onPress();
    });
    expect((await store.list()).map(p => p.id)).toEqual([firstId]);
  } finally {
    await act(async () => tree?.unmount());
  }
});

test('disables creation at five pairs while keeping edit, reorder, and delete available', async () => {
  const fivePairs = Array.from({ length: MAX_APP_PAIRS }, (_, i) => ({
    id: `pair-${i + 1}`,
    name: `Pair ${i + 1}`,
    first: {
      kind: 'app' as const,
      packageName: maps.packageName,
      componentName: maps.componentName,
    },
    second: { kind: 'builtin' as const, id: 'tonsu-music' as const },
  }));
  const { store } = createMemoryStore(encodeAppPairs(fivePairs));
  const discover = jest.fn(async () => defaultApps);
  let tree!: ReactTestRenderer;

  try {
    await act(async () => {
      tree = create(
        wrap(
          <AppPairsPopup
            visible
            onClose={jest.fn()}
            store={store}
            discover={discover}
            launch={jest.fn(async () => 'requested')}
          />,
        ),
      );
    });

    expect(
      tree.root.findByProps({ testID: 'app-pairs-count' }).props.children,
    ).toBe('5 of 5 saved pairs · Limit reached');
    expect(
      tree.root.findByProps({ testID: 'app-pairs-create-button' }).props
        .disabled,
    ).toBe(true);

    // Edit, Move Down, and Delete remain available at the limit.
    await act(async () => {
      tree.root.findByProps({ testID: 'app-pair-menu-pair-1' }).props.onPress();
    });
    expect(
      tree.root.findByProps({ testID: 'app-pair-move-down-pair-1' }).props
        .disabled,
    ).toBe(false);
    await act(async () => {
      tree.root
        .findByProps({ testID: 'app-pair-delete-pair-1' })
        .props.onPress();
    });
    await act(async () => {
      tree.root
        .findByProps({ testID: 'app-pair-delete-confirm-button' })
        .props.onPress();
    });

    expect(
      tree.root.findByProps({ testID: 'app-pairs-count' }).props.children,
    ).toBe('4 of 5 saved pairs');
    expect(
      tree.root.findByProps({ testID: 'app-pairs-create-button' }).props
        .disabled,
    ).toBe(false);
  } finally {
    await act(async () => tree?.unmount());
  }
});

test('prevents duplicate rapid launch taps and handles native launch outcomes honestly', async () => {
  jest.useFakeTimers();
  const initial = encodeAppPairs([
    {
      id: 'pair-1',
      name: 'Drive Audio',
      first: {
        kind: 'app',
        packageName: maps.packageName,
        componentName: maps.componentName,
      },
      second: { kind: 'builtin', id: 'tonsu-music' },
    },
  ]);
  const { store } = createMemoryStore(initial);
  const discover = jest.fn(async () => defaultApps);
  let resolveLaunch!: (
    value:
      | 'requested'
      | 'first-requested'
      | 'requires-12l'
      | 'video-blocked'
      | 'unavailable',
  ) => void;
  const launch = jest.fn(
    () =>
      new Promise<
        | 'requested'
        | 'first-requested'
        | 'requires-12l'
        | 'video-blocked'
        | 'unavailable'
      >(resolve => {
        resolveLaunch = resolve;
      }),
  );

  let tree!: ReactTestRenderer;
  try {
    await act(async () => {
      tree = create(
        wrap(
          <AppPairsPopup
            visible
            onClose={jest.fn()}
            store={store}
            discover={discover}
            launch={launch}
            launchCooldownMs={800}
          />,
        ),
      );
    });

    // Rapid double tap while in flight -> only 1 native launch call.
    await act(async () => {
      tree.root
        .findByProps({ testID: 'app-pair-launch-pair-1' })
        .props.onPress();
      tree.root
        .findByProps({ testID: 'app-pair-launch-pair-1' })
        .props.onPress();
    });
    expect(launch).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveLaunch('requested');
    });

    const readNoticeText = () =>
      tree.root
        .findByProps({ testID: 'app-pairs-notice' })
        .findAllByType(AppText)
        .map(node => String(node.props.children))
        .join(' ');
    const requestedText = readNoticeText();
    expect(requestedText).toContain('Launch requested for Drive Audio');
    expect(requestedText.toLowerCase()).not.toContain('opened in split');
    expect(requestedText.toLowerCase()).not.toContain('success');

    // Tap during cooldown is still blocked.
    await act(async () => {
      tree.root
        .findByProps({ testID: 'app-pair-launch-pair-1' })
        .props.onPress();
    });
    expect(launch).toHaveBeenCalledTimes(1);

    await act(async () => {
      jest.advanceTimersByTime(850);
    });
    launch.mockResolvedValueOnce('first-requested');
    await act(async () => {
      tree.root
        .findByProps({ testID: 'app-pair-launch-pair-1' })
        .props.onPress();
    });
    expect(readNoticeText()).toContain('Only the left application');

    launch.mockResolvedValueOnce('requires-12l');
    await act(async () => {
      tree.root
        .findByProps({ testID: 'app-pair-launch-pair-1' })
        .props.onPress();
    });
    expect(readNoticeText()).toContain('Android 12L');

    launch.mockResolvedValueOnce('video-blocked');
    await act(async () => {
      tree.root
        .findByProps({ testID: 'app-pair-launch-pair-1' })
        .props.onPress();
    });
    expect(readNoticeText()).toContain('Video apps cannot be launched');
  } finally {
    await act(async () => tree?.unmount());
    jest.useRealTimers();
  }
});

test('preserves temporarily unavailable apps, allows repair via edit, and never resets malformed storage', async () => {
  const unavailableId = {
    kind: 'app' as const,
    packageName: 'example.missing.radio',
    componentName: 'example.missing.radio/.Main',
  };
  const initial = encodeAppPairs([
    {
      id: 'pair-missing',
      name: 'Radio Trip',
      first: {
        kind: 'app',
        packageName: maps.packageName,
        componentName: maps.componentName,
      },
      second: unavailableId,
    },
  ]);

  const { store, storage, setRaw, getRaw } = createMemoryStore(initial);
  const discover = jest.fn(async () => [maps, tonsuMusic, ytMusic]);
  const launch = jest.fn(async () => 'requested' as const);
  let tree!: ReactTestRenderer;

  try {
    await act(async () => {
      tree = create(
        wrap(
          <AppPairsPopup
            visible
            onClose={jest.fn()}
            store={store}
            discover={discover}
            launch={launch}
          />,
        ),
      );
    });

    expect(storage.writeAppPairs).not.toHaveBeenCalled();
    expect(JSON.stringify(tree.toJSON())).toContain('App unavailable');

    // Tapping an unavailable pair warns and offers Repair instead of launching.
    await act(async () => {
      tree.root
        .findByProps({ testID: 'app-pair-launch-pair-missing' })
        .props.onPress();
    });
    expect(launch).not.toHaveBeenCalled();

    // Tap Repair -> opens editor; Save stays disabled until unavailable target is replaced.
    await act(async () => {
      tree.root
        .findByProps({ testID: 'app-pairs-notice-repair' })
        .props.onPress();
    });
    expect(
      tree.root.findByProps({ testID: 'app-pair-save-button' }).props.disabled,
    ).toBe(true);

    // Open Right Application picker, pick YouTube Music, and save.
    await act(async () => {
      tree.root.findByProps({ testID: 'app-pair-slot-right' }).props.onPress();
    });
    await act(async () => {
      tree.root
        .findByProps({
          testID: `app-pair-picker-item-${ytMusic.componentName}`,
        })
        .props.onPress();
    });
    await act(async () => {
      tree.root.findByProps({ testID: 'app-pair-save-button' }).props.onPress();
    });

    const repaired = await store.list();
    expect(repaired[0].second).toEqual({
      kind: 'app',
      packageName: ytMusic.packageName,
      componentName: ytMusic.componentName,
    });

    // Simulate malformed storage -> must display error and never write/reset.
    storage.writeAppPairs.mockClear();
    setRaw('{malformed json');
    await act(async () => tree.unmount());
    await act(async () => {
      tree = create(
        wrap(
          <AppPairsPopup
            visible
            onClose={jest.fn()}
            store={store}
            discover={discover}
            launch={launch}
          />,
        ),
      );
    });

    expect(
      tree.root.findByProps({ testID: 'app-pairs-storage-error' }),
    ).toBeDefined();
    expect(
      tree.root.findAllByProps({ testID: 'app-pairs-create-button' }),
    ).toHaveLength(0);
    expect(storage.writeAppPairs).not.toHaveBeenCalled();
    expect(getRaw()).toBe('{malformed json');

    // Once storage is fixed, Retry recovers cleanly.
    setRaw(initial);
    await act(async () => {
      tree.root
        .findByProps({ testID: 'app-pairs-storage-retry' })
        .props.onPress();
    });
    expect(
      tree.root.findByProps({ testID: 'app-pair-card-pair-missing' }),
    ).toBeDefined();
  } finally {
    await act(async () => tree?.unmount());
  }
});

test('Android Back returns from picker to editor without discarding unsaved form values', async () => {
  const addSpy = jest.spyOn(BackHandler, 'addEventListener');
  const { store } = createMemoryStore(
    encodeAppPairs([
      {
        id: 'pair-a',
        name: 'Maps + Music',
        first: {
          kind: 'app',
          packageName: maps.packageName,
          componentName: maps.componentName,
        },
        second: { kind: 'builtin', id: 'tonsu-music' },
      },
    ]),
  );
  const discover = jest.fn(async () => defaultApps);
  const onClose = jest.fn();
  const onOpenAppPairs = jest.fn();
  const closeDrawer = jest.fn();
  const dock: DockController = {
    apps: defaultApps,
    pins: [],
    loaded: true,
    busy: false,
    error: undefined,
    refresh: jest.fn(),
    update: jest.fn(),
    restore: jest.fn(),
  };

  let drawerTree!: ReactTestRenderer;
  let popupTree!: ReactTestRenderer;
  try {
    await act(async () => {
      drawerTree = create(
        wrap(
          <DockScreens
            screen="apps"
            close={closeDrawer}
            dock={dock}
            onOpenAppPairs={onOpenAppPairs}
          />,
        ),
      );
    });
    await act(async () => {
      drawerTree.root
        .findByProps({ testID: 'all-apps-open-app-pairs' })
        .props.onPress();
    });
    expect(closeDrawer).toHaveBeenCalledTimes(1);
    expect(onOpenAppPairs).toHaveBeenCalledTimes(1);

    await act(async () => {
      popupTree = create(
        wrap(
          <AppPairsPopup
            visible
            onClose={onClose}
            store={store}
            discover={discover}
            launch={jest.fn(async () => 'requested')}
          />,
        ),
      );
    });

    const latestBackHandler = () => {
      const calls = addSpy.mock.calls.filter(
        ([event]) => event === 'hardwareBackPress',
      );
      return calls[calls.length - 1]?.[1];
    };

    // Open Create editor -> enter unsaved custom name -> open Left picker -> search -> press Back.
    await act(async () => {
      popupTree.root
        .findByProps({ testID: 'app-pairs-create-button' })
        .props.onPress();
    });
    await act(async () => {
      popupTree.root
        .findByProps({ testID: 'app-pair-name-input' })
        .props.onChangeText('Weekend Drive');
    });
    await act(async () => {
      popupTree.root
        .findByProps({ testID: 'app-pair-slot-left' })
        .props.onPress();
    });
    await act(async () => {
      const search = popupTree.root.findByProps({
        testID: 'app-pair-picker-search',
      });
      expect(search.type).toBe(TextInput);
      search.props.onChangeText('music');
    });
    expect(
      popupTree.root.findAllByProps({
        testID: `app-pair-picker-item-${maps.componentName}`,
      }),
    ).toHaveLength(0);

    // Back #1 closes picker and returns to editor with unsaved custom name intact!
    await act(async () => {
      expect(latestBackHandler()?.({} as never)).toBe(true);
    });
    expect(
      popupTree.root.findAllByProps({ testID: 'app-pair-picker' }),
    ).toHaveLength(0);
    expect(
      popupTree.root.findByProps({ testID: 'app-pair-name-input' }).props.value,
    ).toBe('Weekend Drive');

    // Back #2 exits editor to collection.
    await act(async () => {
      expect(latestBackHandler()?.({} as never)).toBe(true);
    });
    expect(
      popupTree.root.findAllByProps({ testID: 'app-pair-editor' }),
    ).toHaveLength(0);
    expect(onClose).not.toHaveBeenCalled();

    // Back #3 closes AppPairsPopup.
    await act(async () => {
      expect(latestBackHandler()?.({} as never)).toBe(true);
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    expect(() => DeviceEventEmitter.emit('TonsuLauncherHome')).not.toThrow();
  } finally {
    await act(async () => {
      drawerTree?.unmount();
      popupTree?.unmount();
    });
    addSpy.mockRestore();
  }
});
