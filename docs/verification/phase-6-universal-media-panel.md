# Phase 6 M2.1 Universal Media Panel

## Root cause

The dashboard's existing cross-source arbiter already ranked playing external media above paused Tonsu playback. The native eligibility filter could prevent that external session from reaching arbitration. It required at least one extra signal beyond Android's `STATE_PLAYING`, such as a title, action, reported position or timestamp. An Android 13 test session published `STATE_PLAYING` with those fields absent. The dashboard kept showing the paused internal track. Notification access was granted during the reproduction.

Discovery also depended on a process-local notification listener connection flag, and native delivery waited for artwork and app icon work. The panel now uses the platform session API to determine availability, publishes playable state immediately, and enriches that state with artwork independently. Physical ORCA G3 evidence is still needed to determine which conditions occurred with YouTube Music on that device.

## Verification

- Passed 325 Jest tests across 44 suites, 120 Kotlin tests, TypeScript checks, and the ARM64 Android debug build. ESLint reported three existing warnings. Prettier passed for the changed files. The repository-wide Prettier check still reports 11 existing preview JSON fixtures.
- Jest exercises playing priority in both directions, pause and stop retention, returning with a covered dashboard, fallback on destruction and permission revocation, progress and capabilities, stale callbacks, and command routing. The suite includes dashboard, App Pairs, playback, startup, and wake regressions.
- Kotlin tests cover sparse sessions, idle and non-media filtering, monotonic activity, deterministic ties, buffering, and fallback.
- An Android 13 emulator at 1280 × 720 used a separate test app publishing platform MediaSessions. The dashboard showed a metadata-free playing session over paused Tonsu Music, retained it through pause, and showed title, artist, elapsed time and enabled controls when supplied. Fixture callbacks logged Play, Pause, Previous and Next. A second simultaneous playing session took over, the remaining playing session took over when the newer one stopped, and losing the external session or revoking access returned to the paused internal track. The System settings action opened Android's notification access page. A process restart restored the paused local fallback while access was denied and restored the external selection after access was granted. A local Tonsu Video fixture played, paused, and remained paused when Home came forward with access denied. The external session took over after access was granted and playback started. Destroying it returned the dashboard to the paused video.

## YouTube on the Android 13 emulator

In an owner-run YouTube playback test, the first attempt ran with Notification Access off. With access enabled, Android showed YouTube playing in its own window and reporting `STOPPED` when Home came forward. The Android MediaSession service logged a dashboard Play command addressed to YouTube. YouTube remained stopped and the paused Tonsu Video position stayed at 17 seconds. This run established session discovery, the Home transition, and the Play target for YouTube on this emulator. Background resume still depends on the provider. See [YouTube's background playback settings](https://support.google.com/youtube/answer/6308116).

The updated debug build was installed on the same emulator with access still enabled. A fixture played and stopped while Android Settings covered the dashboard. It appeared on Home as stopped. The fixture received the panel's Play command, stayed stopped, and the dashboard showed **Open media app to resume.** The internal playback position stayed unchanged.

## Physical ORCA G3 QA

Use a parked vehicle or bench. Record the firmware, app versions, notification access status, and the visible dashboard state. Capture Lifecycle Diagnostics for any wake or startup failure. If ADB is available, capture `adb shell dumpsys media_session` around a failed handoff and redact unrelated media metadata before sharing.

1. Start and pause a local Tonsu Music track. Repeat with an audible Tonsu Video clip, with background playback enabled and disabled. For each, play media in YouTube Music and return with the physical Home control. Repeat with YouTube and Spotify. The playing provider should appear when Android exposes its session.
2. Pause from the panel, leave and return, and verify the source stays selected. Try Play, Pause, Next and Previous when enabled. Confirm the provider handled each action and the paused Tonsu queue did not advance. Then start internal playback explicitly and confirm the panel returns to it.
3. Stop and close the external provider, then repeat with two eligible external sessions. Confirm a playing session takes priority, a paused selection stays stable, and disappearing sessions fall back without starting playback.
4. Open notification access through Tonsu Drive Settings. Deny, grant and revoke access, including with external media playing and after a launcher process restart. Confirm internal playback remains usable and external sessions return when authorized and available.
5. Repeat the handoff after short and long ACC OFF intervals. Check startup playback, Skip, interruption recovery, App Pairs, and internal background audio continuity against the [M1 lifecycle record](phase-6-acc-lifecycle.md). Verify media changes do not surface dashboard controls before the HUD is ready.

The emulator fixture covers Android session interoperability. YouTube Music and Spotify interoperability and physical ORCA G3 firmware behavior remain unverified.
