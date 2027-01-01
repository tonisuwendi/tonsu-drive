# Phase 5 release readiness

Baseline `defe6d847aea76f127445e9329b2841031a7dc24`. Android 13
ARM64 emulator at 1280 × 720, 160 dpi, 60 Hz, using the Apple M1 Pro
host graphics renderer. No physical ORCA G3 was connected. The
unmodified ARM64 release APK and a separate instrumented build were
signed with the local test key solely for installation on the isolated
emulator. Neither is a production-key update candidate. [M6.3 approved
visual baseline and recordings](bmw-cinematic-startup.md).

## Findings and disposition

| Severity                  | Finding                                                                                                                                                                                         | Disposition                                                                                                                                                                                                                                     |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| High, release gate        | The baseline GitHub CI run failed in the App Pairs create/swap/rename/reorder/delete test on its 5 s case timeout. Lint, TypeScript, and formatting passed in GitHub.                           | Run Jest serially in CI to avoid parallel-worker contention. The exact revised command passed locally on Node 22. The next GitHub run still needs to confirm the fix. No application code or test timeout changed.                              |
| Medium, investigated      | The debug recording shows a multisecond delay before the BMW mark.                                                                                                                              | The measured debug launch and bundled release launches differ substantially. Preference reads were fast and no production bottleneck justified a playback adjustment.                                                                           |
| Medium, release gate      | Physical cold and warm launch, display pacing, thermal behavior, GPS/Driving Mode, and same-key Android update remain unverified on the ORCA G3.                                                | Owner testing below. The emulator decoder is `c2.goldfish.h264.decoder`.                                                                                                                                                                        |
| Medium, distribution gate | The asset register identifies the Blendkit source and the project’s motion reference. The record still needs confirmation of rendered-output distribution rights and applicable branding terms. | Retain the production source receipt and motion-generation service/terms record, and confirm rights for BMW, Liberty Walk, Toyota marks and reference artwork before publishing. The repository MIT license covers the project’s licensed code. |
| Low                       | Two existing Music/Video icon pairs have byte-identical task and dock copies in the release APK.                                                                                                | The native task icons and React Native dock images use separate resource paths. Their duplicate payload totals about 78 KiB. Deferred.                                                                                                          |
| Medium, owner check       | Android Overview can keep the launcher task resumed and render a live tile while its cinematic runs.                                                                                            | In the three-button emulator test the one-shot finished while the live tile was visible. Home and opening another app stopped playback. Keep the framework lifecycle policy and check the target firmware’s Overview behavior.                  |

[Baseline GitHub CI run](https://github.com/tonisuwendi/tonsu-drive/actions/runs/53026899429).

## Cold launch and Replay timing

Six instrumented release cold launches covered all four variants, with
three Night On repetitions. “From launch” uses the Android
`ActivityTaskManager START` event. The decoder first-frame event records
render submission. Readiness records the first TextureView latch plus
the renderer callback. The platform's `Displayed` marker includes the
initial window, which can still be black.

| Stage                                                               | Instrumented ARM64 release |
| ------------------------------------------------------------------- | -------------------------: |
| Application entry from launch                                       |                 208–292 ms |
| Android initial window displayed from launch                        |                 355–548 ms |
| React Native root started from launch                               |                 324–591 ms |
| Preference request through decoded snapshot                         |                     0–5 ms |
| Startup controller entry through Showroom artwork readiness         |                  70–234 ms |
| Startup view attach through surface available                       |                    2–15 ms |
| Media3 prepare through first-frame latch                            |                 218–523 ms |
| MediaCodec initialization, reported by Media3                       |                   49–64 ms |
| Launch through first-frame latch                                    |               767–1,497 ms |
| Native latch through first JS clock anchor                          |                   15–41 ms |
| Estimated launch through ignition animation start                   |                1.13–1.86 s |
| Manual Replay, native preparation through first frame               |                  97–202 ms |
| Hot launcher return after Home or Android Settings, Android elapsed |                  88–115 ms |

The ignition estimate adds the approved 360 ms onset to the first-frame
time. It describes timeline onset rather than the first visually readable
letter. The Debug APK using Metro took 1,007 ms to Android's initial
window, 2,457 ms to the React root message, and 5,293 ms to the first
latched video frame in one recorded launch. The recorded debug variant
also spent 1,000 ms in native preparation. Debug tooling, recording, and
host load differ between those runs and the quiet release comparison.
The measurements do not isolate Metro as the sole cause. Playback
timing and the 8 s preparation timeout were left intact. Hot return
reused the running process and showed the live dashboard.

See the local [timings](../previews/phase-5-milestone-6-4/stage-timeline-ms.txt),
[debug capture](../previews/phase-5-milestone-6-4/debug-cold-night-on.mp4),
[debug log](../previews/phase-5-milestone-6-4/debug-launch.log).

## Decoder, handoff, and regression

- Night and Day On stopped the startup decoder before the corresponding
  Showroom loop latched frame 0. Release-to-latch intervals were
  161–307 ms with the startup still covering the switch. Night and Day
  Off settled onto their static OEM-clean artwork with zero loop decoder.
  The final dashboard captures align with the approved framing.
- In six cold runs, Media3 rendered 578–597 of 597 frames and reported
  0–19 drops. Three unrecorded Day Off replays rendered all 597 frames
  each. Window `gfxinfo` reported 24–29 ms frame-duration p95 and
  5.7–8.2% jank over the replay windows, including Settings dismissal
  and PSS sampling. The recorded Debug MP4 averaged about 20.2 fps.
  This is encoder capture cadence. Neither these window nor capture
  metrics measure Media3 decoder output or physical head-unit pacing.
- The release diagnostic process measured 107.7 MiB PSS before replay,
  117.2–123.0 MiB during playback, and 125.3–130.8 MiB shortly after
  successive finishes. Android's codec resource manager showed one live
  cinematic decoder during playback and none after the completed Day Off
  runs. The three retained-process snapshots rose. Their duration and
  sample count are insufficient to rule out cumulative memory retention
  on the target hardware.
  A separate short stress run canceled three consecutive early replays
  and logged a decoder release each time. M6.3 has the separate late
  Skip recording.
- Native review confirmed bounded local Media3 buffers, audio/text
  disabled, no focus handling, one frozen frame for handoff, and
  release on window/surface loss or view removal. The startup bridge
  delivered discrete readiness, clock, and completion events. Handoff
  teardown and preparation use independent windows in the controller
  and the outgoing codec is released before the next can prepare.
- Home, Back, Android Settings, and locale-driven Activity recreation
  stopped the in-progress release replay. Warm return reused the same
  process without automatic replay. In three-button Recents, Android kept
  the launcher task focused and visible under `recents_animation`. The
  cinematic completed and released at about 10.1 s. Returning brought back
  the live dashboard. [Overview capture](../previews/phase-5-milestone-6-4/three-button-recents.png)
  · [activity and decoder trace](../previews/phase-5-milestone-6-4/lifecycle-three-button-recents.log).
  Existing tests verify preparation
  timeout, native error fallback, stale run events, Skip, manual Replay,
  forced and disabled startup, theme/vehicle/lighting invalidation,
  static fallback, and the release/visibility policy. An emulator-only
  diagnostic APK also suppressed first-frame readiness and injected
  `ERROR_CODE_DECODER_INIT_FAILED` through the player listener in separate
  runs. The existing 8 s deadline and the injected failure each released the
  view, opened the dashboard, and showed the specific skip reason in Settings.
  [Timeout evidence](../previews/phase-5-milestone-6-4/fault-timeout-diagnostic.png)
  · [Decoder failure evidence](../previews/phase-5-milestone-6-4/fault-decoder-diagnostic.png).
  M6.3 already recorded early and late
  Skip, Reduce Motion with and without Force, and both BMW and Toyota
  startup visuals.
- On the unmodified release test APK, the dock App Pairs panel accepted
  a new Maps + Tonsu Music pair, reopened the editor, and launched both
  tasks in Android multi-window. All Apps opened Tonsu Video. Settings
  opened the Vehicle Gallery and accepted the Auto theme selection.
- Tonsu Music played a three-entry local queue. The same MediaSession
  and current track stayed active through Dashboard return and reopening
  Music. Tonsu Video rendered a local fixture fullscreen and retained
  its playing MediaSession in background-audio mode after Home. The
  Video session advanced from 41.8 to 44.8 to 54.0 seconds before,
  during, and after a complete BMW Replay.
  [Music session evidence](../previews/phase-5-milestone-6-4/music-dashboard-playing.txt)
  · [Video session during Replay](../previews/phase-5-milestone-6-4/during-video-replay.txt).
- BMW and Toyota Rush Debug Preview Drive showed their road artwork,
  native speed readouts and simulated trip displays. Toyota completed its
  original startup before entering the driving preview.
  [Toyota Rush runtime capture](../previews/phase-5-milestone-6-4/toyota-rush-startup-and-drive.mp4). Scene-machine, adaptive animation, speed,
  trip, vehicle profile, Gallery/settings, and dashboard suites ran
  with the full regressions. Android deliberately classifies emulator
  fixes as simulated. A production GPS trip and GPS-triggered movement
  and return remain physical-device checks. GPS Diagnostics opened with
  precise location access and displayed provider, update count, last-fix
  age, and accuracy. [Diagnostics capture](../previews/phase-5-milestone-6-4/gps-diagnostics-open.png).

See the local [release run data, logs, and screenshots](../previews/phase-5-milestone-6-4/).

## Build and distribution

- TypeScript passed. ESLint reported the same three Music/Video warnings
  and no errors. All 304 Jest tests passed in 42 suites, including the
  revised Node 22 CI command. All 84 Kotlin tests passed.
- The repository-wide Prettier script still flags 11 ignored offline
  preview JSONs. Tracked files and the report pass. The baseline CI
  format step passed on its clean checkout.
- Complete ARM64 Gradle debug and unsigned release builds passed. The
  CI-shaped four-ABI debug and unsigned release builds also passed. They
  measured 161,836,255 bytes (154.34 MiB) and 94,964,949 bytes (90.57 MiB),
  respectively. The audited ARM64 debug is 76,080,758 bytes (72.56 MiB). The ARM64
  unsigned release is 58,852,946 bytes (56.13 MiB), with its embedded
  Hermes bundle. The four cinematic resources total 20,836,238 bytes
  (19.87 MiB). The two Showroom loops contribute 9,337,644 bytes
  (8.91 MiB). All six are stored once uncompressed and matched their
  source bytes.
- APK inspection found no offline previews, Blender source, render
  caches, diagnostic frames, or offline tooling. The packaged Garage
  JavaScript and HTML belong to the older WebView prototype. No active
  production route references its preview component. This accounts for a
  further 146 KiB compressed and is unchanged for this milestone. The previous BMW
  fade overlays are absent from the release resource map.
- Local and remote tags and the published prerelease list end at
  `v1.0.0-beta.6`. The package and Android `versionName` are
  `1.0.0-beta.6`, with Android `versionCode` `1000006`. The next
  candidate is **1.0.0-beta.7**, Android **1000007**. The main-branch
  CI validates lint, types, formatting and Jest. The tag workflow
  checks version alignment and notes, builds with the production
  secrets, verifies the signature and creates a pre-release.
  [Published releases](https://github.com/tonisuwendi/tonsu-drive/releases).

## Owner ORCA G3 checkpoint

Perform the parked steps before any road observation. Any driving
checks below are for a passenger while the driver operates the vehicle
normally.

1. With the production-signed candidate, test both a same-signing-key
   upgrade over beta.6 and a fresh installation on a separate test
   device or a clean profile. Check vehicle/theme, dock pins, media
   catalog/queues and App Pairs after upgrade.
2. While parked, force-stop and open the launcher once per Night/Day and
   Decorative On/Off combination. Time launch to the BMW mark and
   compare the final car framing, native HUD, the matching loop's first
   frame, and each OEM-clean static destination. Test Skip during
   preparation, early playback and arrival, then repeat Replay ten times.
3. Press Home, Back and Recents, open Settings and an external app,
   and return. Observe one normal ACC sleep/wake cycle using the actual
   vehicle workflow and distinguish a warm resume from a process cold
   start. Check Reduce Motion, Force Startup Animation and Startup
   Animation off independently.
4. Select Toyota Rush and check its original turn and Showroom. Verify
   Day/Night/Auto, lighting toggles, normal dashboard input, dock, Gallery,
   and app selection persistence. Play local Music with a queue and
   Video with background audio. Try an eligible App Pair with both apps
   cold, then again from Recents.
5. Have the passenger check the speedometer, road motion, trip data,
   transitions in both directions, GPS signal loss, and recovery.
   Observe navigation and reverse camera ownership and launcher return
   during regular vehicle operation.
6. Repeat after the head unit is warm. Record cold-to-mark times, any
   frame/audio glitches or lighting discontinuities, and whether
   replays leave the launcher responsive. If ADB is already available,
   take idle, during-playback, and post-replay PSS snapshots with
   `adb shell dumpsys meminfo com.tonsudrive` and compare the video codec
   clients using `adb shell dumpsys media.resource_manager`.

## Beta.7 owner QA preparation

The owner approved preparation of the signed QA candidate. The working
tree now aligns npm and Android at `1.0.0-beta.7` with Android
`versionCode 1000007`. The emulator measurements above were taken on the
M6.4 beta.6-versioned baseline. Beta.7 preparation changes version
metadata, documentation, and CI execution. The approved runtime code,
artwork, and cinematic timing are preserved.

The CI change adds `--runInBand` to the existing Jest command. Jest
executes the same suite in one process. Test assertions, selection,
configuration, and timeouts are unchanged.

- [Beta.7 release notes](../releases/v1.0.0-beta.7.md)
- [Commit, CI, and production-signed owner APK instructions](../release.md)

Public release remains gated on a passing GitHub CI run, confirmation of
asset distribution provenance, and owner acceptance of the signed
upgrade and physical ORCA G3 tests.

### Final candidate checklist

Verified locally

- [x] GitHub Releases and remote tags end at `v1.0.0-beta.6`. Candidate
      metadata and release notes agree on `1.0.0-beta.7` and `1000007`.
- [x] TypeScript, tracked-file Prettier including both new documents,
      and the serial Node 22 Jest command passed. Jest ran 304 tests in
      42 suites. ESLint reported zero errors and three existing warnings.
- [x] All 84 Android unit tests passed. Full debug (154.34 MiB) and
      unsigned release (90.57 MiB) builds passed. Both APK manifests report
      `com.tonsudrive`, `1.0.0-beta.7`, and `1000007`.
- [x] All six approved startup and Showroom MP4s matched their source
      bytes in each candidate APK. Runtime source and artwork match the
      approved baseline.

Pending owner checks

- [ ] Commit and push the prepared changes, then confirm GitHub CI passes.
- [ ] Build and verify the production-signed owner APK with the beta.6
      signing certificate. Test the in-place upgrade and data retention.
- [ ] Complete the parked ORCA G3 checklist above, including cold start,
      Replay, Overview, media continuity, and warm-device performance.
      Verify real GPS and Driving transitions with a passenger.
- [ ] Confirm distribution provenance for the motion reference, third-party
      assets, and vehicle marks.
- [ ] Approve public release separately after these gates are met.
