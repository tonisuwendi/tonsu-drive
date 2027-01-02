# Phase 6 M2.2 driving animation speed calibration

## Approved production calibration

| Vehicle     | Motion multiplier | Maximum rate | Rate at 40 km/h | Rate at 80 km/h | Cap starts at |
| ----------- | ----------------: | -----------: | --------------: | --------------: | ------------: |
| BMW M4 F82  |              1.75 |         3.5× |           1.75× |            3.5× |       80 km/h |
| Toyota Rush |               1.0 |         3.0× |           1.00× |            2.0× |      120 km/h |

Live Android driving resolves the road rate as `min(km/h ÷ 40 × motionMultiplier, maxMotionRate)`. The BMW values travel in the vehicle profile's existing road calibration. Toyota Rush uses the renderer defaults.

## Motion behavior

The reference phase cycle lasts 2.3 seconds at 1×. The rate is smoothed with a 0.55-second time constant while moving and a 0.38-second time constant toward a stop. Phase integrates the average of the previous and new rate. The integrator clamps frame steps to 100 ms, preserves phase across pauses, and stops requesting motion frames after it settles to zero. Stationary driving and an unavailable GPS reading still use the existing stop path.

The regular Driving Preview derives road travel directly from its simulated distance. During evaluation, a temporary route supplied the same simulated speed to the native speedometer and live phase integrator. The captures used the existing native road view and its visibility and motion-preference gates. The A/B/C override and evaluation route were removed after approval.

BMW's renderer uses a 1440 × 810 artwork-space road patch, calibrated lane paths and a vehicle occlusion mask. The pattern repeats three times per phase cycle. Toyota Rush uses four offset pairs of perspective stripes with different scale, opacity and position curves. An identical phase rate gives the Rush more dash passes and a different motion cue.

## Candidate rate comparison

The A/B/C comparison used a 4× cap for all three candidates. The historical baseline is the production rate Toyota Rush retains.

| Speed (km/h) | Baseline | A · 1.50× | B · 1.75× | C · 2.00× |
| -----------: | -------: | --------: | --------: | --------: |
|            0 |     0.00 |      0.00 |      0.00 |      0.00 |
|           10 |     0.25 |     0.375 |    0.4375 |      0.50 |
|           20 |     0.50 |      0.75 |     0.875 |      1.00 |
|           40 |     1.00 |      1.50 |      1.75 |      2.00 |
|           60 |     1.50 |      2.25 |     2.625 |      3.00 |
|           80 |     2.00 |      3.00 |      3.50 |      4.00 |
|          100 |     2.50 |      3.75 |      4.00 |      4.00 |

At 40 km/h the phase cycle is 2.30 seconds at the baseline, 1.53 seconds in A, 1.31 seconds in B and 1.15 seconds in C. The 4× cap starts at approximately 107 km/h in A, 91 km/h in B and 80 km/h in C.

## Owner review previews

Recorded from the native dashboard on the Android 13 ORCA emulator profile at 1280 × 720, 160 dpi in Night mode. All three candidates use the same simulated inputs and motion timing. The steady clips show matched portions of each hold, trimmed around the largest recorder gaps. The ramp clips show the continuous 0 → 40 → 80 → 40 → 0 km/h trace. The review exports cover the unrelated media card.

| Vehicle     | Steady speeds                                                                  | Acceleration and deceleration                                                      |
| ----------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| BMW M4 F82  | [A/B/C steady comparison](../previews/phase-6-m2-2/bmw-steady-comparison.mp4)  | [A/B/C ramp comparison](../previews/phase-6-m2-2/bmw-acceleration-comparison.mp4)  |
| Toyota Rush | [A/B/C steady comparison](../previews/phase-6-m2-2/rush-steady-comparison.mp4) | [A/B/C ramp comparison](../previews/phase-6-m2-2/rush-acceleration-comparison.mp4) |

[BMW Variant B at 80 and 100 km/h with 4× and 3.5× caps](../previews/phase-6-m2-2/bmw-cap-comparison.mp4).

## Cap review

At 4× the phase cycle lasts 0.575 seconds. The BMW dash pattern repeats every 0.192 seconds and the Rush pattern every 0.144 seconds. At 30 rendered frames per second that is about 5.75 and 4.31 samples per pattern, respectively. A gap around 96 ms in the BMW or 72 ms in the Rush advances half a visible pattern at 4×. Long frame gaps can therefore make the foreground stripes appear to jump or reverse. At 3.5× the BMW half-pattern interval grows to about 110 ms, beyond the 100 ms integration limit.

The owner approved **B with a 3.5× cap for the BMW**, giving a 75% increase at 40 km/h and reaching the cap at 80 km/h. At 40 km/h, Rush A and BMW C both have approximately 2.61 dash passes per second. A fixed road patch in the recordings measured about 2.59 and 2.60 passes per second, respectively. The Rush also draws longer projected streaks near the sides, so its perceived speed can differ even at that matched cadence. Toyota Rush retains its original calibration.

The raw 100 km/h recordings had median frame intervals near 17 ms. The 95th-percentile intervals were 18–19 ms for the BMW candidates and 19–31 ms for the Rush candidates. Recorder gaps reached 154 ms in one Rush run. The steady comparison uses shorter matching windows where needed. These are screen-capture measurements, and physical display timing still needs measurement on the ORCA G3.

## Final verification

- Passed 122 Kotlin tests, 325 Jest tests, TypeScript checks, and the ARM64 debug build.
- The regular BMW Driving Preview reached 40 km/h on the rebuilt Android 13 emulator app. The five archived comparison clips matched their original checksums.
- Native tests exercise the approved BMW curve at 40, 80 and 100 km/h, phase continuity during acceleration, and deceleration until zero stops frame requests. Baseline tests cover Toyota Rush's rate and cap, stale speed and visibility.
- Bridge tests cover the native calibration map, its default values, and delivery of the BMW rate and cap with the existing road artwork in both dashboard themes.
- Physical ORCA G3 verification is deferred to normal driving.
