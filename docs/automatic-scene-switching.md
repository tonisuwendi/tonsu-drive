# Automatic GPS scene switching

Cold launch starts in the Showroom and plays the intro when enabled in [Settings](settings.md). After the intro, the dashboard owns one foreground GPS subscription, shared with the instrument even when the device status panel is selected. Instrument selection does not start or stop GPS.

## Policy and state transitions

- `SHOWROOM` → existing departure → `DRIVING`: validated real GPS speed ≥ **3 km/h** over **2 seconds** of consecutive fresh movement evidence. A single spike cannot start Driving.
- `DRIVING` → `STOPPED_WAITING`: a validated speed below **3 km/h** stops road motion; the Driving layout and speedometer remain visible. This is represented by `phase: driving, motion: stopped`.
- Any validated speed ≥ **3 km/h** immediately cancels stationary evidence. Road motion resumes after the same movement confirmation window to avoid jitter.
- **30 seconds, 1 minute (default), 3 minutes, or 5 minutes** of continuous fresh stationary samples → `returning` → `showroom`. The return uses a 700 ms fade of the existing Showroom artwork over the stopped road. Reduced motion skips the fade.
- Confirmed movement after returning uses the same departure again. Transition guards prevent overlapping departures or returns. Movement arriving during a return is retained as evidence and evaluated after completion.

The final request clarification takes precedence over the earlier 5/2 km/h thresholds. There is one exact 3 km/h boundary; temporal confirmation provides noise protection without raising it.

`motionPolicy.ts` contains classification, continuity, and named configuration constants (`MOVEMENT_THRESHOLD_KMH`, `MOVEMENT_CONFIRMATION_MS`, `STATIONARY_TIMEOUT_MS`). `useAutomaticScene.ts` maps policy evidence to the existing reducer. Scene presentation remains in `VehicleStage` and `useDeparture`; startup, media, dock, and theme state stay mounted.

The Settings switch disables GPS scene decisions and returns the dashboard to Showroom. The speedometer still uses GPS. Changing the return delay starts a new evidence window.

## Freshness, timers, and lifecycle

The existing Kotlin GPS provider still validates location age, ordering, horizontal accuracy, and speed accuracy. No new provider or dependency is introduced. `useGpsSpeed` publishes each accepted fix, including unchanged speeds, with a monotonic receipt time and freshness deadline. Mock/emulator fixes remain labeled simulated and are excluded from automatic scene evidence.

Stationary time is established only by incoming fresh samples whose validity intervals overlap. There is no scene countdown timer or polling loop: only a new valid stationary fix can establish that the selected delay has elapsed. Returning may therefore occur on the first fix after the timeout rather than exactly at a wall-clock deadline. The existing GPS expiry timer is replaced on every fix and cleared on cleanup.

Unavailable, invalid, expired, or interrupted evidence resets the stationary and movement confirmation windows. The current scene is preserved. Background/inactive lifecycle changes also reset evidence, and the GPS provider clears its reading and stops. Resume requires fresh evidence; time spent in another app never counts as stopped time.

Preview Drive retains its existing development controls and simulation timeline. Once explicitly started, it suspends GPS and automatic scene decisions. Real GPS scene switching remains active in development until preview is started.

## Validation and limits

Deterministic policy and hook tests cover the 3 km/h boundary, noise spikes, brief stops, continuous 60-second stops, movement cancellation, re-entry, invalid/stale/missing evidence, lifecycle resets, preview isolation, and absence of scene timers. Dashboard and departure tests cover startup/presentation, theme, media, and existing dock behavior. Validation completed on 2026-12-24:

- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm run format:check`: passed.
- `npm test -- --watch=false --ci --runInBand`: 16 suites, 76 tests passed.
- `cd android && ./gradlew :app:assembleDebug :app:testDebugUnitTest`: passed. Existing Gradle deprecation warnings remain.
- `git diff --check`: passed.

Changed files: `motionPolicy.ts`, `monotonicTime.ts`, `useGpsSpeed.ts`, `useAutomaticScene.ts`, `sceneMachine.ts`, `DashboardScreen.tsx`, `AdaptivePanel.tsx`, `VehicleStage.tsx`, and `useDeparture.ts`; tests in `motionPolicy.test.ts`, `automaticScene.test.tsx`, `gpsSceneDashboard.test.tsx`, `gpsSpeed.test.tsx`, and `DashboardScreen.test.tsx`; this guide and `gps-speed.md`. No native provider, artwork, startup, media integration, dock implementation, or dependencies were changed.

GPS speed is not ECU speed. Poor antenna reception, receiver uncertainty, and unavailable speed accuracy fields can prevent valid fixes. The existing provider accepts horizontal uncertainty up to 25 m and speed uncertainty up to 1 m/s on API 26+; temporal confirmation reduces flicker but cannot prove physical movement or eliminate persistent receiver bias near 3 km/h. Physical head-unit validation remains necessary for GPS response and transition smoothness.
