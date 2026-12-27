import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import { DockBar } from '../src/features/dashboard/components/DockBar';
import { DockScreens } from '../src/features/dock/DockScreens';
import { useDock } from '../src/features/dock/useDock';
jest.mock('../src/features/dock/useDock');
test('empty dock keeps working permanent shortcuts and has no Home button', async () => {
  const refresh = jest.fn();
  const onOpenSettings = jest.fn();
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
            <DockBar compact={false} ready onOpenSettings={onOpenSettings} />
          </ThemeProvider>
        </SafeAreaInsetsContext.Provider>,
      );
    });
    expect(
      tree!.root.findAllByProps({ accessibilityLabel: 'Home' }),
    ).toHaveLength(0);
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
