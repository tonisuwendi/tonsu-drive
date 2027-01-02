# Beta 8 release readiness and Phase 6 closeout

Phase 6 implementation is complete. The Android candidate is `1.0.0-beta.8` (`1000008`). Production signature matching, the signed update on ORCA G3, the remaining hardware checks and asset distribution clearance are the owner publication gates. [Release notes](../releases/v1.0.0-beta.8.md) · [Release commands](../release.md)

## Phase 6 evidence

| Area                                    | Verified behavior                                                                                                                                                                                                                                             | Remaining validation                                                                                                                                                                                              |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ACC lifecycle diagnostics and detection | Physical ORCA G3 traces captured standby and wake, short gaps, and task restoration. The app keeps a local history of up to 120 observations and uses Android power, clock and window evidence.                                                               | Check reverse-camera windows and restored external tasks on the target firmware. Android evidence cannot identify ignition, gear or parking brake state.                                                          |
| Startup on wake and presentation timing | Owner reported a seamless dashboard wake on the earlier M1.3.3 ORCA build, with no ORCA logo, live dashboard flash or prolonged black screen in that trial. The staged Showroom uses the existing artwork and startup assets.                                 | Verify the production-signed Beta 8 build, both vehicle profiles, short and long sleeps, and ordinary Home and app returns. Certain firmware render paths can expose a cached frame.                              |
| Engine-crank interruption recovery      | BMW passed two physical cranking trials under M1.3.4. Toyota Rush recovery passed emulator screen cycling.                                                                                                                                                    | Toyota Rush physical crank trial and broader firmware coverage. Recovery requires a witnessed non-interactive transition and the same eligible dashboard within eight seconds. There is one continuation per run. |
| Universal Media Panel                   | On Android 13, platform fixtures covered sparse sessions, source selection, supported controls, revocation and process restoration. In the owner's YouTube emulator test, Android routed Play to YouTube and that session remained stopped in the background. | Check YouTube Music, YouTube and Spotify on ORCA G3 with Notification Access on. Metadata and background playback depend on the provider and its exposed session.                                                 |
| Vehicle-specific driving calibration    | Native tests cover BMW at 1.75× at 40 km/h, the 3.5× cap at 80 km/h, smooth stopping and the unchanged Toyota Rush curve. Both profiles have recorded emulator previews.                                                                                      | Review the final BMW calibration and frame timing during normal driving on ORCA G3.                                                                                                                               |

New wake startup needs at least five seconds of estimated suspend, so short ACC OFF intervals can return straight to the dashboard. Detected driving blocks startup. Stale or unavailable GPS cannot establish that the vehicle is parked. Recovery can end on process or window recreation, navigation, or expiry.

[M1 lifecycle evidence and test cases](phase-6-acc-lifecycle.md) · [M2.1 media evidence and provider checklist](phase-6-universal-media-panel.md) · [M2.2 calibration analysis and clips](phase-6-driving-animation-calibration.md)

## Beta 7 upgrade compatibility

- The published Beta 7 checksum and APK signature verified. APK inspection shows both versions use `com.tonsudrive`, min SDK 24, target SDK 37, and the same four ABIs. The version code increases from `1000007` to `1000008`.
- The manifest, production signing configuration, dock, App Pairs, media catalog, music collections, playback store and trip storage formats are unchanged from Beta 7. Launcher preferences still use `preferences.v1`. A missing `startupAnimationOnWake` field decodes to `false`.
- An isolated Android 13 emulator accepted an in-place update from the published Beta 7 APK to the Beta 8 release build after both were signed with the same disposable test certificate. Seeded launcher preferences, dock pins, App Pairs, catalog records, collections, the playback checkpoint and trip history survived. The Beta 8 dashboard reopened on the saved BMW profile and displayed the saved App Pair. The existing startup switch and new wake switch both displayed off. The owner still needs to compare the production certificates and run the signed upgrade on the head unit. [Android app signing](https://developer.android.com/studio/publish/app-signing)

## Candidate checks

- 325 Jest tests across 44 suites and 122 Kotlin tests across 16 suites passed.
- TypeScript and ESLint passed. ESLint reported three existing warnings. Prettier passed for repository files and the new release documents. The full local workspace scan flagged 11 ignored preview JSON files.
- `:app:testDebugUnitTest :app:assembleRelease` passed, including Android release lint. The unsigned APK includes the JavaScript bundle and all four ABIs. Gradle's release signing validation passed with the disposable test key.

## Remaining owner checks

1. Build with the existing production key and compare its certificate against the published Beta 7 APK using the [release guide](../release.md). Install over Beta 7 on the parked ORCA G3. Confirm launcher preferences, dock pins, App Pairs, media sources, collections, queue and position, and trip history. Check that **Startup Animation on Wake** starts off for an installation without that preference.
2. Use the [lifecycle checklist](phase-6-acc-lifecycle.md) to check both profiles, cranking recovery, reverse-camera and external-task restoration, Skip, short sleep and normal Home behavior. Capture Lifecycle Diagnostics when behavior differs.
3. Use the [media checklist](phase-6-universal-media-panel.md#physical-orca-g3-qa) to confirm external session handoff, command routing and internal playback continuity on the head unit.
4. Review the [approved BMW calibration](phase-6-driving-animation-calibration.md) during normal driving.
5. Resolve the existing [asset distribution provenance](../assets.md) before publishing. The Phase 6 range adds no artwork or startup media files. The clearance review also covers the artwork already published with Beta 7.

After the owner checks and main-branch CI pass, follow the [release guide](../release.md) for the approved tag push. The tag triggers signing and publication.
