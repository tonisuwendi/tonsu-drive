import { BackHandler, DeviceEventEmitter } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import { DockBar } from '../src/features/dashboard/components/DockBar';
import { DockScreens } from '../src/features/dock/DockScreens';
import { DashboardScreen } from '../src/features/dashboard/screens/DashboardScreen';
import { TonsuVideoScreen } from '../src/features/video/TonsuVideoScreen';
import { TonsuMusicScreen } from '../src/features/music/TonsuMusicScreen';
import { SettingsScreen } from '../src/features/settings/SettingsScreen';

jest.mock('../src/features/video/TonsuVideoScreen', () => ({
  TonsuVideoScreen: () => null,
}));
jest.mock('../src/features/music/TonsuMusicScreen', () => ({
  TonsuMusicScreen: () => null,
}));
jest.mock('../src/features/settings/SettingsScreen', () => ({
  SettingsScreen: () => null,
}));

test('Android Home closes Tonsu Video directly to the existing dashboard', async () => {
  let tree: ReactTestRenderer | undefined;
  try {
    await act(async () => {
      tree = create(
        <SafeAreaInsetsContext.Provider
          value={{ top: 0, bottom: 24, left: 0, right: 0 }}
        >
          <ThemeProvider>
            <DashboardScreen startup="skip" />
          </ThemeProvider>
        </SafeAreaInsetsContext.Provider>,
      );
    });
    const dock = tree!.root.findByType(DockBar);
    await act(async () => dock.props.onOpenBuiltIn!('tonsu-video'));
    expect(tree!.root.findByType(TonsuVideoScreen)).toBeDefined();

    await act(async () => DeviceEventEmitter.emit('TonsuLauncherHome'));
    expect(tree!.root.findAllByType(TonsuVideoScreen)).toHaveLength(0);
    expect(tree!.root.findByType(DockBar)).toBeDefined();
  } finally {
    await act(async () => tree?.unmount());
  }
});

test('Android Home closes Settings and Music without remounting the dashboard', async () => {
  let tree: ReactTestRenderer | undefined;
  try {
    await act(async () => {
      tree = create(
        <SafeAreaInsetsContext.Provider
          value={{ top: 0, bottom: 24, left: 0, right: 0 }}
        >
          <ThemeProvider>
            <DashboardScreen startup="skip" />
          </ThemeProvider>
        </SafeAreaInsetsContext.Provider>,
      );
    });
    const dashboard = tree!.root.findByType(DashboardScreen);
    const dock = tree!.root.findByType(DockBar);
    const screens = [SettingsScreen, TonsuMusicScreen];
    const open = [
      () => dock.props.onOpenSettings(),
      () => dock.props.onOpenBuiltIn('tonsu-music'),
    ];
    for (let index = 0; index < screens.length; index++) {
      await act(async () => open[index]());
      expect(tree!.root.findAllByType(screens[index])).toHaveLength(1);
      await act(async () => DeviceEventEmitter.emit('TonsuLauncherHome'));
      expect(tree!.root.findAllByType(screens[index])).toHaveLength(0);
      expect(tree!.root.findByType(DashboardScreen)).toBe(dashboard);
    }
    await act(async () => DeviceEventEmitter.emit('TonsuLauncherHome'));
    expect(tree!.root.findByType(DashboardScreen)).toBe(dashboard);
    await act(async () =>
      tree!.root
        .findByProps({ testID: 'dock-app-pairs-shortcut' })
        .props.onPress(),
    );
    expect(tree!.root.findByProps({ testID: 'app-pairs-popup' })).toBeDefined();
    await act(async () => DeviceEventEmitter.emit('TonsuLauncherHome'));
    expect(
      tree!.root.findAllByProps({ testID: 'app-pairs-popup' }),
    ).toHaveLength(0);
    expect(tree!.root.findByType(DashboardScreen)).toBe(dashboard);

    await act(async () =>
      tree!.root
        .findByProps({ accessibilityLabel: 'All Apps' })
        .props.onPress(),
    );
    expect(tree!.root.findByType(DockScreens).props.screen).toBe('apps');
    await act(async () =>
      tree!.root
        .findByProps({ testID: 'all-apps-open-app-pairs' })
        .props.onPress(),
    );
    expect(tree!.root.findByType(DockScreens).props.screen).toBeNull();
    expect(tree!.root.findByProps({ testID: 'app-pairs-popup' })).toBeDefined();
    await act(async () => DeviceEventEmitter.emit('TonsuLauncherHome'));
    expect(
      tree!.root.findAllByProps({ testID: 'app-pairs-popup' }),
    ).toHaveLength(0);
    expect(tree!.root.findByType(DashboardScreen)).toBe(dashboard);
  } finally {
    await act(async () => tree?.unmount());
  }
});

test('Back at the dashboard root is consumed by the launcher', async () => {
  const add = jest.spyOn(BackHandler, 'addEventListener');
  let tree: ReactTestRenderer | undefined;
  try {
    await act(async () => {
      tree = create(
        <SafeAreaInsetsContext.Provider
          value={{ top: 0, bottom: 24, left: 0, right: 0 }}
        >
          <ThemeProvider>
            <DashboardScreen startup="skip" />
          </ThemeProvider>
        </SafeAreaInsetsContext.Provider>,
      );
    });
    const handler = add.mock.calls.find(
      ([event]) => event === 'hardwareBackPress',
    )?.[1];
    expect(handler?.({} as never)).toBe(true);
  } finally {
    await act(async () => tree?.unmount());
    add.mockRestore();
  }
});
