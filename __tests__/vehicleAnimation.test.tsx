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

jest.mock('../src/features/dashboard/native/dashboardViews', () => ({
  hasCalibratedRoad: true,
  NativePreviewRoad: 'TonsuPreviewRoad',
}));

const bmw = getVehicle('bmw-m4-f82');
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

test('showroom waits for every lighting asset and only breathes when visible after the reveal', async () => {
  const ready = jest.fn();
  const errors = jest.fn();
  const progress = new Animated.Value(0);
  const ambient = { start: jest.fn(), stop: jest.fn() };
  const loop = jest
    .spyOn(Animated, 'loop')
    .mockReturnValue(ambient as unknown as Animated.CompositeAnimation);
  const render = (
    revealing: boolean,
    visible: boolean,
    reducedMotion = false,
    forceAnimations = false,
    lightingAnimations = true,
  ) => (
    <ThemeProvider>
      <VehicleStage
        vehicle={bmw}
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
  expect(layers.map(opacity)).toEqual([1, 1, 1]);
  expect(ambient.start).toHaveBeenCalledTimes(1);
  await act(async () => tree.update(render(false, false)));
  expect(ambient.stop).toHaveBeenCalledTimes(1);
  await act(async () => tree.update(render(false, true, true)));
  expect(ambient.start).toHaveBeenCalledTimes(1);
  await act(async () => tree.update(render(false, true, true, true)));
  expect(ambient.start).toHaveBeenCalledTimes(2);

  await act(async () => tree.update(render(true, true, true, true, false)));
  expect(
    tree.root.findAllByProps({ testID: 'vehicle-lighting-base' }),
  ).toHaveLength(0);
  expect(image('showroom-image').props.source).toBe(bmw.showroom.dark);
  expect(ambient.start).toHaveBeenCalledTimes(2);
});

test('a failed welcome layer leaves the static illuminated image available', async () => {
  const ready = jest.fn();
  const error = jest.fn();
  await act(async () => {
    tree = create(
      <ThemeProvider>
        <VehicleStage
          vehicle={bmw}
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
  expect(road().props.calibration.color).toBe(0xb8c3d7);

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
  expect(road().props.calibration.color).toBe(0xf7f9fa);
  expect(road().props.active).toBe(false);
  expect(images('vehicle-road-clean-patch')).toHaveLength(0);
  expect(images('vehicle-image')[0].props.source).toBe(bmw.driving.light);
});
