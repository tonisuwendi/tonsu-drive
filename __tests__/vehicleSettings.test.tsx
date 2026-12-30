import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import { getVehicle } from '../src/features/dashboard/scene/sceneArtwork';
import { useLauncherPreferences } from '../src/features/settings/LauncherPreferencesProvider';
import {
  defaultPreferences,
  type LauncherPreferences,
} from '../src/features/settings/preferences';
import { VehicleSettings } from '../src/features/settings/VehicleSettings';

test('preview controls only choose artwork, while a vehicle card persists the vehicle ID', async () => {
  let preferences: LauncherPreferences | undefined;
  function PreferenceProbe() {
    ({ preferences } = useLauncherPreferences());
    return null;
  }

  let tree: ReactTestRenderer | undefined;
  const rush = getVehicle('toyota-rush');
  const bmw = getVehicle('bmw-m4-f82');
  try {
    await act(async () => {
      tree = create(
        <ThemeProvider>
          <PreferenceProbe />
          <VehicleSettings />
        </ThemeProvider>,
      );
    });
    const button = (label: string) =>
      tree!.root.findAll(
        node =>
          node.props.accessibilityLabel === label &&
          typeof node.props.onPress === 'function',
      )[0];
    const preview = () =>
      tree!.root.findAll(
        node =>
          node.props.source !== undefined &&
          node.props.accessibilityLabel?.endsWith(' preview'),
      )[0];
    expect(button(rush.name).props.accessibilityState.checked).toBe(true);
    expect(preview().props.source).toBe(rush.showroom.dark);
    await act(async () => button('Driving').props.onPress());
    await act(async () => button('Day').props.onPress());
    expect(preview().props.source).toBe(rush.driving.light);
    expect(preview().props.accessibilityLabel).toBe(
      'Toyota Rush, Driving, Day preview',
    );
    expect(preferences).toEqual(defaultPreferences);

    await act(async () => button(bmw.name).props.onPress());
    expect(preferences).toEqual({ ...defaultPreferences, vehicle: bmw.id });
    expect(button(bmw.name).props.accessibilityState.checked).toBe(true);
    expect(preview().props.source).toBe(bmw.driving.light);
    expect(preview().props.accessibilityLabel).toBe(
      'BMW M4 F82, Driving, Day preview',
    );
  } finally {
    await act(async () => tree?.unmount());
  }
});
