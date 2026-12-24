/** GPS is validated by the existing provider before reaching this policy. */
export const MOVEMENT_THRESHOLD_KMH = 3;
export const MOVEMENT_CONFIRMATION_MS = 2000;
export const STATIONARY_TIMEOUT_MS = 60_000;

export type MotionSample = {
  kmh: number;
  receivedAt: number;
  validUntil: number;
};
export type MotionClassification = 'unknown' | 'moving' | 'stationary';
export function classifyMotion(kmh: number): MotionClassification {
  if (!Number.isFinite(kmh) || kmh < 0) return 'unknown';
  return kmh >= MOVEMENT_THRESHOLD_KMH ? 'moving' : 'stationary';
}

/** Sample-driven: a deadline alone can never establish continuous stationarity. */
export class MotionPolicy {
  private previous: MotionSample | null = null;
  private movementSince: number | null = null;
  private stationarySince: number | null = null;

  reset() {
    this.previous = null;
    this.movementSince = null;
    this.stationarySince = null;
  }

  update(
    sample: MotionSample | null,
    now: number,
    stationaryTimeoutMs = STATIONARY_TIMEOUT_MS,
  ) {
    if (
      !sample ||
      classifyMotion(sample.kmh) === 'unknown' ||
      !Number.isFinite(sample.receivedAt) ||
      !Number.isFinite(sample.validUntil) ||
      sample.receivedAt > now ||
      sample.validUntil <= now
    ) {
      this.reset();
      return { motion: 'unknown' as const, confirmed: false, timedOut: false };
    }
    const previous = this.previous;
    if (previous && sample.receivedAt <= previous.receivedAt) {
      return { motion: 'unknown' as const, confirmed: false, timedOut: false };
    }
    if (!previous || previous.validUntil <= sample.receivedAt) this.reset();
    this.previous = sample;
    const motion = classifyMotion(sample.kmh);
    if (motion === 'moving') {
      // Any validated movement cancels the stop countdown immediately.
      this.stationarySince = null;
      this.movementSince ??= sample.receivedAt;
      return {
        motion,
        confirmed:
          sample.receivedAt - this.movementSince >= MOVEMENT_CONFIRMATION_MS,
        timedOut: false,
      };
    }
    this.movementSince = null;
    this.stationarySince ??= sample.receivedAt;
    return {
      motion,
      confirmed: false,
      timedOut: sample.receivedAt - this.stationarySince >= stationaryTimeoutMs,
    };
  }
}
