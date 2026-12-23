import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import { DashboardScreen } from '../src/features/dashboard/screens/DashboardScreen';

test('the preview remains on the road when paused, resumed or switching themes', async () => {
  jest.useFakeTimers();
  let tree: ReactTestRenderer;
  const control = (accessibilityLabel: string) =>
    tree.root.findByProps({ accessibilityLabel });
  const press = (label: string) =>
    act(() => {
      control(label).props.onPress();
    });
  try {
    await act(() => {
      tree = create(
        <SafeAreaInsetsContext.Provider
          value={{ top: 0, bottom: 24, left: 0, right: 0 }}
        >
          <ThemeProvider>
            <DashboardScreen />
          </ThemeProvider>
        </SafeAreaInsetsContext.Provider>,
      );
    });
    await press('Skip startup animation');
    await act(() => {
      for (const testID of [
        'departure-lake',
        'departure-asphalt',
        'departure-rush',
        'vehicle-image',
      ]) {
        tree.root.findByProps({ testID }).props.onLoad();
      }
    });
    await press('Start driving preview');
    expect(
      tree!.root.findByProps({ testID: 'toggle-driving-motion' }).props
        .disabled,
    ).toBe(true);
    await act(() => {
      jest.advanceTimersByTime(3000);
    });
    expect(
      tree!.root.findAllByProps({ testID: 'departure-rush' }),
    ).toHaveLength(0);
    await press('Stop simulated motion');
    await press('Change theme');
    expect(
      tree!.root.findAllByProps({ testID: 'showroom-image' }),
    ).toHaveLength(0);
    expect(tree!.root.findByProps({ testID: 'vehicle-image' })).toBeDefined();
    await press('Resume simulated motion');
    expect(control('Stop simulated motion').props.disabled).toBe(false);
  } finally {
    await act(() => tree?.unmount());
    jest.useRealTimers();
  }
});
