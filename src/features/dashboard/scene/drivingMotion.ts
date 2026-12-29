import type { SpeedReading } from '../components/Speedometer';
import type { SceneState } from '../state/sceneMachine';

export const REFERENCE_SPEED_KMH = 40;
export const BASE_CYCLE_SECONDS = 2.3;
export const MAX_ANIMATION_RATE = 3.0;
export const SPEED_SMOOTHING_TAU_SECONDS = 0.55;
export const DECEL_TO_STOP_TAU_SECONDS = 0.38;
export const STOP_RATE_EPSILON = 0.01;
export const SETTLE_RATE_EPSILON = 0.001;
export const MAX_FRAME_DT_MS = 100;
export const MAX_FRAME_DT_SECONDS = 0.1;

export function speedToAnimationRate(kmh: number | null | undefined): number {
  if (kmh == null || !Number.isFinite(kmh) || kmh <= 0) return 0;
  return Math.min(kmh / REFERENCE_SPEED_KMH, MAX_ANIMATION_RATE);
}

/**
 * Resolves the target speed (km/h) for the live driving road animation.
 *
 * Returns null in Showroom, Returning, Preview Drive, stationary Driving,
 * or whenever GPS speed is stale/unavailable. Returning null in idle scenes
 * also keeps the prop reference-stable for memoized scene components.
 */
export function resolveRoadSpeedKmh(
  scene: SceneState,
  reading: SpeedReading,
  previewStart?: number,
): number | null {
  if (
    previewStart !== undefined ||
    scene.phase === 'showroom' ||
    scene.phase === 'returning' ||
    (scene.phase === 'driving' && scene.motion === 'stopped')
  ) {
    return null;
  }
  if (!reading || !Number.isFinite(reading.kmh) || reading.kmh < 0) {
    return null;
  }
  return reading.kmh;
}

/**
 * Mirrors DrivingRoadMotion.kt for non-Android fallback and deterministic tests.
 */
export class DrivingRoadMotion {
  phase = 0;
  currentRate = 0;
  targetRate = 0;
  private lastFrameMs: number | null = null;

  setTargetSpeedKmh(kmh: number | null | undefined) {
    this.targetRate = speedToAnimationRate(kmh);
  }

  needsNextFrame(): boolean {
    return this.currentRate > 0 || this.targetRate > 0;
  }

  pause() {
    this.lastFrameMs = null;
    if (this.targetRate === 0) {
      this.currentRate = 0;
    }
  }

  freeze() {
    this.lastFrameMs = null;
    this.currentRate = 0;
  }

  resetMotion() {
    this.lastFrameMs = null;
    this.targetRate = 0;
    this.currentRate = 0;
  }

  advance(frameTimeMs: number): number {
    const previousTime = this.lastFrameMs;
    this.lastFrameMs = frameTimeMs;
    if (previousTime === null) {
      return this.phase;
    }
    const clampedMs = Math.max(
      0,
      Math.min(MAX_FRAME_DT_MS, frameTimeMs - previousTime),
    );
    const dtSeconds = clampedMs / 1000;
    if (dtSeconds <= 0) return this.phase;
    return this.step(dtSeconds);
  }

  step(dtSeconds: number): number {
    const dt = Math.max(0, Math.min(MAX_FRAME_DT_SECONDS, dtSeconds));
    if (dt <= 0) return this.phase;
    const previousRate = this.currentRate;
    const tau =
      this.targetRate === 0
        ? DECEL_TO_STOP_TAU_SECONDS
        : SPEED_SMOOTHING_TAU_SECONDS;
    const alpha = 1 - Math.exp(-dt / tau);
    let nextRate = previousRate + (this.targetRate - previousRate) * alpha;
    if (this.targetRate === 0 && nextRate < STOP_RATE_EPSILON) {
      nextRate = 0;
    } else if (Math.abs(this.targetRate - nextRate) < SETTLE_RATE_EPSILON) {
      nextRate = this.targetRate;
    }
    this.currentRate = nextRate;
    const averageRate = (previousRate + nextRate) * 0.5;
    if (averageRate > 0) {
      this.phase = (this.phase + (averageRate / BASE_CYCLE_SECONDS) * dt) % 1;
      if (this.phase < 0) this.phase += 1;
    }
    if (!this.needsNextFrame()) {
      this.lastFrameMs = null;
    }
    return this.phase;
  }
}
