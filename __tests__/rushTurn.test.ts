import { Animated } from 'react-native';
import {
  approachAt,
  centerAt,
  exitAt,
  revealAt,
  startupDuration,
} from '../src/features/dashboard/scene/startupTiming';
import {
  atlasOffset,
  cameraAt,
  tile,
  turn,
} from '../src/features/dashboard/components/rushTurn';

test('the lamps follow the turn from screen right through center to left', () => {
  const centers = turn.left.map((left, i) => (left + turn.right[i]) / 2);
  expect(centers[0]).toBeGreaterThan(0);
  expect(centers).toContain(0);
  expect(centers[centers.length - 1]).toBeLessThan(0);
  for (let i = 1; i < centers.length; i++) {
    expect(centers[i]).toBeLessThanOrEqual(centers[i - 1]);
    expect(turn.left[i]).toBeLessThan(turn.right[i]);
    expect(turn.lampTimes[i]).toBeGreaterThan(turn.lampTimes[i - 1]);
  }
});

test('at every display tick the atlas shows one entire exposure in order', () => {
  const time = new Animated.Value(0);
  const offset = atlasOffset(time);
  // Read the JS animation graph synchronously without mounting a view.
  const read = (node: typeof offset.translateX) =>
    (node as unknown as { __getValue(): number }).__getValue();
  const frames = new Set<number>();
  for (let i = 0; i <= (exitAt * 120) / 1000; i++) {
    const t = (i * 1000) / 120;
    time.setValue(t);
    const column = -read(offset.translateX) / tile.width;
    const row = -read(offset.translateY) / tile.height;
    expect(Number.isInteger(column) && Number.isInteger(row)).toBe(true);
    const frame = row * tile.columns + column || 0;
    if (frame === 33) expect(Math.abs(t - centerAt)).toBeLessThanOrEqual(17);
    frames.add(frame);
  }
  expect([...frames]).toEqual(
    Array.from({ length: tile.rows * tile.columns }, (_, i) => i),
  );
});

const at = (ms: number) => cameraAt(ms, 1280, 720);
test('the Rush keeps approaching and steering through center without a hold', () => {
  expect(Math.abs(at(centerAt).x)).toBe(0);
  const index = turn.lampTimes.indexOf(centerAt);
  expect(turn.left[index]).toBe(-119);
  expect(turn.right[index]).toBe(119);
  const rate = (i: number) =>
    (turn.left[i] - turn.left[i + 1]) /
    (turn.lampTimes[i + 1] - turn.lampTimes[i]);
  expect(rate(index - 1)).toBeGreaterThan(0.2);
  expect(rate(index)).toBeCloseTo(rate(index - 1), 1);
  for (let t = approachAt + 20; t <= exitAt; t += 20) {
    expect(at(t).scale).toBeGreaterThan(at(t - 20).scale);
  }
  expect(at(centerAt + 50).scale - at(centerAt).scale).toBeGreaterThan(0.1);
});

test('the tyres are visible before center, then the car accelerates past the camera', () => {
  expect(at(centerAt).scale * 328).toBeGreaterThan(720 * 0.85);
  expect(at(centerAt).scale * 328).toBeLessThan(720);
  expect(at(centerAt + 150).scale * 328).toBeGreaterThan(720);
  let speed = 0;
  for (let t = centerAt + 50; t <= exitAt; t += 50) {
    const next = at(t - 50).x - at(t).x;
    expect(next).toBeGreaterThan(speed);
    speed = next;
  }
});

test.each([
  [1280, 720],
  [1024, 600],
  [1920, 720],
  [800, 480],
])(
  'only the light trail can remain before the showroom reveal at %ix%i',
  (width, height) => {
    expect(revealAt - exitAt).toBeGreaterThanOrEqual(150);
    for (const t of [exitAt, revealAt, startupDuration]) {
      const { x, scale } = cameraAt(t, width, height);
      const rightEdge = width / 2 + x + (tile.width * scale) / 2;
      expect(rightEdge).toBeLessThan(0);
    }
  },
);
