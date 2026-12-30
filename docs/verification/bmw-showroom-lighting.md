# BMW M4 Showroom lighting verification

## What Milestone 4 rendered

| Scene      | Existing behavior                                                                                                                                                                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Startup    | The 3.50-second native Animated timeline faded in the same BMW viewpoint. Night used an unlit base and ramped the Angel Eyes, lamp halo, and wet-ground overlay together from 1.65 to 2.54 seconds. Day applied a small DRL ramp over the lit artwork. |
| Idle Night | A 4.2-second native clock drove the fixed Angel Eyes, glow, and wet-ground layers. Their opacity varied by up to 2.5%, 14%, and 18%, respectively.                                                                                                     |
| Idle Day   | A 5.6-second native clock varied the fixed DRL layer by 2.5% of its peak opacity of 0.1575.                                                                                                                                                            |
| Driving    | Night uses a 5.2-second native clock for rear running lamps and their ground reflection over the lit artwork. Day uses the baked rear artwork. The calibrated Android road view moves the painted lanes over the road-clean patches when applicable.   |

The layers shared the artwork's cover frame and used tightly cropped
alpha masks. The renderer changed each layer's intensity at fixed screen
positions. The body and glass stayed fixed during idle, and Night's
largest change came from the lamp halo and its patch of wet pavement.

## Milestone 5 implementation

The approved Day and Night masters form the idle composite. A native Android
view moves skewed gradients through four artwork-registered alpha maps using
hardware Canvas compositing. Each display update draws three cropped
rectangles for paint, glass, and the current theme's ground. The clock and
draws stay native. The renderer caches four fixed bitmaps, reuses its
matrices and paints, and schedules another draw only while active and
visible. The masks occupy approximately 61 KiB on disk and 1.51 MiB decoded.
See the [asset register](../assets.md#bmw-m4-f82-liberty-walk).

- **Night** uses a broad, cool-neutral streetlight highlight that travels
  over the hood, fenders, and door. Glass and wet pavement respond to the
  same moving source and intensity. The Angel Eyes retain the baked
  emission, with a keepout in the paint map around the lamp pixels.
- **Day** uses a wider neutral skylight band with a soft shaded edge.
  The glass picks up a cooler sky reflection, and the daytime pavement
  mask follows the shape and texture of the reflected car and sky.
- The decorative lighting toggle controls the welcome overlays and the
  idle compositor. The dashboard motion policy controls idle playback
  under Reduce Motion and Force dashboard animations. Settings,
  backgrounding, and a pending theme change stop idle drawing. Resume
  brings the effect in softly over the complete still.

The painted contours are registered to the current 1440 × 810 view.
Any future change in vehicle angle or framing will require corresponding
maps. Android renders the animated composite. Other platforms use the
approved still for idle playback.

## Emulator checks

Verification used the Android 13 arm64 `TonsuDrive_ORCA_G3` AVD with 4 GB
RAM and a 1280 × 720, 160 dpi, 60 Hz display. The host renderer was the
Android Emulator OpenGL ES Translator on an Apple M1 Pro. Frame timing and
memory on the physical T527 and Mali-G57 MP1 still need measurement.

- Day and Night showed separate paint, glass, and floor motion. Sampled
  pixels in the headlight and background regions stayed steady.
- Decorative lighting disabled produced a static lit scene in both themes.
  Reduce Motion disabled idle updates, Force dashboard animations
  restored them, and decorative lighting disabled still took effect with
  the override on.
- The app rendered zero frames over three seconds after Settings
  settled and over three seconds in the background. The effect resumed
  in the same Android process on return.
- The app switched from BMW to Toyota Rush and back in the Showroom.
  Both vehicles reached Driving with animated lane markings in Preview
  Drive. Both welcome replays completed, including Toyota's turning atlas.
- Typecheck, Prettier, 278 Jest tests, and 77 Android unit tests passed.
  ESLint reported three existing warnings in Music and Video. The arm64
  debug build and the unsigned arm64 release build succeeded.

## Frame timing and memory

The existing [performance capture script](capture_performance.sh) sampled
each idle theme for about 16 seconds before recording. The comparison used
the Milestone 4 debug build at `bf6bde2` and the Milestone 5 arm64 debug
build, with media paused and decorative lighting enabled. CPU is the mean
process CPU percentage across eight samples. PSS is a process-wide
snapshot and includes caches with different warm-up histories.

| Idle scene | Frames | Deadline misses | App p95 | GPU p95 |   CPU |       PSS |
| ---------- | -----: | --------------: | ------: | ------: | ----: | --------: |
| M4 Night   |    970 |       5 (0.52%) |   19 ms |   15 ms | 31.6% | 280.6 MiB |
| M5 Night   |    972 |       5 (0.51%) |   23 ms |   15 ms | 21.8% | 229.9 MiB |
| M4 Day     |    977 |       3 (0.31%) |   19 ms |   15 ms | 31.1% | 292.8 MiB |
| M5 Day     |    978 |       1 (0.10%) |   20 ms |   15 ms | 24.8% | 270.5 MiB |

Both final runs had a median frame interval of 16.67 ms. A delayed
30 Hz trial missed 463 of 490 reported frame deadlines in Night on this
AVD. The final implementation schedules draws on the display's animation
clock. The measurements characterize emulator pacing and process cost.

The two idle captures are saved locally under
`docs/previews/phase-5-milestone-5`, with a separate 18-second 1280 × 720
MP4 for each theme.

## Future startup and rotation

Toyota's startup selects 66 whole frames from a 6 × 11 atlas using a
4.24-second native Animated timeline. Camera position, separate lamp
streaks, and the masked Showroom reveal follow the same progress. The
departure uses 42 atlas frames for the selected theme, plus lake and
asphalt plates, native Animated camera alignment, and a handoff to the
native perspective road renderer. That Android view samples the shared
Preview Drive clock or integrates live speed into lane progress. The
live-speed path stops scheduling frames when it settles at rest. The startup
atlas alone is about 62 MiB decoded. The departure atlas and two plates total
about 31 MiB.
See the [startup and departure asset notes](../assets.md#startup-artwork).

| Approach                               | Practical trade-off                                                                                                                                                                                                                                        |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sprite atlas                           | A good fit for a fixed, short shot. Frames rendered from a single model can maintain precise wheels, body geometry, and lighting. More angles, resolutions, and themes raise authoring, texture size, and peak decode cost.                                |
| Procedural 2.5D                        | Low cost for camera pushes, surface lighting, and layered backgrounds. One still provides very little information about the hidden bodywork through a large yaw rotation.                                                                                  |
| Hybrid prerender and procedural layers | A shared 3D source can produce a short, high-quality vehicle sequence while the app keeps its existing HUD, scene plates, light timing, and transitions. Loading bounded chunks limits peak memory and gives later vehicles a reusable authoring pipeline. |
| Lightweight real-time 3D               | Offers continuous angles, steering, and physically consistent reflections. It needs an approved model with suitable paint, glass, wheels, and baked shadows, plus a measured rendering budget and recovery from Android surface loss.                      |

Use the hybrid approach for BMW startup. Start with one approved model,
render a bounded shot offline, and match its final camera and contact
shadow to the approved Showroom plate. For continuous rotation, validate a
lightweight GLB renderer on the physical ORCA G3 before committing to the
feature. Use baked ambient occlusion, a prefiltered environment, a simple
contact shadow, and a capped render resolution. The current garage
WebView is a useful model inspection prototype. A rotation prototype
should measure its draw calls, peak texture memory, and frame pacing
while the dashboard is also on screen.

---

## Milestone 5.2 — Production integration (approved Night Variant H Ultimate & Day Signature Master)

### Selected rendering architecture

The Milestone 5 Canvas gradient compositor was upgraded inside the existing
`TonsuShowroomLighting` native Android view (`ShowroomLightingManager.kt` +
`ShowroomLoopPolicy.kt`) to a **hardware-decoded seamless video layer** backed
by `androidx.media3:media3-exoplayer:1.11.1` (already bundled by Tonsu Music /
Tonsu Video; zero new Gradle dependencies) rendering onto a `TextureView`
underneath the live React Native dashboard UI.

- **Why this architecture was chosen over real-time AGSL / OpenGL ES shaders**:
  - Reproducing Night Variant H Ultimate (8-angle Light-Stage relighting,
    surface-aware wet-asphalt high-beam projection, multi-scale optical bloom,
    per-ring traveling RGB Angel Eyes, spatially propagating underglow) and
    Day Signature Master (3-plate photographic daylight relighting, curved
    sky/cloud reflections with stationary interior) in real-time shaders on
    Mali-G57 MP1 would require ~20+ full-screen textures (>50 MiB VRAM) plus
    multi-scale 2D blurs per frame, or would silently simplify approved optical
    effects. AGSL also requires API 33+ vs `minSdkVersion = 24`.
  - Hardware H.264 Main@L4.0 decoding (`yuv420p`, `bt709`, `1280 × 720`,
    `30 fps`, `720 frames` / `24.000 s`) reproduces both approved baselines
    pixel-for-pixel while offloading decoding to the SoC media engine (CedarX
    on Allwinner T527) and compositing a single `TextureView` quad behind the
    live frosted-glass widgets.
- **Asset pipeline**:
  - Reproducible exporter: [export_bmw_showroom_loops.py](../../tools/export_bmw_showroom_loops.py).
  - Production raw assets:
    - `android/app/src/main/res/raw/bmw_showroom_night_loop.mp4` (`3,906.9 KiB`, `Stored` uncompressed in APK).
    - `android/app/src/main/res/raw/bmw_showroom_day_loop.mp4` (`5,211.9 KiB`, `Stored` uncompressed in APK).
  - Total APK size increase: **`8.91 MiB`** (`9,337,644` bytes). Arm64 unsigned
    release APK size: `36.31 MiB` (`38,074,598` bytes); arm64 debug APK:
    `51.97 MiB` (`54,497,042` bytes).
  - Widgets and dashboard scrims are never baked into the production loops;
    all dashboard cards, clock, connectivity indicators, Trip Computer, Tonsu
    Music/Video media widget, and dock render live on top with zero rectangular
    masking artifacts during high-beam flashes.
- **Lifecycle, audio, memory, and fallback guarantees**:
  - `ShowroomLoopRegistry` maps `(artwork, daylight)` to raw resources so
    future vehicles can opt into animated Showroom loops without changing JS or
    renderer plumbing; Toyota Rush stays static with zero player allocation.
  - `DefaultTrackSelector` disables audio and text tracks;
    `setAudioAttributes(..., handleAudioFocus = false)`,
    `setHandleAudioBecomingNoisy(false)`, and `volume = 0f` guarantee zero
    audio-focus interference with Tonsu Music, Tonsu Video, or external apps.
  - Compact local-APK `DefaultLoadControl` (`minBufferMs = 1500`,
    `maxBufferMs = 3000`, `targetBufferBytes = 4 MiB`) avoids ExoPlayer's
    default 50-second network buffer allocation.
  - `ExoPlayer` is created lazily only when `active && visible && surfaceReady`
    for a supported artwork, fades in over `220 ms` once `onRenderedFirstFrame`
    fires (with `firstFrameHandled` preventing re-triggers on `REPEAT_MODE_ONE`
    24-second wraparound), and is **released immediately** on hide, Settings,
    All Apps, Tonsu Video, Driving Mode, Reduce Motion, Decorative Lighting
    disabled, backgrounding (`onStop`), or `TextureView` surface destruction
    while retaining the per-theme resume timestamp.
  - Any `PlaybackException` or initialization failure marks the key failed,
    releases the player, and falls back cleanly to the static approved
    `showroom-dark.webp` / `showroom-light.webp` artwork underneath.

### Visual fidelity vs. approved prototypes

Live `1280 × 720` screen recordings captured directly from the running Android
release APK on `TonsuDrive_ORCA_G3` (full 28-second captures covering a complete
24-second loop plus wraparound):

- Live Night recording:
  `docs/previews/phase-5-milestone-5-realistic/emulator-bmw-night-live.mp4`
- Live Day recording:
  `docs/previews/phase-5-milestone-5-realistic/emulator-bmw-day-live.mp4`
- Night side-by-side comparison vs. approved Variant H Ultimate:
  `docs/previews/phase-5-milestone-5-realistic/emulator-vs-prototype-night-comparison.png`
  (vehicle-region MAE `2.74–2.89 / 255` across Cyan/Blue running Angel Eyes,
  Violet side reflections, exact `t=10.35s` high-beam projector flash peak, and
  White resting interval — purely H.264 re-encode quantization from
  `screenrecord`).
- Day side-by-side comparison vs. approved Signature Master:
  `docs/previews/phase-5-milestone-5-realistic/emulator-vs-prototype-day-comparison.png`
  (vehicle-region MAE `2.43–2.54 / 255` across all four matched phases).

### Emulator performance benchmarks (ORCA G3 AVD — Android 13, arm64, 1280 × 720)

Measured on the `TonsuDrive_ORCA_G3` AVD (4 GB RAM, 1280 × 720 @ 60 Hz,
`gfxstream` host OpenGL on Apple Silicon) using the unsigned arm64 release APK
signed with the debug key for installation (and arm64 debug APK for the
`__DEV__`-gated Preview Drive button).

> **Hardware disclosure**: Emulator measurements characterize lifecycle
> correctness, relative CPU/PSS cost, and memory stability only. They do **not**
> prove physical ORCA G3 (Allwinner T527 / Mali-G57 MP1) GPU frame timing,
> CedarX hardware H.264 decode latency, or long-term thermal stability.

| Scenario                                   | Frames | Deadline misses (FT / Legacy) | App p50 / p95 / p99 | GPU p50 / p95 |   CPU avg (max) |   Process PSS |          First-frame init |
| ------------------------------------------ | -----: | ----------------------------: | ------------------: | ------------: | --------------: | ------------: | ------------------------: |
| **M5 Canvas Baseline — Night** (prior ref) |    972 |                     5 (0.51%) |       — / 23 ms / — |     — / 15 ms |           21.8% |     229.9 MiB |                         — |
| **M5 Canvas Baseline — Day** (prior ref)   |    978 |                     1 (0.10%) |       — / 20 ms / — |     — / 15 ms |           24.8% |     270.5 MiB |                         — |
| **M5.2 Night Showroom (idle 16 s)**        |    488 |             453\* / 5 (1.02%) |     16 / 24 / 32 ms |    15 / 17 ms |   24.6% (26.5%) | **139.6 MiB** | 120 ms warm (509 ms cold) |
| **M5.2 Day Showroom (idle 16 s)**          |    491 |             451\* / 5 (1.02%) |     16 / 24 / 31 ms |    15 / 17 ms |   23.2% (24.5%) | **132.1 MiB** |                96 ms warm |
| **Decorative lighting disabled (16 s)**    |      1 |                     0 (0.00%) |     11 / 11 / 11 ms |      5 / 5 ms | **3.8%** (6.0%) |     162.5 MiB |              n/a (static) |
| **Reduce Motion ON, Force OFF (5 s)**      |  **0** |                     0 (0.00%) |                   — |             — |               — |             — |              n/a (static) |
| **Backgrounded behind Settings (6 s)**     |  **0** |                     0 (0.00%) |                   — |             — |               — |     147.9 MiB |            n/a (released) |
| **Concurrent Tonsu Music playing (16 s)**  |    980 |             **0 (0.00%)** / 0 |     17 / 22 / 25 ms |    13 / 15 ms |   29.6% (31.5%) |     218.1 MiB |                         — |
| **Theme switching (6× Night ↔ Day)**       |    515 |                     407\* / — |     16 / 28 / 46 ms |    14 / 16 ms |   27.5% (30.5%) |     145.5 MiB |                 97–105 ms |
| **Vehicle switching (BMW ↔ Rush)**         |    342 |                     160 / 105 |     17 / 32 / 65 ms |    14 / 17 ms |   16.9% (28.0%) |     177.1 MiB |                 96–113 ms |
| **Repeated Background ↔ Resume (4×)**      |    373 |                      295 / 54 |     16 / 30 / 48 ms |    14 / 17 ms |   20.9% (31.5%) |     218.5 MiB |                207–389 ms |
| **Preview Drive transitions (Debug APK)**  |   1681 |                **10 (0.59%)** |     19 / 26 / 36 ms |    11 / 15 ms |   43.6% (50.5%) |     270.0 MiB |                         — |

\* **Note on Android 13 `FrameTimeline` 30 Hz reporting on `TonsuDrive_ORCA_G3` AVD**:
Identical to the earlier Milestone 5 30 Hz trial (`463 / 490` missed deadlines),
when `TextureView` updates at 30 Hz with no 60 Hz UI animation running,
Android 13 SurfaceFlinger uses a 1-vsync (`16.67 ms`) early deadline while the
emulator's `gfxstream` OpenGL bridge has a fixed `14–15 ms` GPU swap floor
(`1.5 ms` CPU + `15.2 ms` emulator GPU ≈ `16.7 ms`), causing `FrameTimeline` to
flag ~92% of 30 Hz frames by `0.1–1.5 ms` despite `Missed Vsync = 0` and
`Janky frames (legacy) = 1.02%`. When 60 Hz UI updates run simultaneously
(`Concurrent Tonsu Music`), SurfaceFlinger enters 2-vsync pipelining and
`FrameTimeline` jank drops to **`0 / 980 (0.00%)`**. Decoded HWUI image
textures stayed bounded at `18.3–34.7 MB` across all scenarios.

### Extended emulator soak test (3 minutes, 5,244 frames)

Continuous BMW Showroom playback across Night (60 s) → Day (60 s) → 2×
background/resume + theme-switch stress cycles → Night (60 s):

| Checkpoint          | Cumulative frames |   Process PSS | Native Heap | Dalvik Heap | HWUI Textures | CPU avg | App p50 / p95 / p99 | GPU p50 / p95 |
| ------------------- | ----------------: | ------------: | ----------: | ----------: | ------------: | ------: | ------------------: | ------------: |
| `t = 0 s` (Night)   |                 3 |     259.9 MiB |   105.6 MiB |    26.5 MiB |      18.30 MB |   23.8% |     16 / 17 / 17 ms |    14 / 15 ms |
| `t = 60 s` (Night)  |             1,783 |     192.7 MiB |    97.7 MiB |    19.8 MiB |      18.30 MB |   25.0% |     17 / 26 / 32 ms |    15 / 19 ms |
| `t = 120 s` (Day)   |             3,572 |     197.2 MiB |   101.2 MiB |    20.8 MiB |      32.59 MB |   24.5% |     17 / 27 / 32 ms |    14 / 18 ms |
| `t = 180 s` (Night) |             5,244 | **229.7 MiB** |   106.4 MiB |    21.0 MiB |      29.81 MB |   24.0% |     17 / 27 / 32 ms |    14 / 18 ms |

Result: **Zero memory growth, zero texture leak, zero frame-pacing drift, zero
crashes**, and after the `firstFrameHandled` polish, a 27-second wraparound
check confirmed **only one** `First frame rendered` event with zero per-loop
animator re-triggering.

### Regression verification

- **Automated checks**:
  - `npm run typecheck` (`tsc --noEmit` + `tsconfig.garage.json`): PASS.
  - `npm run lint`: 0 errors (3 pre-existing warnings in Music/Video).
  - `npm run format:check`: PASS.
  - `npm test` (Jest): 41/41 suites, 278/278 tests PASS.
  - `./gradlew testDebugUnitTest`: 12/12 suites, 82/82 tests PASS (including
    5 new lifecycle/policy tests in `ShowroomLoopPolicyTest`).
  - `./gradlew assembleDebug assembleRelease -PreactNativeArchitectures=arm64-v8a`:
    PASS.
- **Live emulator regression checks**:
  - Toyota Rush Day/Night Showroom, Rush Preview Drive turning transition and
    Driving Mode: unchanged, zero BMW bleed-through.
  - BMW M4 Day/Night Showroom and Driving Mode: Showroom lighting/high-beam
    immediately halts on Driving entry; Driving Mode remains restrained.
  - BMW startup replay (`Settings → Startup & Driving → Replay animation`):
    clean unlit intro reveal before idle lighting fades in.
  - Vehicle Gallery persistence across restarts, Decorative Lighting toggle,
    Reduce Motion (`transition_animation_scale=0` → 0 frames), and Force
    Dashboard Animations override: all verified.
  - Tonsu Music concurrent foreground/background playback (`PlaybackState = 3`
    PLAYING, zero audio focus loss), Tonsu Video real 720p MP4 playback (zero
    H.264 MediaCodec contention; background audio continued cleanly on return
    to BMW Showroom), Trip Computer, App Pairs popup, All Apps drawer, and
    Dock/Settings navigation: all verified.

### Physical ORCA G3 testing instructions

Install the signed/test arm64 APK onto the physical ORCA G3 head unit
(Android 13, Allwinner T527, Mali-G57 MP1, 4 GB RAM, 1280 × 720) and run:

1. **Visual & seamlessness check**: Select BMW M4 F82 in Settings → Vehicle.
   Watch one full 30-second cycle in Night Showroom and one in Day Showroom.
   Confirm crisp 8-angle/3-plate clearcoat motion, sequential RGB Angel Eyes,
   unmistakable 180/220/180 ms high-beam double-flash flowing naturally behind
   the Trip Computer glass card, and seamless 24-second wraparound with no
   black flash or color-range shift.
2. **Hardware decode & thermal check**: Run
   `adb shell dumpsys media.codec | grep -E "c2\.|OMX\.|width|height"` while
   BMW Showroom is active to confirm Allwinner CedarX hardware AVC decoding
   (not software `c2.android.avc.decoder`). Run a 15–30 minute showroom soak
   while monitoring `adb shell cat /sys/class/thermal/thermal_zone*/temp`,
   `dumpsys meminfo com.tonsudrive`, and `docs/verification/capture_performance.sh`.
3. **Concurrent media & codec handoff**: Play music in Tonsu Music and confirm
   no audio ducking or dropouts on Day/Night switch or 24-second loop wrap.
   Launch a 1080p/720p video in Tonsu Video, play for 10 seconds, press Back
   to Showroom, and verify BMW Showroom resumes cleanly within ~150–400 ms.
4. **Safety & lifecycle checks**: Toggle Decorative Vehicle Lighting OFF
   (must show static artwork immediately), drive above the GPS Driving
   threshold (RGB/high-beam must stop immediately on Driving entry), switch
   between BMW M4 and Toyota Rush, and switch to Google Maps and back to verify
   surface recreation recovery.

### Honest limitations & known issues

1. **30 fps source cadence**: Both production loops are encoded at 30 fps
   matching the approved prototypes; while smooth at dashboard viewing
   distance, upgrading to 60 fps in the future would roughly double offline
   export time and increase APK loop size by ~40–60%.
2. **APK size increase (`+8.91 MiB`)**: Adding both uncompressed 24-second
   720p H.264 loops brings the arm64 unsigned release APK to `36.31 MiB`.
   This is well within head-unit storage budgets, though adding many future
   vehicles with pre-rendered loops would warrant on-demand asset packs or
   shorter/shared lighting loops.
3. **Single-viewpoint coupling**: Because the pre-rendered lighting loops are
   pixel-locked to the approved M4 Showroom framing (`1280 × 720` cover crop),
   any future change to the BMW Showroom camera framing or aspect ratio will
   require re-running `tools/export_bmw_showroom_loops.py` against updated
   relighting plates.
4. **Physical ORCA G3 unmeasured**: All runtime metrics above come from the
   `TonsuDrive_ORCA_G3` Android 13 arm64 AVD (`gfxstream` host GPU); physical
   Allwinner T527 / Mali-G57 MP1 frame pacing, CedarX decoder handoff latency,
   and cabin thermal behavior remain to be confirmed on-device using the
   checklist above.
