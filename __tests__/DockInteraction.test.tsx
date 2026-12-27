import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import {
  PanResponder,
  TextInput,
  type GestureResponderEvent,
  type PanResponderGestureState,
} from 'react-native';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import { DockStrip } from '../src/features/dock/DockStrip';
import {
  DockScreens,
  type DockController,
} from '../src/features/dock/DockScreens';
import {
  appKey,
  builtInApps,
  type ExternalInstalledApp,
} from '../src/features/dock/model';
const apps: ExternalInstalledApp[] = ['Maps', 'Music', 'Clock'].map(label => ({
  kind: 'app',
  packageName: label,
  componentName: `${label}/.Main`,
  label,
  oemMusic: false,
  oemVideo: false,
  videoRestricted: false,
}));
const controller = (): DockController => ({
  apps,
  pins: apps,
  loaded: true,
  busy: false,
  error: undefined,
  refresh: jest.fn(),
  update: jest.fn(),
  restore: jest.fn(),
});
test('dock distinguishes tap, hold/drag/drop and cancellation without launching during drag', async () => {
  jest.useFakeTimers();
  const spy = jest.spyOn(PanResponder, 'create');
  const launch = jest.fn();
  const dock = controller();
  let tree: ReactTestRenderer | undefined;
  const event = {} as GestureResponderEvent;
  const state = { dx: 90, dy: 0 } as PanResponderGestureState;
  try {
    await act(async () => {
      tree = create(
        <ThemeProvider>
          <DockStrip apps={apps} dock={dock} compact={false} launch={launch} />
        </ThemeProvider>,
      );
    });
    const config = spy.mock.calls[0][0];
    await act(async () => {
      config.onPanResponderGrant!(event, state);
      config.onPanResponderRelease!(event, state);
    });
    expect(launch).toHaveBeenCalledTimes(1);
    launch.mockClear();
    await act(async () => {
      config.onPanResponderGrant!(event, state);
      jest.advanceTimersByTime(450);
    });
    await act(async () => {
      config.onPanResponderMove!(event, state);
      config.onPanResponderRelease!(event, state);
    });
    expect(launch).not.toHaveBeenCalled();
    expect(dock.update).toHaveBeenCalledTimes(1);
    expect(jest.mocked(dock.update).mock.calls[0][0](apps).map(appKey)).toEqual(
      [apps[1].componentName, apps[0].componentName, apps[2].componentName],
    );
    await act(async () => {
      config.onPanResponderGrant!(event, state);
      jest.advanceTimersByTime(450);
      config.onPanResponderMove!(event, state);
      config.onPanResponderTerminate!(event, state);
    });
    expect(dock.update).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => tree?.unmount());
    spy.mockRestore();
    jest.useRealTimers();
  }
});
test('drawer filters locally, shows no matches and offers remove for a pinned app', async () => {
  const dock = controller();
  let tree: ReactTestRenderer | undefined;
  try {
    await act(async () => {
      tree = create(
        <SafeAreaInsetsContext.Provider
          value={{ top: 0, bottom: 24, left: 0, right: 0 }}
        >
          <ThemeProvider>
            <DockScreens screen="apps" close={jest.fn()} dock={dock} />
          </ThemeProvider>
        </SafeAreaInsetsContext.Provider>,
      );
    });
    await act(async () => {
      tree!.root.findByType(TextInput).props.onChangeText('mAp');
    });
    expect(
      tree!.root.findAllByProps({ accessibilityLabel: 'Open Clock' }),
    ).toHaveLength(0);
    await act(async () => {
      tree!.root
        .findByProps({ accessibilityLabel: 'Open Maps' })
        .props.onLongPress();
    });
    await act(async () => {
      tree!.root
        .findByProps({ accessibilityLabel: 'Remove from Dock' })
        .props.onPress();
    });
    expect(jest.mocked(dock.update).mock.calls[0][0](apps)).toEqual(
      apps.slice(1),
    );
    await act(async () => {
      tree!.root.findByType(TextInput).props.onChangeText('no match');
    });
    expect(
      tree!.root.findAllByProps({ children: 'No matching apps' }).length,
    ).toBeGreaterThan(0);
  } finally {
    await act(async () => tree?.unmount());
  }
});
test('upward drag shows Remove, removes only on release, and restores when pulled back or cancelled', async () => {
  jest.useFakeTimers();
  const spy = jest.spyOn(PanResponder, 'create');
  const launch = jest.fn();
  const dock = controller();
  let tree: ReactTestRenderer | undefined;
  const event = {} as GestureResponderEvent;
  const up = { dx: 15, dy: -90 } as PanResponderGestureState;
  const back = { dx: 15, dy: -10 } as PanResponderGestureState;
  try {
    await act(async () => {
      tree = create(
        <ThemeProvider>
          <DockStrip apps={apps} dock={dock} compact={false} launch={launch} />
        </ThemeProvider>,
      );
    });
    const config = spy.mock.calls[0][0];
    await act(async () => {
      config.onPanResponderGrant!(event, up);
      jest.advanceTimersByTime(450);
      config.onPanResponderMove!(event, up);
    });
    expect(
      tree!.root.findAllByProps({ children: 'Remove' }).length,
    ).toBeGreaterThan(0);
    expect(dock.update).not.toHaveBeenCalled();
    await act(async () => {
      config.onPanResponderMove!(event, back);
      config.onPanResponderRelease!(event, back);
    });
    expect(dock.update).not.toHaveBeenCalled();
    const across = { dx: 90, dy: -10 } as PanResponderGestureState;
    await act(async () => {
      config.onPanResponderGrant!(event, up);
      jest.advanceTimersByTime(450);
      config.onPanResponderMove!(event, up);
      config.onPanResponderMove!(event, across);
      config.onPanResponderRelease!(event, across);
    });
    expect(jest.mocked(dock.update).mock.calls[0][0](apps).map(appKey)).toEqual(
      [apps[1].componentName, apps[0].componentName, apps[2].componentName],
    );
    jest.mocked(dock.update).mockClear();
    await act(async () => {
      config.onPanResponderGrant!(event, up);
      jest.advanceTimersByTime(450);
      config.onPanResponderMove!(event, up);
      config.onPanResponderTerminate!(event, up);
    });
    expect(dock.update).not.toHaveBeenCalled();
    await act(async () => {
      config.onPanResponderGrant!(event, up);
      jest.advanceTimersByTime(450);
      config.onPanResponderMove!(event, up);
      config.onPanResponderMove!(event, across);
      config.onPanResponderRelease!(event, across);
    });
    expect(jest.mocked(dock.update).mock.calls[0][0](apps).map(appKey)).toEqual(
      [apps[1].componentName, apps[0].componentName, apps[2].componentName],
    );
    jest.mocked(dock.update).mockClear();
    await act(async () => {
      config.onPanResponderGrant!(event, up);
      jest.advanceTimersByTime(450);
      config.onPanResponderMove!(event, up);
      config.onPanResponderRelease!(event, up);
    });
    expect(dock.update).toHaveBeenCalledTimes(1);
    expect(jest.mocked(dock.update).mock.calls[0][0](apps)).toEqual(
      apps.slice(1),
    );
    expect(launch).not.toHaveBeenCalled();
  } finally {
    await act(async () => tree?.unmount());
    spy.mockRestore();
    jest.useRealTimers();
  }
});
test('small movement during a hold still starts dragging, and an upward pull can start before the hold timer', async () => {
  jest.useFakeTimers();
  const spy = jest.spyOn(PanResponder, 'create');
  const launch = jest.fn();
  const dock = controller();
  let tree: ReactTestRenderer | undefined;
  const event = {} as GestureResponderEvent;
  try {
    await act(async () => {
      tree = create(
        <ThemeProvider>
          <DockStrip apps={apps} dock={dock} compact={false} launch={launch} />
        </ThemeProvider>,
      );
    });
    const config = spy.mock.calls[0][0];
    await act(async () => {
      config.onPanResponderGrant!(event, {
        dx: 0,
        dy: 0,
      } as PanResponderGestureState);
      config.onPanResponderMove!(event, {
        dx: 12,
        dy: -8,
      } as PanResponderGestureState);
      jest.advanceTimersByTime(350);
    });
    await act(async () => {
      config.onPanResponderMove!(event, {
        dx: 90,
        dy: -8,
      } as PanResponderGestureState);
      config.onPanResponderRelease!(event, {
        dx: 90,
        dy: -8,
      } as PanResponderGestureState);
    });
    expect(dock.update).toHaveBeenCalledTimes(1);
    expect(launch).not.toHaveBeenCalled();
    jest.mocked(dock.update).mockClear();
    await act(async () => {
      config.onPanResponderGrant!(event, {
        dx: 0,
        dy: 0,
      } as PanResponderGestureState);
      config.onPanResponderMove!(event, {
        dx: 3,
        dy: -25,
      } as PanResponderGestureState);
      config.onPanResponderMove!(event, {
        dx: 3,
        dy: -90,
      } as PanResponderGestureState);
      config.onPanResponderRelease!(event, {
        dx: 3,
        dy: -90,
      } as PanResponderGestureState);
    });
    expect(dock.update).toHaveBeenCalledTimes(1);
    expect(jest.mocked(dock.update).mock.calls[0][0](apps)).toEqual(
      apps.slice(1),
    );
    expect(launch).not.toHaveBeenCalled();
  } finally {
    await act(async () => tree?.unmount());
    spy.mockRestore();
    jest.useRealTimers();
  }
});

test('a full dock lets the driver choose which slot Tonsu Video replaces', async () => {
  const music = builtInApps.find(app => app.id === 'tonsu-music')!;
  const video = builtInApps.find(app => app.id === 'tonsu-video')!;
  const phone = {
    ...apps[0],
    label: 'Phone',
    packageName: 'Phone',
    componentName: 'Phone/.Main',
  };
  const pins = [...apps, music, phone];
  const dock = { ...controller(), pins, apps: [...pins, video] };
  let tree!: ReactTestRenderer;
  const press = (label: string, method = 'onPress') =>
    tree.root.findByProps({ accessibilityLabel: label }).props[method]();
  try {
    await act(async () => {
      tree = create(
        <SafeAreaInsetsContext.Provider
          value={{ top: 0, bottom: 24, left: 0, right: 0 }}
        >
          <ThemeProvider>
            <DockScreens screen="apps" close={jest.fn()} dock={dock} />
          </ThemeProvider>
        </SafeAreaInsetsContext.Provider>,
      );
    });
    await act(async () => press('Open Tonsu Video', 'onLongPress'));
    await act(async () => press('Add to Dock'));
    expect(dock.update).not.toHaveBeenCalled();
    await act(async () => press('Cancel'));
    expect(dock.update).not.toHaveBeenCalled();

    await act(async () => press('Open Tonsu Video', 'onLongPress'));
    await act(async () => press('Add to Dock'));
    await act(async () => press('Replace Clock'));
    const change = jest.mocked(dock.update).mock.calls[0][0];
    expect(change(pins).map(appKey)).toEqual([
      'Maps/.Main',
      'Music/.Main',
      'builtin:tonsu-video',
      'builtin:tonsu-music',
      'Phone/.Main',
    ]);
  } finally {
    await act(async () => tree.unmount());
  }
});
