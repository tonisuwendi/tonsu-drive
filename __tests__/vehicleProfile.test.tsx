import { Animated, Image } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import { StartupOverlay } from '../src/features/dashboard/components/StartupOverlay';
import { VehicleStage } from '../src/features/dashboard/components/VehicleStage';
import { DepartureScene } from '../src/features/dashboard/scene/DepartureScene';
import { RoadMotionLayer } from '../src/features/dashboard/scene/RoadMotionLayer';
import {
  defaultVehicle,
  getVehicle,
  vehicles,
} from '../src/features/dashboard/scene/sceneArtwork';
import {
  departureAssets,
  startupAssets,
  type VehicleProfile,
} from '../src/features/dashboard/scene/vehicleProfile';
import {
  decodePreferences,
  encodePreferences,
} from '../src/features/settings/preferences';

const canvas = { width: 1600, height: 900 };
const fixture = {
  id: 'fixture',
  manufacturer: 'Example',
  name: 'Example Coupe',
  branding: {
    displayName: 'EXAMPLE COUPE',
    emblem: { uri: 'fixture-emblem' },
  },
  showroom: { light: { uri: 'showroom-day' }, dark: { uri: 'showroom-night' } },
  driving: { light: { uri: 'street-day' }, dark: { uri: 'street-night' } },
  scene: {
    showroom: { viewpoint: 'front-three-quarter-left', canvas },
    driving: { viewpoint: 'rear', canvas },
  },
  environment: {},
  startup: { kind: 'fade', duration: 1800, revealAt: 1050, hudAt: 1300 },
  departure: { kind: 'crossfade', duration: 400 },
  lighting: {
    driving: {
      dark: {
        channels: { rear: { periodMs: 4800, peakIntensity: 0.2 } },
        layers: [
          {
            kind: 'taillight-emission',
            source: { uri: 'taillight' },
            bounds: { x: 0.26, y: 0.46, width: 0.12, height: 0.05 },
            channel: 'rear',
          },
          {
            kind: 'ground-reflection',
            source: { uri: 'reflection' },
            bounds: { x: 0.24, y: 0.58, width: 0.16, height: 0.07 },
            channel: 'rear',
          },
        ],
      },
    },
  },
} satisfies VehicleProfile;

test('the production registry preserves Toyota Rush as default and registers BMW M4 F82', () => {
  expect(defaultVehicle).toBe('toyota-rush');
  expect(vehicles.map(vehicle => vehicle.id)).toEqual([
    'toyota-rush',
    'bmw-m4-f82',
  ]);
  const rush = getVehicle('toyota-rush');
  expect(rush).toBe(vehicles[0]);
  expect(rush.manufacturer).toBe('Toyota');
  expect(rush.branding).toEqual({ displayName: 'TOYOTA RUSH' });

  const bmw = getVehicle('bmw-m4-f82');
  expect(bmw).toBe(vehicles[1]);
  expect(bmw.manufacturer).toBe('BMW');
  expect(bmw.name).toBe('BMW M4 F82');
  expect(bmw.branding).toEqual({ displayName: 'BMW M4' });
  expect(bmw.scene).toEqual({
    showroom: {
      canvas: { width: 1440, height: 810 },
      viewpoint: 'front-three-quarter-left',
    },
    driving: {
      canvas: { width: 1440, height: 810 },
      viewpoint: 'rear',
    },
  });
  expect(bmw.environment.roadMotion).toMatchObject({
    calibration: {
      vanishingPoint: { x: 718.76, y: 279.56 },
      lanes: [
        { slope: -1.151, endY: 810 },
        { slope: 0, endY: 349.29 },
        { slope: 1.179, endY: 810 },
      ],
    },
    patches: {
      light: { source: expect.anything() },
      dark: { source: expect.anything() },
    },
  });
  expect(rush.environment.roadMotion).toBe('rush-stripes');
  expect(bmw.startup).toMatchObject({ kind: 'fade' });
  expect(bmw.startup!.revealAt).toBeGreaterThan(0);
  expect(bmw.startup!.hudAt).toBeGreaterThan(bmw.startup!.revealAt);
  expect(bmw.startup!.duration).toBeGreaterThan(bmw.startup!.hudAt);
  expect(bmw.departure).toMatchObject({ kind: 'crossfade' });
  expect(startupAssets(bmw.startup)).toEqual(['showroom']);
  expect(departureAssets(bmw.departure)).toEqual(['road']);

  const nightShowroom = bmw.lighting?.showroom?.dark;
  expect(nightShowroom?.base).toBeDefined();
  expect(nightShowroom?.layers.map(layer => layer.kind)).toEqual([
    'ground-reflection',
    'glow',
    'headlight-emission',
  ]);
  expect(
    nightShowroom?.layers.every(layer => layer.channel === 'angel-eyes'),
  ).toBe(true);
  expect(
    bmw.lighting?.showroom?.light?.layers.map(layer => layer.kind),
  ).toEqual(['headlight-emission']);
  expect(bmw.lighting?.driving?.dark?.layers.map(layer => layer.kind)).toEqual([
    'ground-reflection',
    'taillight-emission',
  ]);
  expect(bmw.lighting?.driving?.light).toBeUndefined();
  for (const scene of [
    bmw.lighting?.showroom?.dark,
    bmw.lighting?.showroom?.light,
    bmw.lighting?.driving?.dark,
  ]) {
    for (const layer of scene!.layers) {
      expect(scene!.channels[layer.channel]).toBeDefined();
      expect(layer.bounds.x).toBeGreaterThanOrEqual(0);
      expect(layer.bounds.y).toBeGreaterThanOrEqual(0);
      expect(layer.bounds.width).toBeGreaterThan(0);
      expect(layer.bounds.height).toBeGreaterThan(0);
      expect(layer.bounds.x + layer.bounds.width).toBeLessThanOrEqual(1);
      expect(layer.bounds.y + layer.bounds.height).toBeLessThanOrEqual(1);
    }
  }

  for (const vehicleId of ['toyota-rush', 'bmw-m4-f82'] as const) {
    const saved = decodePreferences(
      JSON.stringify({ version: 1, vehicle: vehicleId, theme: 'light' }),
    );
    expect(JSON.parse(encodePreferences(saved))).toMatchObject({
      version: 1,
      vehicle: vehicleId,
      theme: 'light',
      vehicleLightingAnimations: true,
    });
  }
  for (const id of ['fixture', 'bmw-m4', null, false]) {
    expect(getVehicle(id)).toBe(rush);
    expect(
      decodePreferences(JSON.stringify({ version: 1, vehicle: id })).vehicle,
    ).toBe(defaultVehicle);
  }
});

test('vehicle lighting preference persists and defaults on for invalid saved values', () => {
  const saved = decodePreferences(
    JSON.stringify({ version: 1, vehicleLightingAnimations: false }),
  );
  expect(
    decodePreferences(encodePreferences(saved)).vehicleLightingAnimations,
  ).toBe(false);
  expect(
    decodePreferences(
      JSON.stringify({ version: 1, vehicleLightingAnimations: 'false' }),
    ).vehicleLightingAnimations,
  ).toBe(true);
});

test('scene capabilities and lighting are optional and independently scoped', () => {
  const rush = getVehicle(defaultVehicle);
  const profile: VehicleProfile = fixture;
  expect(startupAssets(rush.startup)).toEqual(['showroom', 'turn', 'mask']);
  expect(departureAssets(rush.departure)).toEqual([
    'road',
    'lake',
    'asphalt',
    'atlas',
  ]);
  expect(rush.lighting).toBeUndefined();
  expect(startupAssets()).toEqual([]);
  expect(departureAssets()).toEqual([]);
  expect(startupAssets(profile.startup)).toEqual(['showroom']);
  expect(departureAssets(profile.departure)).toEqual(['road']);
  expect(profile.lighting?.showroom).toBeUndefined();
  expect(profile.lighting?.driving?.light).toBeUndefined();
  expect(
    profile.lighting?.driving?.dark?.layers.map(layer => layer.channel),
  ).toEqual(['rear', 'rear']);
});

test('a profile supplies independent scene artwork and startup branding with an optional emblem', async () => {
  let tree: ReactTestRenderer | undefined;
  const progress = new Animated.Value(0);
  const complete = jest.fn();
  const render = (branding: VehicleProfile['branding']) => (
    <ThemeProvider>
      <VehicleStage
        vehicle={fixture}
        scene={{ phase: 'showroom' }}
        introProgress={progress}
        revealing={false}
        visible
        onTransitionComplete={complete}
      />
      <StartupOverlay
        progress={progress}
        isPlaying
        transition={fixture.startup}
        branding={branding}
      />
    </ThemeProvider>
  );
  try {
    await act(async () => {
      tree = create(render(fixture.branding));
    });
    expect(
      tree!.root.findByProps({ testID: 'showroom-image' }).props.source,
    ).toEqual(fixture.showroom.dark);
    expect(
      tree!.root.findByProps({ testID: 'vehicle-image' }).props.source,
    ).toEqual(fixture.driving.dark);
    expect(tree!.root.findAllByType(DepartureScene)).toHaveLength(0);
    expect(tree!.root.findAllByType(RoadMotionLayer)).toHaveLength(0);
    expect(
      tree!.root.findByProps({ accessibilityLabel: 'EXAMPLE COUPE' }),
    ).toBeDefined();
    const hasEmblem = () =>
      tree!.root
        .findAllByType(Image)
        .some(image => image.props.source === fixture.branding.emblem);
    expect(hasEmblem()).toBe(true);
    await act(async () =>
      tree!.update(render({ displayName: 'EXAMPLE COUPE' })),
    );
    expect(
      tree!.root.findByProps({ accessibilityLabel: 'EXAMPLE COUPE' }),
    ).toBeDefined();
    expect(hasEmblem()).toBe(false);
  } finally {
    await act(async () => tree?.unmount());
  }
});

test('BMW driving uses its lighting profile and falls back to baked lanes without a native renderer', async () => {
  let tree: ReactTestRenderer | undefined;
  const bmw = getVehicle('bmw-m4-f82');
  const progress = new Animated.Value(0);
  const complete = jest.fn();
  try {
    await act(async () => {
      tree = create(
        <ThemeProvider>
          <VehicleStage
            vehicle={bmw}
            scene={{ phase: 'driving', motion: 'moving' }}
            introProgress={progress}
            revealing={false}
            visible
            speedKmh={64}
            onTransitionComplete={complete}
          />
          <StartupOverlay
            progress={progress}
            isPlaying
            transition={bmw.startup}
            branding={bmw.branding}
          />
        </ThemeProvider>,
      );
    });
    expect(
      tree!.root.findByProps({ testID: 'vehicle-image' }).props.source,
    ).toEqual(bmw.driving.dark);
    expect(tree!.root.findAllByType(DepartureScene)).toHaveLength(0);
    expect(tree!.root.findAllByType(RoadMotionLayer)).toHaveLength(0);
    expect(
      tree!.root.findByProps({ testID: 'vehicle-lighting-taillight-emission' }),
    ).toBeDefined();
    expect(
      tree!.root.findAllByProps({ testID: 'vehicle-road-clean-patch' }),
    ).toHaveLength(0);
    expect(
      tree!.root.findByProps({ accessibilityLabel: 'BMW M4' }),
    ).toBeDefined();
    expect(
      tree!.root
        .findAllByType(Image)
        .every(image => image.props.source !== undefined),
    ).toBe(true);
  } finally {
    await act(async () => tree?.unmount());
  }
});
