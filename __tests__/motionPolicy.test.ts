import {
  MotionPolicy,
  classifyMotion,
} from '../src/features/speed/motionPolicy';

const fix = (kmh: number, receivedAt: number, lifetime = 3000) => ({
  kmh,
  receivedAt,
  validUntil: receivedAt + lifetime,
});

test('uses the exact 3 km/h boundary and ignores invalid speeds', () => {
  expect(classifyMotion(3)).toBe('moving');
  expect(classifyMotion(2.999)).toBe('stationary');
  expect(classifyMotion(NaN)).toBe('unknown');
});
test('requires continuous movement, ignoring a single spike and repeated fixes', () => {
  const policy = new MotionPolicy();
  expect(policy.update(fix(3, 0), 0).confirmed).toBe(false);
  expect(policy.update(fix(3, 0), 0).confirmed).toBe(false);
  expect(policy.update(fix(0, 1000), 1000).confirmed).toBe(false);
  expect(policy.update(fix(3, 2000), 2000).confirmed).toBe(false);
  expect(policy.update(fix(3, 3000), 3000).confirmed).toBe(false);
  expect(policy.update(fix(3, 4000), 4000).confirmed).toBe(true);
});
test('only 60 seconds of continuous fresh stationary fixes can time out', () => {
  const policy = new MotionPolicy();
  for (let now = 0; now < 60000; now += 1000) {
    expect(policy.update(fix(2.9, now), now).timedOut).toBe(false);
  }
  expect(policy.update(fix(0, 60000), 60000).timedOut).toBe(true);
});
test.each(['missing', 'stale', 'gap', 'movement', 'lifecycle'])(
  '%s resets stationary evidence',
  kind => {
    const policy = new MotionPolicy();
    for (let now = 0; now <= 59000; now += 1000)
      policy.update(fix(0, now), now);
    if (kind === 'missing') policy.update(null, 60000);
    if (kind === 'stale') policy.update(fix(0, 56000), 60000);
    if (kind === 'movement') policy.update(fix(3, 60000), 60000);
    if (kind === 'lifecycle') policy.reset();
    expect(policy.update(fix(0, 63000), 63000).timedOut).toBe(false);
    expect(policy.update(fix(0, 64000), 64000).timedOut).toBe(false);
  },
);
test('freshness deadlines cannot establish stationarity without new fixes', () => {
  const policy = new MotionPolicy();
  const sample = fix(0, 0);
  policy.update(sample, 0);
  expect(policy.update(sample, 60000).timedOut).toBe(false);
});

test.each([30, 180, 300])('waits for the selected %s-second delay', seconds => {
  const policy = new MotionPolicy();
  const delay = seconds * 1000;
  for (let now = 0; now < delay; now += 1000) {
    expect(policy.update(fix(0, now), now, delay).timedOut).toBe(false);
  }
  expect(policy.update(fix(0, delay), delay, delay).timedOut).toBe(true);
});
