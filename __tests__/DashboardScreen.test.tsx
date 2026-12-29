import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import { VehicleEmblem } from '../src/features/dashboard/components/VehicleEmblem';
import { MediaPanel } from '../src/features/dashboard/components/MediaPanel';
import {
  Speedometer,
  type SpeedReading,
} from '../src/features/dashboard/components/Speedometer';
import { DashboardScreen } from '../src/features/dashboard/screens/DashboardScreen';

test('the simulated preview stays on the road across theme changes and has no motion buttons', async () => {
  jest.useFakeTimers();
  let tree: ReactTestRenderer;
  const control = (accessibilityLabel: string) =>
    tree.root.findByProps({ accessibilityLabel });
  const press = (label: string) =>
    act(async () => {
      control(label).props.onPress();
    });
  try {
    await act(async () => {
      tree = create(
        <SafeAreaInsetsContext.Provider
          value={{ top: 0, bottom: 24, left: 0, right: 0 }}
        >
          <ThemeProvider>
            <DashboardScreen developmentMode />
          </ThemeProvider>
        </SafeAreaInsetsContext.Provider>,
      );
    });
    expect(control('TOYOTA RUSH')).toBeDefined();
    expect(
      tree!.root
        .findAllByType(VehicleEmblem)
        .every(emblem => emblem.props.branding.emblem === undefined),
    ).toBe(true);
    await press('Skip startup animation');
    expect(JSON.stringify(tree!.toJSON())).toContain('TOYOTA RUSH');
    expect(JSON.stringify(tree!.toJSON())).toContain('Media preview');
    await press('Play');
    expect(control('Pause playback').props.onPress).toBeDefined();
    await act(async () => {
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
    expect(JSON.stringify(tree!.toJSON())).toContain('Starting drive');
    const previewStart = tree!.root.findByType(Speedometer).props.previewStart;
    expect(previewStart).toEqual(expect.any(Number));
    expect(tree!.root.findByProps({ testID: 'showroom-image' })).toBeDefined();
    expect(
      tree!.root.findAllByProps({ testID: 'start-driving-preview' }),
    ).toHaveLength(0);
    expect(
      tree!.root.findAllByProps({ testID: 'toggle-driving-motion' }),
    ).toHaveLength(0);
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(
      tree!.root.findAllByProps({ testID: 'departure-rush' }),
    ).toHaveLength(0);
    expect(JSON.stringify(tree!.toJSON())).toContain('Simulated speed');
    expect(JSON.stringify(tree!.toJSON())).not.toContain('TOYOTA RUSH');
    expect(tree!.root.findByType(Speedometer).props.previewStart).toBe(
      previewStart,
    );
    expect(
      tree!.root.findAllByProps({
        accessibilityLabel: 'Stop simulated motion',
      }),
    ).toHaveLength(0);
    expect(
      tree!.root.findAllByProps({
        accessibilityLabel: 'Resume simulated motion',
      }),
    ).toHaveLength(0);
    await press('Change theme');
    expect(
      tree!.root.findAllByProps({ testID: 'showroom-image' }),
    ).toHaveLength(0);
    expect(tree!.root.findByProps({ testID: 'vehicle-image' })).toBeDefined();
    expect(JSON.stringify(tree!.toJSON())).toContain('Simulated speed');
  } finally {
    await act(() => tree?.unmount());
    jest.useRealTimers();
  }
});

test('the normal showroom has device and media status with no preview control', async () => {
  jest.useFakeTimers();
  let tree: ReactTestRenderer | undefined;
  try {
    await act(async () => {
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
    await act(async () => {
      tree!.root.findAllByProps({ testID: 'skip-startup' })[0]?.props.onPress();
    });
    const rendered = JSON.stringify(tree!.toJSON());
    expect(rendered).toContain('Device status');
    expect(rendered).toContain('No media playing');
    expect(rendered).not.toContain('Media preview');
    expect(rendered).toContain('TOYOTA RUSH');
    expect(
      tree!.root.findAllByProps({ accessibilityLabel: 'Play' }),
    ).toHaveLength(0);
    expect(rendered).not.toContain('Toyota Rush');
    expect(
      tree!.root.findAllByProps({ testID: 'start-driving-preview' }),
    ).toHaveLength(0);
  } finally {
    await act(() => tree?.unmount());
    jest.useRealTimers();
  }
});

test('showroom keeps the speedometer hidden across both themes', async () => {
  jest.useFakeTimers();
  let tree: ReactTestRenderer | undefined;
  try {
    await act(async () => {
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
    await act(async () =>
      tree!.root.findAllByProps({ testID: 'skip-startup' })[0]?.props.onPress(),
    );
    expect(tree!.root.findAllByType(Speedometer)).toHaveLength(0);
    expect(tree!.root.findByProps({ testID: 'showroom-image' })).toBeDefined();
    await act(async () =>
      tree!.root
        .findByProps({ accessibilityLabel: 'Change theme' })
        .props.onPress(),
    );
    expect(tree!.root.findAllByType(Speedometer)).toHaveLength(0);
    expect(JSON.stringify(tree!.toJSON())).toContain('Device status');
  } finally {
    await act(() => tree?.unmount());
    jest.useRealTimers();
  }
});

test.each<{ reading: SpeedReading; label: string; speed: string }>([
  { reading: null, label: 'Speed unavailable', speed: '– –' },
  {
    reading: { kind: 'verified', kmh: -5, source: 'Test provider' },
    label: 'Speed unavailable',
    speed: '– –',
  },
  {
    reading: { kind: 'verified', kmh: 0, source: 'Test provider' },
    label: 'Test provider',
    speed: '0',
  },
])(
  'the speedometer shows $label for $reading',
  async ({ reading, label, speed }) => {
    let tree: ReactTestRenderer | undefined;
    try {
      await act(async () => {
        tree = create(
          <ThemeProvider>
            <Speedometer width={220} reading={reading} />
          </ThemeProvider>,
        );
      });
      const rendered = JSON.stringify(tree!.toJSON());
      expect(rendered).toContain(`"children":["${speed}"]`);
      expect(rendered).toContain(`"children":["${label}"]`);
    } finally {
      await act(() => tree?.unmount());
    }
  },
);

test('media shows supplied progress and exposes only available playback actions', async () => {
  jest.useFakeTimers();
  let tree: ReactTestRenderer | undefined;
  const next = jest.fn();
  try {
    await act(async () => {
      tree = create(
        <ThemeProvider>
          <MediaPanel
            compact={false}
            session={{
              title: 'Track',
              artist: 'Artist',
              playing: true,
              elapsedSeconds: 72,
              durationSeconds: 180,
              next,
            }}
          />
        </ThemeProvider>,
      );
    });
    const root = tree!.root;
    expect(
      root.findAllByProps({ accessibilityLabel: 'Pause playback' }),
    ).toHaveLength(0);
    expect(
      root.findAllByProps({ accessibilityLabel: 'Previous track' }),
    ).toHaveLength(0);
    expect(
      root.findByProps({ accessibilityLabel: 'Track progress' }).props
        .accessibilityValue,
    ).toEqual({
      min: 0,
      max: 100,
      now: 40,
      text: '1:12 of 3:00',
    });
    await act(() =>
      root.findByProps({ accessibilityLabel: 'Next track' }).props.onPress(),
    );
    expect(next).toHaveBeenCalledTimes(1);
  } finally {
    await act(() => tree?.unmount());
    jest.useRealTimers();
  }
});
