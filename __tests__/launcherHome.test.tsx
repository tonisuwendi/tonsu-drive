import { DeviceEventEmitter } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import { DockBar } from '../src/features/dashboard/components/DockBar';
import { DashboardScreen } from '../src/features/dashboard/screens/DashboardScreen';
import { TonsuVideoScreen } from '../src/features/video/TonsuVideoScreen';

jest.mock('../src/features/video/TonsuVideoScreen', () => ({
  TonsuVideoScreen: () => null,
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
