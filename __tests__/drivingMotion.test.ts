import {
  BASE_CYCLE_SECONDS,
  DrivingRoadMotion,
  resolveRoadSpeedKmh,
  speedToAnimationRate,
} from '../src/features/dashboard/scene/drivingMotion';

describe('speedToAnimationRate', () => {
  test.each([
    [null, 0],
    [undefined, 0],
    [Number.NaN, 0],
    [-10, 0],
    [0, 0],
    [10, 0.25],
    [20, 0.5],
    [40, 1.0],
    [80, 2.0],
    [120, 3.0],
    [160, 3.0],
  ])('maps %s km/h to %sx', (kmh, expected) => {
    expect(speedToAnimationRate(kmh)).toBeCloseTo(expected, 6);
  });
});

describe('resolveRoadSpeedKmh', () => {
  const verified = (kmh: number) => ({
    kind: 'verified' as const,
    kmh,
    source: 'GPS speed',
  });

  test('returns null in showroom, returning, preview, stopped driving, and stale GPS', () => {
    expect(resolveRoadSpeedKmh({ phase: 'showroom' }, verified(40))).toBeNull();
    expect(
      resolveRoadSpeedKmh({ phase: 'returning' }, verified(40)),
    ).toBeNull();
    expect(
      resolveRoadSpeedKmh(
        { phase: 'driving', motion: 'moving' },
        verified(40),
        12345,
      ),
    ).toBeNull();
    expect(
      resolveRoadSpeedKmh(
        { phase: 'driving', motion: 'stopped' },
        verified(2.5),
      ),
    ).toBeNull();
    expect(
      resolveRoadSpeedKmh({ phase: 'driving', motion: 'moving' }, null),
    ).toBeNull();
  });

  test('returns validated speed during transitioning and moving driving', () => {
    expect(resolveRoadSpeedKmh({ phase: 'transitioning' }, verified(18))).toBe(
      18,
    );
    expect(
      resolveRoadSpeedKmh({ phase: 'driving', motion: 'moving' }, verified(80)),
    ).toBe(80);
    expect(
      resolveRoadSpeedKmh({ phase: 'driving', motion: 'moving' }, verified(0)),
    ).toBe(0);
  });
});

describe('DrivingRoadMotion', () => {
  const measureTravelPerSecond = (kmh: number) => {
    const motion = new DrivingRoadMotion();
    motion.setTargetSpeedKmh(kmh);
    for (let i = 0; i < 300; i++) motion.step(1 / 60);
    let total = 0;
    let previous = motion.phase;
    for (let i = 0; i < 60; i++) {
      motion.step(1 / 60);
      let delta = motion.phase - previous;
      if (delta < 0) delta += 1;
      total += delta;
      previous = motion.phase;
    }
    return total;
  };

  test('matches mapped animation rates across 0, 10, 20, 40, 80, and 120 km/h', () => {
    expect(measureTravelPerSecond(0)).toBe(0);
    expect(measureTravelPerSecond(10)).toBeCloseTo(
      0.25 / BASE_CYCLE_SECONDS,
      2,
    );
    expect(measureTravelPerSecond(20)).toBeCloseTo(0.5 / BASE_CYCLE_SECONDS, 2);
    expect(measureTravelPerSecond(40)).toBeCloseTo(1.0 / BASE_CYCLE_SECONDS, 2);
    expect(measureTravelPerSecond(80)).toBeCloseTo(2.0 / BASE_CYCLE_SECONDS, 2);
    expect(measureTravelPerSecond(120)).toBeCloseTo(
      3.0 / BASE_CYCLE_SECONDS,
      2,
    );
    expect(measureTravelPerSecond(150)).toBeCloseTo(
      3.0 / BASE_CYCLE_SECONDS,
      2,
    );
  });

  test('gradual acceleration and deceleration track speed without resetting phase', () => {
    const motion = new DrivingRoadMotion();
    const speeds = [10, 20, 40, 80, 120, 80, 40, 20, 10, 0];
    let previousRate = 0;

    for (const kmh of speeds) {
      const phaseAtChange = motion.phase;
      motion.setTargetSpeedKmh(kmh);
      // Speed update alone must never reset phase.
      expect(motion.phase).toBe(phaseAtChange);

      for (let i = 0; i < 150; i++) motion.step(1 / 60);

      if (kmh > 0) {
        const expected = speedToAnimationRate(kmh);
        expect(motion.currentRate).toBeCloseTo(expected, 1);
      } else {
        expect(motion.currentRate).toBe(0);
        expect(motion.needsNextFrame()).toBe(false);
      }
      if (kmh === 120) expect(motion.currentRate).toBeGreaterThan(previousRate);
      previousRate = motion.currentRate;
    }
  });

  test('smooths GPS fluctuations and abrupt speed jumps without jitter', () => {
    const motion = new DrivingRoadMotion();
    motion.setTargetSpeedKmh(40);
    for (let i = 0; i < 180; i++) motion.step(1 / 60);

    // Fluctuate +/- 3 km/h at 1 Hz; smoothed rate stays tightly bounded.
    const rates: number[] = [];
    for (const kmh of [43, 38, 42, 39, 41]) {
      motion.setTargetSpeedKmh(kmh);
      for (let i = 0; i < 60; i++) {
        motion.step(1 / 60);
        rates.push(motion.currentRate);
      }
    }
    const maxStep = rates.reduce(
      (best, value, i) =>
        i === 0 ? best : Math.max(best, Math.abs(value - rates[i - 1])),
      0,
    );
    expect(maxStep).toBeLessThan(0.01);

    // Abrupt jump to 120 km/h ramps gradually instead of snapping.
    motion.setTargetSpeedKmh(120);
    motion.step(1 / 60);
    expect(motion.currentRate).toBeLessThan(1.1);
  });

  test('smoothly decelerates to zero on stale/null GPS and halts frame requests', () => {
    const motion = new DrivingRoadMotion();
    motion.setTargetSpeedKmh(60);
    for (let i = 0; i < 180; i++) motion.step(1 / 60);
    expect(motion.currentRate).toBeCloseTo(1.5, 1);

    motion.setTargetSpeedKmh(null);
    expect(motion.needsNextFrame()).toBe(true);

    // Still decelerating after 300ms.
    for (let i = 0; i < 18; i++) motion.step(1 / 60);
    expect(motion.currentRate).toBeGreaterThan(0.5);
    expect(motion.currentRate).toBeLessThan(1.5);

    // Fully stopped within 2.5s.
    for (let i = 0; i < 150; i++) motion.step(1 / 60);
    expect(motion.currentRate).toBe(0);
    expect(motion.needsNextFrame()).toBe(false);
  });

  test('preserves phase across pause/resume without integrating hidden time', () => {
    const motion = new DrivingRoadMotion();
    motion.setTargetSpeedKmh(40);
    motion.advance(1000);
    for (let i = 1; i <= 60; i++) motion.advance(1000 + i * 16);
    const phaseBeforeHide = motion.phase;

    motion.pause();
    // Returning 30 seconds later establishes a fresh clock without jumping phase.
    motion.advance(32000);
    expect(motion.phase).toBe(phaseBeforeHide);
    motion.advance(32016);
    expect(motion.phase).not.toBe(phaseBeforeHide);
  });
});
