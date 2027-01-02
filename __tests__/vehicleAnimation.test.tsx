import { Animated, Image, StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { ThemeProvider, useTheme } from '../src/design-system/ThemeProvider';
import { ShowroomScene } from '../src/features/dashboard/components/ShowroomScene';
import { VehicleStage } from '../src/features/dashboard/components/VehicleStage';
import {
  coverArtwork,
  artworkLayerStyle,
} from '../src/features/dashboard/scene/artworkGeometry';
import { getVehicle } from '../src/features/dashboard/scene/sceneArtwork';
import type { VehicleProfile } from '../src/features/dashboard/scene/vehicleProfile';

jest.mock('../src/features/dashboard/native/dashboardViews', () => ({
  hasCalibratedRoad: true,
  NativePreviewRoad: 'TonsuPreviewRoad',
  NativeShowroomLighting: 'TonsuShowroomLighting',
  NativeStartupVideo: 'TonsuStartupVideo',
}));

const bmw = getVehicle('bmw-m4-f82');
const fadeWithLighting: VehicleProfile = {
  ...bmw,
  lighting: {
    showroom: {
      dark: {
        base: bmw.showroom.dark,
        channels: { lamps: { periodMs: 0, peakIntensity: 1 } },
        layers: (
          ['headlight-emission', 'glow', 'ground-reflection'] as const
        ).map(kind => ({
          kind,
          source: bmw.showroom.dark,
          bounds: { x: 0.25, y: 0.4, width: 0.5, height: 0.5 },
          channel: 'lamps',
        })),
      },
    },
  },
  startup: {
    kind: 'fade',
    duration: 3500,
    revealAt: 1100,
    hudAt: 2520,
    lighting: { startAt: 1650, fullAt: 2540 },
  },
};
const complete = jest.fn();
let tree: ReactTestRenderer;

afterEach(async () => {
  await act(() => tree?.unmount());
  jest.restoreAllMocks();
});

test('cover crop places a layer in uncropped artwork coordinates', () => {
  const canvas = bmw.scene.showroom.canvas;
  const frame = coverArtwork(canvas, 800, 720);
  expect(frame).toEqual({ x: -240, y: 0, width: 1280, height: 720 });
  expect(
    artworkLayerStyle(frame, { x: 0.25, y: 0.5, width: 0.25, height: 0.125 }),
  ).toEqual({
    position: 'absolute',
    left: 80,
    top: 360,
    width: 320,
    height: 90,
  });
});

test('a fade profile with welcome layers gates the idle renderer on motion and visibility', async () => {
  const ready = jest.fn();
  const errors = jest.fn();
  const progress = new Animated.Value(0);
  const loop = jest.spyOn(Animated, 'loop');
  const render = (
    revealing: boolean,
    visible: boolean,
    reducedMotion = false,
    forceAnimations = false,
    lightingAnimations = true,
  ) => (
    <ThemeProvider>
      <VehicleStage
        vehicle={fadeWithLighting}
        scene={{ phase: 'showroom' }}
        introProgress={progress}
        revealing={revealing}
        visible={visible}
        reducedMotion={reducedMotion}
        forceAnimations={forceAnimations}
        lightingAnimations={lightingAnimations}
        onStartupAssetReady={ready}
        onStartupAssetError={errors}
        onTransitionComplete={complete}
      />
    </ThemeProvider>
  );
  await act(async () => {
    tree = create(render(true, true));
  });
  const image = (id: string) =>
    tree.root.findByType(ShowroomScene).findByProps({ testID: id });
  const layers = ['headlight-emission', 'glow', 'ground-reflection'];
  await act(async () => {
    image('showroom-image').props.onLoad();
    image('vehicle-lighting-base').props.onLoad();
    for (const layer of layers.slice(0, -1)) {
      image('vehicle-lighting-' + layer).props.onLoad();
    }
  });
  expect(ready).not.toHaveBeenCalled();
  await act(async () =>
    image('vehicle-lighting-ground-reflection').props.onLoad(),
  );
  expect(ready).toHaveBeenCalledWith('showroom');
  expect(errors).not.toHaveBeenCalled();
  expect(loop).not.toHaveBeenCalled();
  expect(tree.root.findAllByProps({ testID: 'showroom-ambience' })).toEqual([]);

  const opacity = (layer: string) =>
    (
      StyleSheet.flatten(image('vehicle-lighting-' + layer).props.style)
        .opacity as unknown as {
        __getValue(): number;
      }
    ).__getValue();
  expect(layers.map(opacity)).toEqual([0, 0, 0]);
  await act(async () => progress.setValue(2100));
  expect(opacity('headlight-emission')).toBeGreaterThan(0);
  expect(opacity('headlight-emission')).toBeLessThan(1);
  expect(layers.map(opacity)).toEqual(
    Array(3).fill(opacity('headlight-emission')),
  );

  await act(async () => {
    progress.setValue(bmw.startup!.duration);
    tree.update(render(false, true));
  });
  const ambient = () => image('showroom-ambience').props;
  expect(ambient()).toMatchObject({ theme: 'dark', active: true });
  expect(tree.root.findAllByProps({ testID: 'vehicle-lighting-base' })).toEqual(
    [],
  );
  await act(async () => tree.update(render(false, false)));
  expect(ambient().active).toBe(false);
  await act(async () => tree.update(render(false, true, true)));
  expect(ambient().active).toBe(false);
  await act(async () => tree.update(render(false, true, true, true)));
  expect(ambient().active).toBe(true);

  await act(async () => tree.update(render(false, true, true, true, false)));
  expect(tree.root.findAllByProps({ testID: 'showroom-ambience' })).toEqual([]);
  expect(image('showroom-image').props.source).toBe(bmw.showroom.dark);

  ready.mockClear();
  await act(async () => tree.update(render(true, true)));
  expect(ready).not.toHaveBeenCalled();
  await act(async () => {
    image('vehicle-lighting-base').props.onLoad();
    for (const layer of layers)
      image('vehicle-lighting-' + layer).props.onLoad();
  });
  expect(ready).toHaveBeenCalledWith('showroom');
  await act(async () => tree.update(render(true, true, true, true, false)));
  expect(
    tree.root.findAllByProps({ testID: 'vehicle-lighting-base' }),
  ).toHaveLength(0);
  expect(image('showroom-image').props.source).toBe(bmw.showroom.dark);
  expect(loop).not.toHaveBeenCalled();
});

test('BMW ambience waits for the displayed theme to load and unmounts on a vehicle change', async () => {
  let toggleTheme: () => void;
  function ThemeControl() {
    ({ toggleTheme } = useTheme());
    return null;
  }
  const progress = new Animated.Value(3500);
  const render = (vehicle = bmw) => (
    <ThemeProvider>
      <ThemeControl />
      <VehicleStage
        vehicle={vehicle}
        scene={{ phase: 'showroom' }}
        introProgress={progress}
        revealing={false}
        visible
        onTransitionComplete={complete}
      />
    </ThemeProvider>
  );
  await act(async () => {
    tree = create(render());
  });
  const scene = () => tree.root.findByType(ShowroomScene);
  const ambient = () => scene().findByProps({ testID: 'showroom-ambience' });
  await act(async () =>
    scene().findByProps({ testID: 'showroom-image' }).props.onLoad(),
  );
  expect(ambient().props).toMatchObject({ theme: 'dark', active: true });
  await act(async () => toggleTheme());
  expect(ambient().props).toMatchObject({ theme: 'dark', active: false });
  await act(async () => {
    const light = scene()
      .findAllByProps({ testID: 'showroom-image' })
      .find(node => node.props.source === bmw.showroom.light);
    light!.props.onLoad();
  });
  expect(ambient().props).toMatchObject({ theme: 'light', active: true });
  await act(async () => tree.update(render(getVehicle('toyota-rush'))));
  expect(scene().findAllByProps({ testID: 'showroom-ambience' })).toEqual([]);
});

test('cinematic waits for static artwork and only mounts the Showroom loop for the handoff', async () => {
  const ready = jest.fn();
  const events = jest.fn();
  const progress = new Animated.Value(0);
  const render = (awaitingShowroom: boolean, decorative = true) => (
    <ThemeProvider>
      <VehicleStage
        vehicle={bmw}
        scene={{ phase: 'showroom' }}
        introProgress={progress}
        revealing
        visible
        lightingAnimations={decorative}
        cinematicRun={{
          id: 3,
          asset: decorative ? 'bmw_startup_night_on' : 'bmw_startup_night_off',
          awaitingShowroom,
        }}
        onStartupPlayback={events}
        onStartupAssetReady={ready}
        onTransitionComplete={complete}
      />
    </ThemeProvider>
  );
  await act(async () => {
    tree = create(render(false));
  });
  const stage = () => tree.root.findByType(VehicleStage);
  await act(async () =>
    stage().findByProps({ testID: 'showroom-image' }).props.onLoad(),
  );
  expect(ready).toHaveBeenCalledWith('showroom');
  expect(
    stage().findByProps({ testID: 'startup-video' }).props.onStartupPlayback,
  ).toBe(events);
  expect(stage().findByProps({ testID: 'startup-video' }).props.syncAtMs).toBe(
    8260,
  );
  expect(
    stage().findAllByProps({ testID: 'vehicle-lighting-base' }),
  ).toHaveLength(0);
  expect(stage().findAllByProps({ testID: 'showroom-ambience' })).toHaveLength(
    0,
  );

  await act(async () => tree.update(render(true)));
  expect(
    stage().findByProps({ testID: 'showroom-ambience' }).props,
  ).toMatchObject({
    active: true,
    theme: 'dark',
    handoffRunId: 3,
    onStartupPlayback: events,
  });
  await act(async () => tree.update(render(false, false)));
  expect(stage().findAllByProps({ testID: 'showroom-ambience' })).toHaveLength(
    0,
  );
  expect(stage().findByProps({ testID: 'showroom-image' }).props.source).toBe(
    bmw.showroom.dark,
  );
});

test('a failed fade welcome layer leaves the static illuminated image available', async () => {
  const ready = jest.fn();
  const error = jest.fn();
  await act(async () => {
    tree = create(
      <ThemeProvider>
        <VehicleStage
          vehicle={fadeWithLighting}
          scene={{ phase: 'showroom' }}
          introProgress={new Animated.Value(1700)}
          revealing
          visible
          onStartupAssetReady={ready}
          onStartupAssetError={error}
          onTransitionComplete={complete}
        />
      </ThemeProvider>,
    );
  });
  await act(async () => {
    tree.root.findByProps({ testID: 'showroom-image' }).props.onLoad();
    tree.root.findByProps({ testID: 'vehicle-lighting-glow' }).props.onError();
  });
  expect(error).toHaveBeenCalledWith('showroom');
  expect(ready).not.toHaveBeenCalled();
  expect(
    tree.root.findAllByProps({ testID: 'vehicle-lighting-base' }),
  ).toHaveLength(0);
  expect(tree.root.findByProps({ testID: 'showroom-image' }).props.source).toBe(
    bmw.showroom.dark,
  );
});

test('driving keeps its loaded theme until the new image and patch settle, with a baked-lane fallback', async () => {
  let toggleTheme: () => void;
  function ThemeControl() {
    ({ toggleTheme } = useTheme());
    return null;
  }
  const render = (lightingAnimations = true) => (
    <ThemeProvider>
      <ThemeControl />
      <VehicleStage
        vehicle={bmw}
        scene={{ phase: 'driving', motion: 'moving' }}
        introProgress={new Animated.Value(bmw.startup!.duration)}
        revealing={false}
        visible
        speedKmh={64}
        lightingAnimations={lightingAnimations}
        onTransitionComplete={complete}
      />
    </ThemeProvider>
  );
  await act(async () => {
    tree = create(render());
  });
  const images = (id: string) =>
    tree.root.findAllByType(Image).filter(node => node.props.testID === id);
  const road = () =>
    tree.root.findByProps({ testID: 'vehicle-calibrated-road' });
  expect(road().props.active).toBe(false);
  await act(async () => {
    images('vehicle-image')[0].props.onLoad();
    images('vehicle-road-clean-patch')[0].props.onLoad();
  });
  expect(road().props.active).toBe(true);
  expect(road().props.speedKmh).toBe(64);
  expect(road().props.calibration).toMatchObject({
    color: 0xb8c3d7,
    motionMultiplier: 1.75,
    maxMotionRate: 3.5,
  });

  expect(images('vehicle-lighting-taillight-emission')).toHaveLength(1);
  await act(async () => tree.update(render(false)));
  expect(images('vehicle-lighting-taillight-emission')).toHaveLength(0);
  expect(road().props.active).toBe(true);
  expect(road().props.speedKmh).toBe(64);

  await act(async () => toggleTheme());
  const [, lightImage] = images('vehicle-image');
  const [, lightPatch] = images('vehicle-road-clean-patch');
  expect(road().props.calibration.color).toBe(0xb8c3d7);
  await act(async () => lightImage.props.onLoad());
  expect(road().props.calibration.color).toBe(0xb8c3d7);
  await act(async () => lightPatch.props.onError());
  expect(road().props.calibration).toMatchObject({
    color: 0xf7f9fa,
    motionMultiplier: 1.75,
    maxMotionRate: 3.5,
  });
  expect(road().props.active).toBe(false);
  expect(images('vehicle-road-clean-patch')).toHaveLength(0);
  expect(images('vehicle-image')[0].props.source).toBe(bmw.driving.light);
});

test('wake preparation leaves the static artwork under one startup video and no Showroom decoder', async () => {
  const progress = new Animated.Value(0);
  const events = jest.fn();
  const render = (wakeStartup: boolean, wakePreparing: boolean) => (
    <ThemeProvider>
      <VehicleStage
        vehicle={bmw}
        scene={{ phase: 'showroom' }}
        introProgress={progress}
        revealing
        visible
        wakeStartup={wakeStartup}
        wakePreparing={wakePreparing}
        cinematicRun={{
          id: 1,
          asset: 'bmw_startup_night_on',
          awaitingShowroom: false,
        }}
        onStartupPlayback={events}
        onTransitionComplete={complete}
      />
    </ThemeProvider>
  );
  await act(async () => {
    tree = create(render(true, true));
  });
  const videos = () => tree.root.findAllByProps({ testID: 'startup-video' });
  const backdrop = () => StyleSheet.flatten(videos()[0].parent?.props.style);
  expect(videos()).toHaveLength(1);
  expect(videos()[0].props.wakeStartup).toBe(true);
  expect(backdrop()?.backgroundColor).toBeUndefined();
  expect(tree.root.findByProps({ testID: 'showroom-image' }).props.source).toBe(
    bmw.showroom.dark,
  );
  expect(
    tree.root.findAllByProps({ testID: 'showroom-ambience' }),
  ).toHaveLength(0);

  await act(async () => tree.update(render(true, false)));
  expect(backdrop()?.backgroundColor).toBe('#000');
  expect(videos()).toHaveLength(1);
  await act(async () => tree.update(render(false, false)));
  expect(videos()[0].props.wakeStartup).toBe(false);
  expect(backdrop()?.backgroundColor).toBe('#000');
});
