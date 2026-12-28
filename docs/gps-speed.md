# GPS speedometer

Open **GPS speed** below the existing device status panel. **Device status** returns to the original panel. The dashboard keeps one foreground GPS subscription for [automatic scene switching](automatic-scene-switching.md), independently of instrument selection. The initial showroom and all existing media, dock, startup, artwork, assets, and theme behavior remain in place.

## Implementation and changed files

- `android/app/src/main/AndroidManifest.xml`: coarse/fine foreground permissions; GPS hardware is optional. No background permission or foreground service.
- `android/app/src/main/java/com/tonsudrive/DashboardPackage.kt`: registers `GpsSpeedModule` using the existing native bridge architecture.
- `android/app/src/main/java/com/tonsudrive/GpsSpeedModule.kt`: main-looper `LocationManager.GPS_PROVIDER` subscription, provider broadcasts, lifecycle cleanup, quality checks, freshness watchdog, speed-only events.
- `android/app/src/main/java/com/tonsudrive/GpsSpeedPolicy.kt`: independently testable sample acceptance policy.
- `src/features/speed/gpsSpeed.ts`: typed bridge/event contract and UI status labels.
- `src/features/speed/useGpsSpeed.ts`: subscribes to events, manages foreground state and sample expiry, publishes every accepted sample for motion continuity, and provides explicit permission/settings actions.
- `src/features/dashboard/screens/DashboardScreen.tsx`: removes the obsolete null speed prop; the dashboard owns the shared GPS subscription.
- `src/features/dashboard/components/AdaptivePanel.tsx`: adds instrument selection and connects GPS to the existing speedometer. Preview Drive takes precedence and suspends GPS.
- `src/features/dashboard/components/Speedometer.tsx`: renders distinct GPS states and permission/settings actions; explicitly labels simulation during departure too.
- `android/app/src/main/java/com/tonsudrive/SpeedometerView.kt`: guards native preview by debug build and adds the speed source to accessibility text. The existing shared number/arc animation is retained.
- `__tests__/gpsSpeed.test.tsx`, `__tests__/DashboardScreen.test.tsx`, `android/app/src/test/java/com/tonsudrive/GpsSpeedPolicyTest.kt`: lifecycle, state, permission, freshness, quality, scene independence, and theme coverage.

## Android and React Native data flow

While the dashboard is ready and the launcher is resumed outside Preview Drive, Kotlin requests GPS updates with a 1,000 ms minimum interval and zero minimum distance. Zero distance allows a stationary fix to report a measured stop. No network provider, Google Play Services dependency, cached last location, coordinate differencing, or background tracking is used.

The module checks provider existence separately from permission and provider enablement. It emits `GpsSpeedChanged` with status, optional km/h, simulation flag, emission time, and remaining sample lifetime. Coordinates never cross the bridge and are never logged, persisted, or sent to any external service by this integration. Only the latest sample timestamps are retained in memory.

`useGpsSpeed` maps valid samples to the existing `SpeedReading`. Kotlin converts `Location.speed` from m/s to km/h using 3.6. Invalid states pass `null`, so the number becomes `– – km/h` and the illuminated gauge clears. JavaScript adds a deadline timer and subtracts bridge delivery delay; repeated identical speeds refresh the deadline and publish fresh motion evidence.

## Quality and freshness

Acceptance requires:

- GPS provider, `hasSpeed()`, and finite nonnegative speed (including zero).
- Monotonic `elapsedRealtimeNanos` sample age in `[0, 3000)` ms. Old/out-of-order updates cannot replace a newer fix; invalid future timestamps cannot poison ordering.
- `hasAccuracy()` and finite horizontal uncertainty between 0 and 25 m.
- When Android reports speed uncertainty, it must be finite and between 0 and 1 m/s. Missing optional speed uncertainty does not reject an otherwise valid speed fix, including a measured zero. API 24–25 do not expose this field.

## M8.1 compatibility and diagnostics

Physical ORCA G3 observations exposed a code-level compatibility defect: the previous policy required `hasSpeedAccuracy()` on Android 8+ even though this metadata is optional. The ORCA GPSTest observation of missing speed accuracy makes this a plausible explanation for the head unit's unavailable speed, but only an on-device Tonsu Drive diagnostic reading can confirm that it is the actual cause. Reported speed accuracy, when present, still uses the same 1 m/s limit. Missing `hasSpeed()`, stale or out-of-order fixes, and missing or poor horizontal accuracy remain invalid. Course and elevation validation are separate from speed validation. Course requires validated movement of at least 2.5 m/s after subtracting the reported speed uncertainty. When speed uncertainty is absent, course requires at least 3.5 m/s. Missing bearing accuracy permits an estimated course with horizontal accuracy of 25 m or better. Reported bearing uncertainty must still be within 15°. Missing vertical accuracy permits an approximate GPS elevation with horizontal accuracy of 25 m or better, rounded to 10 m for display. The horizontal reading only gates position quality. Reported vertical uncertainty must remain positive and at most 20 m.

Open **Settings → System → GPS Diagnostics** in debug or signed release builds. It reads the existing GPS pipeline once per second while the screen is open; it does not add a location listener. The screen shows permission, GPS provider and enabled state, update receipt and count, fix age, horizontal accuracy, raw speed and `hasSpeed`, optional speed accuracy, validated speed, status and latest rejection, plus automatic driving, scene and movement evidence. **Copy Summary** copies only these fields and excludes coordinates and location history. Trip data and scene timing are unchanged.

These are conservative application thresholds, not a claim of instrument certification. Android speed uncertainty is a 68th-percentile estimate. See the [Android Location API](https://developer.android.com/reference/android/location/Location) for the underlying field semantics.

A native one-second watchdog checks permission/provider changes and expiry; JavaScript expires each accepted reading at its remaining three-second deadline. Missing or inaccurate data clears the current speed immediately. A missing fix displays **Waiting for GPS fix**; an invalid or expired fix displays **Speed unavailable**. Approximate-only access displays **Location permission required**. A disabled GPS provider displays **Location disabled**. A missing GPS provider displays **Speed unavailable**.

Mock-provider and standard ranchu/goldfish emulator readings are labeled **Simulated speed** in debug builds and rejected in release builds. Preview Drive remains separately guarded by `__DEV__`, the existing development setting, and the native debug guard. Providers that silently fabricate data without setting Android's mock flag cannot be reliably identified on arbitrary hardware.

## Animation and scene behavior

Both digits and arc use the same native `displayed` value and animation frame callback. Existing measured-speed behavior is preserved: small changes settle within 80 ms, ongoing animations retarget from the displayed value, and zero, changes over 3 km/h, first readings, and dial overflow settle immediately. The numerical value can exceed the 160 km/h dial limit while the arc remains full scale. No JavaScript frame loop was added. Preview Drive retains its native timeline and simulated label.

The dashboard now consumes verified samples using the [automatic scene policy](automatic-scene-switching.md). GPS loss preserves the scene and invalidates timing evidence; instrument selection does not change the scene.

## Permissions and lifecycle

No permission dialog appears automatically. The user selects GPS speed and taps **Enable precise location**. Android coarse and fine permissions are requested together using `PermissionsAndroid.requestMultiple`; only foreground precise permission enables the GPS subscription. Denial leaves the unavailable instrument visible. Permanent denial changes the explicit action to app settings. Location-disabled state offers location settings. Duplicate concurrent permission requests are suppressed.

Native host pause removes updates, receiver, and watchdog even if JavaScript is busy. JavaScript also stops on background/inactive, clears displayed data, and ignores events while inactive. Resume starts a new subscription without reusing cached speed. Entering Preview Drive, unmounting, and bridge invalidation remove listeners and timers. Closing the instrument keeps the dashboard subscription active.

## Original GPS milestone validation

Validated on 2026-12-24:

- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm run format:check`: passed.
- `npm test -- --watch=false --ci`: 13 suites, 62 tests passed.
- `cd android && ./gradlew :app:assembleDebug :app:testDebugUnitTest`: passed, including four GPS policy tests. Existing Gradle deprecation warnings remain.

| Scenario                         | Evidence                                                                                                                                                                            |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Permission denied/granted        | Android 13 runtime dialog exercised; denied stays unavailable; foreground precise grant starts waiting for fix. Jest covers denial, grant, permanent denial, explicit-only prompts. |
| GPS disabled                     | Android 13 location toggle shows Location disabled; re-enable restarts waiting.                                                                                                     |
| No fix yet                       | Observed Waiting for GPS fix with an empty gauge on emulator.                                                                                                                       |
| Valid speed / zero               | Native policy and hook tests; Android Emulator `geo fix` supplied accepted speed and stationary fixes. Emulator data is explicitly simulated.                                       |
| Sudden acceleration/deceleration | Native policy and hook tests accept changes immediately; emulator velocity injection exercises the existing gauge.                                                                  |
| Stale location                   | Native boundary tests and JS fake-timer tests, including identical-value refresh and delayed delivery.                                                                              |
| Inaccurate/missing speed         | Native tests reject absent speed, missing/poor uncertainty, negative and nonfinite data.                                                                                            |
| Return from another app          | Opened Android Settings and returned; `dumpsys location` confirmed GPS unregistration while away and 1 Hz registration on return; hook tests cover clearing/restart.                |
| Preview Drive                    | Existing dashboard/departure tests, simulated label, theme changes; emulator smoke check.                                                                                           |
| Light/dark                       | Dashboard tests preserve selected instrument and showroom through theme changes; emulator smoke check.                                                                              |

For manual emulator velocity testing, `adb emu help geo fix` documents the optional final velocity argument in **knots**, not m/s. Example: `adb emu geo fix 106.8456 -6.2088 0 10 10` represents about 18.52 km/h. Allow time for a fresh GNSS report. A point injection may keep generating fresh stationary reports; simply ceasing console commands is not a reliable stale-update test. Native/JS deadline tests cover stale timestamps deterministically.

The original milestone had no physical ORCA G3 testing. Subsequent v1.0.0-beta.1 physical testing found the head unit stayed in Showroom while GPSTest measured changing speed. M8.1 diagnostics and the optional metadata fix still require a new signed APK drive test on the ORCA G3 to establish the actual rejection reason and verify driving and return transitions.

## Unused-code cleanup

Removed the unreferenced `DesignPreviewScreen.tsx` and `InfoCard.tsx` prototypes and the unused `@react-native/new-app-screen` template dependency. Removed the obsolete dashboard-to-panel speed prop, an unnecessary gauge width alias, a private bridge type export, and a redundant native status reset. The standalone garage build and vehicle assets remain available.
