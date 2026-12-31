# BMW M4 cinematic startup

Phase 5 Milestones 6.3.2–6.3.5 integrate the approved M6.2.6 V8 and M6.2.7
masters into the Android dashboard. This is the owner runtime approval
checkpoint. M6.4 covers physical ORCA G3 QA and release preparation.

## Selection and execution

| Vehicle     | Effective theme | Decorative Vehicle Lighting | Startup asset               | Showroom                      |
| ----------- | --------------- | --------------------------- | --------------------------- | ----------------------------- |
| BMW M4 F82  | Dark            | On                          | `bmw_startup_night_on.mp4`  | Night H Ultimate, frame 0     |
| BMW M4 F82  | Dark            | Off                         | `bmw_startup_night_off.mp4` | Static OEM-clean Night        |
| BMW M4 F82  | Light           | On                          | `bmw_startup_day_on.mp4`    | Day Signature Master, frame 0 |
| BMW M4 F82  | Light           | Off                         | `bmw_startup_day_off.mp4`   | Static OEM-clean Day          |
| Toyota Rush | Any             | Any                         | Native 4.24 s turning intro | Existing Toyota Rush Showroom |

Auto resolves to local daytime from 06:00 through 17:59. The dashboard
passes the effective theme to the vehicle profile, and the controller
pins the selected asset to the run ID. `TonsuStartupVideo` accepts only
the packaged entries in its Kotlin resource registry. The static
Showroom loads behind the cinematic using the same centered cover crop.

The controller checks Startup Animation, the existing new-session and
Replay rules, and Reduce Motion before mounting the player. Force Startup
Animation overrides Reduce Motion for the cinematic. Enabled dashboard
motion is also required to start the idle Showroom loop. A forced
cinematic with dashboard animation disabled by Reduce Motion ends on
the static Showroom. A BMW replay requested from Driving Mode leaves
that scene in place. A verified moving GPS sample also cancels a run.

## Media clock and native widgets

The Android view prepares the player paused. Playback and the
React Native clock stay at zero until the renderer has submitted its
first frame and the `TextureView` has latched it. Media3 sends one
clock anchor at playback start, samples on pauses and resumes, and
resynchronizes at 8,260 ms before the final HUD entrances. Each sample
carries the run ID, media position, and Android dispatch time. The
controller seeds a native-driven interpolation from that sample. A
buffering event stops the interpolation at the sampled position.
Video-position traffic is limited to those events.

The ignition mark keeps the original 360–1,080 ms animation. The V8
scene and lighting cuts live in the video. M6.2.7 applies a 4.66 s
offset to the five HUD groups in the V7 compositor. The dashboard
uses their exact time ranges, the compositor’s smoothstep alpha,
and its cubic vertical slide sampled into native interpolation
curves. The dock settles 90 ms into the live Showroom. Dashboard
input stays gated while the startup owns the screen.

| Live layer             | Start (ms) | Full (ms) | Starting Y offset |
| ---------------------- | ---------: | --------: | ----------------: |
| Dashboard shading      |      8,260 |     9,210 |                 0 |
| Clock and date         |      9,010 |     9,460 |               −10 |
| Branding and theme     |      9,140 |     9,580 |               −10 |
| Connectivity and trips |      9,310 |     9,760 |               +14 |
| Media                  |      9,440 |     9,880 |               +14 |
| Dock and Preview Drive |      9,580 |    10,040 |               +18 |

## Showroom, resources, and recovery

The production shot reaches its matching Showroom composition at
9,950 ms. On completion the native startup view copies one final
1280 × 720 frame (about 3.52 MiB in RGBA), then releases ExoPlayer and its
surface before emitting completion. Decorative Off removes the held
frame above the prepared static artwork. Decorative On prepares the
existing matching loop paused at frame 0. The Showroom surface reports
when that frame has latched behind the hold. Removing the hold exposes
the frame and lets the same Showroom player advance. This transition uses
a cut. Standard idle Showroom visibility changes keep their saved-position
and first-frame fade behavior.

Both players use the existing Media3 dependency. The local buffer
targets 4 MiB with a 1.5–3 s buffering window. Media3 chooses the device
decoder. The player disables audio and text tracks and opens without
audio focus. It has no session, notification, or playback service.
The host view releases its player, listeners, surface, message, and
held image on removal. The Android window and texture callbacks also
release the player on visibility or surface loss. The loop retains
its existing visibility, Driving Mode, and motion gates.

The controller allows 8 s for preparation and first-frame readiness.
A separate watchdog expires 4 s after the expected playback duration
from first-frame readiness. The held image waits up to 1.5 s for the
Showroom frame. Errors and timeouts settle onto the live dashboard
with the available artwork. Skip, backgrounding, a covered dashboard,
and vehicle, effective theme, or lighting changes invalidate the run.
Late events carry the old run ID and are ignored. Warm return and
activity recreation within the same JavaScript session do not
automatically replay the startup.

## Verification

The Android 13 ARM64 emulator ran at 1280 × 720 and 160 dpi. The
four captures use the running debug app with SwiftShader graphics.
Stand-alone runs rendered all 597 frames per source with the
emulator's `c2.goldfish.h264.decoder`. Native preparation below starts
when the view has a surface. It excludes the cold JS and artwork
startup. The recording is variable-rate and its frame cadence is
coarser than the decoder output.

| Variant   | First frame | Final-frame copy | Release to Showroom frame 0 | Runtime recording                                           |
| --------- | ----------: | ---------------: | --------------------------: | ----------------------------------------------------------- |
| Night On  |      370 ms |            65 ms |                      289 ms | [Night On](../previews/phase-5-milestone-6-3/dark-on.mp4)   |
| Night Off |      287 ms |            34 ms |                      Static | [Night Off](../previews/phase-5-milestone-6-3/dark-off.mp4) |
| Day On    |      262 ms |            62 ms |                      328 ms | [Day On](../previews/phase-5-milestone-6-3/light-on.mp4)    |
| Day Off   |      293 ms |            20 ms |                      Static | [Day Off](../previews/phase-5-milestone-6-3/light-off.mp4)  |

The recorded seam showed the correct lighting and no visible black
frame, flash, or vehicle framing change. Sampling consecutive recorded
frames around the seam gave a maximum adjacent luma difference of
0.71/255 in the center car crop across all four variants. The Night and
Day On logs confirmed the loop's frame 0 latched after startup decoder
release. See the local [handoff measurements](../previews/phase-5-milestone-6-3/handoff-metrics.txt).

The [Skip and Replay recording](../previews/phase-5-milestone-6-3/skip-and-replay.mp4)
shows early and arrival Skip followed by a complete Replay. Home and
Back also released the player in the same app process. Changing the
app locale during playback recreated the Android activity. The new
dashboard root opened normally while the process stayed alive. The
emulator's Recents key did not change focus in gesture or three-button
navigation. Android Reduce Motion bypassed the startup decoder. Force
Startup Animation restored playback with the same system setting.
The [Toyota Rush recording](../previews/phase-5-milestone-6-3/toyota-rush.mp4)
shows its ignition mark, turn, and existing Showroom reveal.

A local reference tone in Tonsu Music stayed in the playing state
through a complete BMW Replay. Android reported the same session and
audio focus owner before, during, and after the cinematic. The sampled
position advanced from 0 to 5.8 to 14.7 seconds.

Three unrecorded Day Off replays with Apple M1 Pro host graphics had
5, 0, and 8 dropped decoder frames. Android `gfxinfo` reported app frame
p95 of 48–65 ms and 19.8–28.9% janky window frames over the measurement
windows, which included closing Settings and PSS sampling. Host-GPU
process PSS was 202.8 MiB before the trials, 219.8–236.0 MiB during
playback, and 226.7–242.1 MiB shortly after each replay. The codec
resource manager showed one dashboard video decoder during a replay
and zero after all three. Higher PSS persisted in the warm process.
Concurrent host work under SwiftShader produced more frame drops and
jank. The final-build Night On smoke test on host graphics also
rendered all 597 frames and latched Showroom frame 0.
[Host-GPU logs and smoke test](../previews/phase-5-milestone-6-3/host-gpu/)

The runtime validation debug APK measured 154.34 MiB for all ABIs
and 71.78 MiB for ARM64. The final ARM64 cleanup build measured
72.56 MiB. Both configurations store the four masters uncompressed for a
19.87 MiB asset overhead. The four masters and both Showroom loops
matched their original bytes in the package.

TypeScript, 304 Jest tests, 84 Android unit tests, and both debug
builds passed. ESLint reported the three existing Music and Video
warnings. Tracked and newly added documents and source files passed
Prettier. The repository-wide formatting script also scans 11
pre-existing unformatted JSON files under the ignored local preview
directories.

ORCA G3 validation remains pending. Emulator captures and window
metrics cannot establish physical decoder pacing, memory behavior,
or reverse-camera and vendor launcher interactions.

## Owner runtime approval

1. Open **Tonsu Drive Settings → Vehicle** and select **BMW M4 F82**.
   Set the desired theme in **Appearance** and set **Decorative Vehicle
   Lighting**. Open **Startup & Driving → Replay animation**.
2. Repeat for Dark On, Dark Off, Light On, and Light Off. Watch from the
   ignition title through Showroom arrival. Check the staggered widgets,
   the body framing at the last frame, and the correct live loop or
   static artwork. Tap the dock and theme control after playback.
3. Skip before the first frame, during the close-up, and during arrival.
   Replay several times. Press Home, Back, and Recents during playback
   and return to the dashboard. Verify that a warm return settles without
   replaying. For a cold start, force-stop Tonsu Drive and open it again.
4. Test Android Remove Animations with Force Startup Animation off and
   on. Disable Startup Animation and check that a cold start goes
   straight to the dashboard and Replay still works.
5. Repeat in Toyota Rush and check its full turn and Showroom reveal.
   Start local media, return to the launcher, and replay BMW with audio
   playing. On ORCA G3, check decoder stability and dashboard recovery
   across the vehicle’s normal navigation and reverse-camera transitions.
   Verify Driving Mode without operating the settings while driving.
