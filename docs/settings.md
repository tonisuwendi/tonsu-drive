# Launcher settings

Open **Tonsu Drive Settings** from the dashboard dock. Use **Dashboard** or Android Back to return. The settings screen uses the launcher theme and clock format, as does All Apps.

| Category          | Controls                                                                                                                                                                                                                                        |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vehicle           | Preview and select an installed vehicle. Toyota Rush is the default; BMW M4 F82 is also bundled.                                                                                                                                                |
| Appearance        | Light, Dark, or Auto. Auto uses local time and selects Light from 06:00 until 18:00. Choose a 12-hour or 24-hour clock. The dashboard’s theme shortcut sets the opposite manual theme.                                                          |
| Startup & Driving | Turn the startup animation on or off, enable it on an eligible dashboard wake, override Reduce motion for it, replay it on demand, toggle GPS-based scene switching, and set the return delay to 30 seconds, 1 minute, 3 minutes, or 5 minutes. |
| System            | Check precise or approximate location permission, notification listener authorization, and Android’s resolved default home app. Open Android Settings or choose **Run setup again**.                                                            |
| About             | View the version of the installed Android build and open the GitHub repository or MIT license.                                                                                                                                                  |

## Vehicle gallery

Choose Toyota Rush or BMW M4 F82 from the artwork cards. The selection is
saved immediately. Use **Preview scene** and **Preview lighting** to view the
selected vehicle's Showroom or Driving artwork in Day or Night. The preview
starts in Showroom with the current theme. These controls stay in the gallery
and leave the live theme, GPS-based scene switching, and trip recording alone.

For BMW, **Startup & Driving → Decorative vehicle lighting** enables the
startup lamp reveal and the dashboard lighting effects. It defaults to on.
Switching it off uses the fully lit still artwork and leaves the startup
sequence, scene transitions, and road motion available. Force startup and
Force dashboard animations keep their existing roles as Reduce Motion
overrides for their respective animation sequences.

## Defaults and storage

Fresh installations use Toyota Rush, Dark, a 24-hour clock, startup animation enabled, automatic driving enabled, and a one-minute return delay. The launcher waits for Android SharedPreferences before opening [first-time setup](onboarding.md) or the dashboard. It validates a versioned snapshot field by field and falls back to defaults for unsupported values or unreadable data. Writes save the entire snapshot to the private `launcher` store under `preferences.v1`. The dock continues to store its pins independently.

[`sceneArtwork.ts`](../src/features/dashboard/scene/sceneArtwork.ts) is the registry for production vehicle profiles. Settings, onboarding, and stored vehicle IDs resolve through this registry. Each [profile](../src/features/dashboard/scene/vehicleProfile.ts) defines its branding, themed artwork, scene geometry, and optional road motion, transitions, and lighting. Register a vehicle once its required artwork is ready. The fade startup and crossfade departure use the scene artwork directly. The Rush turn and departure presets use their calibrated atlases, layers, and keyframes.

## App Pairs shortcut

**Appearance → Show App Pairs shortcut** controls the fixed shortcut in the dashboard dock and defaults to on. Your saved pairs remain accessible under **All Apps → App Pairs** when the shortcut is hidden. See [App Pairs](app-pairs.md).

## Driving Information

The Dashboard tab controls the compass, elevation, and GPS status independently. All three are enabled by default during a drive, including for existing installations. Tap **GPS available** to see the estimated horizontal position accuracy in meters. The showroom reports GPS availability in its connectivity panel.

The compass follows GPS course during validated movement. It shows **Course est.** when bearing accuracy is unavailable and **Last course** when it holds the last accepted direction. Elevation uses approximate GPS altitude relative to the WGS84 ellipsoid. A strong position fix can provide an estimate rounded to 10 m when vertical accuracy is unavailable. Reported vertical accuracy outside the accepted range makes the elevation unavailable. Both use the existing Android GPS stream that supplies speed and the Trip Computer.

## Driving and lifecycle

**Startup animation** controls automatic playback after a fresh launcher process loads saved preferences. **Startup Animation on Wake** defaults to off, including for existing installs. Enable both switches to play on an eligible wake when the same uncovered Showroom dashboard owns foreground before sleep and after wake. Home presses and ordinary app returns leave the current screen in place. Short ACC OFF periods can fall below the five-second estimated suspend threshold. If Android briefly becomes non-interactive during an active startup, the same eligible dashboard can continue that run once. Detected driving blocks playback, and unavailable GPS cannot establish that the vehicle is stationary. See the [ORCA verification record](verification/phase-6-acc-lifecycle.md).

Replay closes Settings and starts a new run even when automatic startup is disabled. **Force startup animation** defaults to off and allows automatic startup and explicit Replay with Android Reduce motion enabled. **Animation status** shows the motion setting, override, last trigger, and outcome. **Skip** ends the current run. If required artwork or video fails to prepare, startup exits to the dashboard.

GPS remains available for the speedometer when automatic driving is disabled. Disabling automatic driving returns the dashboard to the showroom. The development-only Drive Preview uses its own simulation, and a GPS outage clears movement evidence. See [Automatic GPS scene switching](automatic-scene-switching.md).

## System permissions

System status refreshes after you return from Android Settings. GPS requires precise location access. To show and control sessions from other apps, open **System → Media access → Notification access** and enable **Tonsu Drive media access** in Android Settings. You can revoke it on the same page. Tonsu Music and Tonsu Video work independently of this permission. Android can report authorization while the session API is temporarily unavailable. See [Android media sessions](android-media-session.md).

Home selection tries Android's Home app page, then Default apps, then the main Settings screen when a vendor does not expose the dedicated activity. A vendor-specific launcher may require its own selection screen.

Android debug builds also offer **Media Library Test** under System. Use it to authorize folders, scan local media, or inspect a catalog entry. [Media Library and USB Storage](media-library.md)

The Android debug **Audio Playback Test** uses the shared native player to exercise queue controls, audio-only video playback, and source recovery. [Shared audio playback](audio-playback.md)

## Verification

Use a landscape emulator or head unit at 1280 × 720 to check each category, both themes, Android Back, and the Dashboard shortcut. Change the clock, theme, startup switch, and driving preferences, then force-stop and relaunch to verify restoration. Open system settings, change a permission or home app, and return to check that the status updates. Verify real GPS transitions on hardware with a reliable fix.

**Performance Diagnostics** in Android debug builds samples the app process, the Settings window, the local media engine and thumbnail cache while monitoring is enabled. See the [performance and diagnostics guide](performance.md).

**GPS Diagnostics** is available under System in both debug and release builds. It shows the existing GPS pipeline's permission, provider, fix quality and validation status, plus scene evidence. Copy Summary omits coordinates and location history. See the [GPS speed guide](gps-speed.md).

**Lifecycle Diagnostics** is available under System in debug and release builds. It shows the current process session, Android interactive state, clock-based suspend estimates, and up to 120 recent lifecycle and startup events. Use **Copy Summary** to save evidence locally and **Clear History** to reset it. The timeline uses Android observations and cannot identify ignition, gear, or reverse camera state.
