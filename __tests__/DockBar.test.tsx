import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import { DockBar } from '../src/features/dashboard/components/DockBar';
import { DockScreens } from '../src/features/dock/DockScreens';
import { useDock } from '../src/features/dock/useDock';
import { useLauncherPreferences } from '../src/features/settings/LauncherPreferencesProvider';
import type { ExternalInstalledApp } from '../src/features/dock/model';

jest.mock('../src/features/dock/useDock');

const sampleApps: ExternalInstalledApp[] = [
  'Maps',
  'Music',
  'Radio',
  'Phone',
  'Clock',
].map(label => ({
  kind: 'app',
  packageName: `example.${label.toLowerCase()}`,
  componentName: `example.${label.toLowerCase()}/.Main`,
  label,
  oemMusic: false,
  oemVideo: false,
  videoRestricted: false,
}));

function PreferenceToggle({
  onReady,
}: {
  onReady: (toggle: (value: boolean) => void) => void;
}) {
  const { setPreference } = useLauncherPreferences();
  onReady(value => setPreference('showAppPairsDockShortcut', value));
  return null;
}

test('empty dock keeps working fixed shortcuts including App Pairs in order and has no Home button', async () => {
  const refresh = jest.fn();
  const onOpenSettings = jest.fn();
  const onOpenAppPairs = jest.fn();
  jest.mocked(useDock).mockReturnValue({
    apps: [],
    pins: [],
    loaded: true,
    busy: false,
    error: undefined,
    refresh,
    update: jest.fn(),
    restore: jest.fn(),
  });
  let tree: ReactTestRenderer | undefined;
  try {
    await act(async () => {
      tree = create(
        <SafeAreaInsetsContext.Provider
          value={{ top: 0, bottom: 24, left: 0, right: 0 }}
        >
          <ThemeProvider>
            <DockBar
              compact={false}
              ready
              onOpenSettings={onOpenSettings}
              onOpenAppPairs={onOpenAppPairs}
            />
          </ThemeProvider>
        </SafeAreaInsetsContext.Provider>,
      );
    });
    expect(
      tree!.root.findAllByProps({ accessibilityLabel: 'Home' }),
    ).toHaveLength(0);

    // Fixed shortcut order: App Pairs -> All Apps -> Tonsu Drive Settings
    const shortcutLabels = tree!.root
      .findAll(
        node =>
          typeof node.type === 'string' &&
          node.props.accessibilityRole === 'button' &&
          ['App Pairs', 'All Apps', 'Tonsu Drive Settings'].includes(
            node.props.accessibilityLabel,
          ),
      )
      .map(node => node.props.accessibilityLabel);
    expect(shortcutLabels).toEqual([
      'App Pairs',
      'All Apps',
      'Tonsu Drive Settings',
    ]);

    await act(async () => {
      tree!.root
        .findByProps({ testID: 'dock-app-pairs-shortcut' })
        .props.onPress();
    });
    expect(onOpenAppPairs).toHaveBeenCalledTimes(1);

    await act(async () => {
      tree!.root
        .findByProps({ accessibilityLabel: 'All Apps' })
        .props.onPress();
    });
    expect(tree!.root.findByType(DockScreens).props.screen).toBe('apps');
    await act(async () => {
      tree!.root.findByType(DockScreens).props.close();
    });
    await act(async () => {
      tree!.root
        .findByProps({ accessibilityLabel: 'Tonsu Drive Settings' })
        .props.onPress();
    });
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
    expect(tree!.root.findByType(DockScreens).props.screen).toBeNull();
    expect(refresh).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => tree?.unmount());
  }
});

test('dock preserves all five pinned apps and hides App Pairs shortcut when disabled while keeping All Apps entry', async () => {
  const onOpenAppPairs = jest.fn();
  let setShowShortcut!: (value: boolean) => void;
  jest.mocked(useDock).mockReturnValue({
    apps: sampleApps,
    pins: sampleApps,
    loaded: true,
    busy: false,
    error: undefined,
    refresh: jest.fn(),
    update: jest.fn(),
    restore: jest.fn(),
  });
  let tree: ReactTestRenderer | undefined;
  try {
    await act(async () => {
      tree = create(
        <SafeAreaInsetsContext.Provider
          value={{ top: 0, bottom: 24, left: 0, right: 0 }}
        >
          <ThemeProvider>
            <PreferenceToggle
              onReady={fn => {
                setShowShortcut = fn;
              }}
            />
            <DockBar
              compact={false}
              ready
              onOpenSettings={jest.fn()}
              onOpenAppPairs={onOpenAppPairs}
            />
          </ThemeProvider>
        </SafeAreaInsetsContext.Provider>,
      );
    });

    // All 5 pinned apps + App Pairs shortcut visible by default.
    for (const app of sampleApps) {
      expect(
        tree!.root.findByProps({ accessibilityLabel: app.label }),
      ).toBeDefined();
    }
    expect(
      tree!.root.findByProps({ testID: 'dock-app-pairs-shortcut' }),
    ).toBeDefined();

    // Disable shortcut -> removed cleanly from dock.
    await act(async () => setShowShortcut(false));
    expect(
      tree!.root.findAllByProps({ testID: 'dock-app-pairs-shortcut' }),
    ).toHaveLength(0);

    // All Apps entry point still works when dock shortcut is hidden.
    await act(async () => {
      tree!.root
        .findByProps({ accessibilityLabel: 'All Apps' })
        .props.onPress();
    });
    await act(async () => {
      tree!.root
        .findByProps({ testID: 'all-apps-open-app-pairs' })
        .props.onPress();
    });
    expect(onOpenAppPairs).toHaveBeenCalledWith(sampleApps);
  } finally {
    await act(async () => tree?.unmount());
  }
});
