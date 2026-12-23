import { Animated } from 'react-native';
import { approachAt, centerAt, exitAt } from '../scene/startupTiming';

// The approach and departure have distinct steering and wheel rotation.
// Frame 33 is head-on, already steering into the left turn.
export const tile = { width: 672, height: 368, columns: 6, rows: 11 };
const front = 33;
const last = tile.rows * tile.columns - 1;
const clamp = (n: number) => Math.max(0, Math.min(1, n));

function pose(frame: number, time: number) {
  // Match the rendered angles. Both halves share the same angular speed
  // at the head-on frame despite the faster playback on departure.
  const incoming = frame < front;
  const p = incoming
    ? (front - frame) / front
    : (frame - front) / (last - front);
  const slope =
    1.35 * (incoming ? 1 : (exitAt - centerAt) / (centerAt - approachAt));
  const yaw =
    (incoming ? -1 : 1) * (p * p * (3 - 2 * p) + slope * p * (1 - p) ** 2);
  const angle = (yaw * 35 * Math.PI) / 180;
  const center = -310 * Math.sin(angle);
  const halfSpan = 119 * Math.cos(angle);
  return {
    time,
    left: center - halfSpan,
    right: center + halfSpan,
  };
}

const poses = Array.from({ length: last + 1 }, (_, i) =>
  pose(
    i,
    i <= front
      ? approachAt + ((centerAt - approachAt) * i) / front
      : centerAt + ((exitAt - centerAt) * (i - front)) / (last - front),
  ),
);

// Compute integer indices before scaling to pixels. Even a sub-millisecond
// interpolation between tiles can expose a neighbouring row on Android.
export function atlasOffset(progress: Animated.Value) {
  const position = progress.interpolate({
    inputRange: [approachAt, centerAt, exitAt],
    outputRange: [0.5, front + 0.5, last + 0.5],
    extrapolate: 'clamp',
  });
  const frame = Animated.subtract(position, Animated.modulo(position, 1));
  const column = Animated.modulo(frame, tile.columns);
  const rowStart = Animated.subtract(frame, column);
  return {
    translateX: Animated.multiply(column, -tile.width),
    translateY: Animated.multiply(rowStart, -tile.height / tile.columns),
  };
}

export const turn = {
  lampTimes: poses.map(p => p.time),
  left: poses.map(p => p.left),
  right: poses.map(p => p.right),
};

const startScale = 0.82;
const maxScale = 4.31;
const initialZoom = 0.4;

export function cameraAt(time: number, width: number, height: number) {
  const unit = Math.min(width / 1280, height / 720);
  // One continuous push towards the camera. Only lateral travel changes
  // direction at the center, as the front wheels pull the car left.
  const travel = clamp((time - approachAt) / (exitAt - approachAt));
  const approach = clamp((time - approachAt) / (centerAt - approachAt));
  const pass = clamp((time - centerAt) / (exitAt - centerAt));
  const distance = width / 2 + ((tile.width * maxScale) / 2 + 100) * unit;
  return {
    time,
    x: -86 * unit * (1 - approach) ** 2 - distance * pass ** 3.35,
    y: (-24 + 50 * travel ** 2) * unit,
    scale:
      (startScale +
        initialZoom * travel +
        (maxScale - startScale - initialZoom) * travel ** 3.2) *
      unit,
  };
}
