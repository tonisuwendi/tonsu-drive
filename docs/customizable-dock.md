# Customizable App Dock v1

The existing floating glass dock now contains user pins followed by permanent All Apps and Tonsu Drive Settings buttons. Home is removed. Up to six pins are visible at once; additional pins scroll horizontally while system buttons remain fixed. Dashboard artwork, startup, driving scene, speedometer and media UI are unchanged.

## Files and execution flow

- `src/features/dock/model.ts`: reusable app/component identities, separate system shortcuts, default selection and immutable add/remove/move operations.
- `applications.ts`: native discovery and launching adapter; sorts authentic labels and translates launch failures into user messages.
- `preferences.ts`: versioned JSON validation and serialization; persists only identities, never icon blobs.
- `useDock.ts`: loads on dashboard readiness and foreground return, serializes discovery and edits, initializes defaults once, and saves before publishing state. Failed saves preserve the previous visible configuration.
- `AppIcon.tsx`: authentic icon rendering with a neutral fallback for broken resources.
- `DockScreens.tsx`: responsive All Apps drawer and minimal Settings / Dock Customization modal.
- `src/features/dashboard/components/DockBar.tsx`: glass dock renderer and long-press menu.
- `android/app/src/main/java/com/tonsudrive/LauncherAppsModule.kt`: PackageManager discovery, icon rasterization, component launching and private SharedPreferences storage. Icon discovery and disk writes run on a worker thread.
- `DashboardPackage.kt`: registers the new bridge alongside the existing device module.
- `android/app/src/main/AndroidManifest.xml`: narrowly scoped launcher, music-selector and content video queries. No QUERY_ALL_PACKAGES or new permissions.
- `__tests__/dock.test.ts`, `useDock.test.tsx`, `applications.test.ts`, `DockBar.test.tsx`: model, persistence, lifecycle, serialized edits, errors and launching tests.
- `__tests__/DashboardScreen.test.tsx`: async React act boundaries for the new asynchronous dock load.

## Discovery and defaults

Discovery uses MAIN + LAUNCHER activities for the current Android user. Only enabled, exported launchable activities appear, excluding Tonsu Drive itself. Labels and icons come from each ResolveInfo, preserving activity aliases and multiple distinct launcher components. Explicit launches revalidate the component against installed launchable activities, then use Intent.makeMainActivity. Missing, disabled or inaccessible activities return an unavailable result.

First initialization tries installed Maps, YouTube, then YouTube Music, in that order. OEM video requires a preinstalled/updated-system app declaring CATEGORY_VIDEO and handling content video intents; OEM music requires CATEGORY_AUDIO and the APP_MUSIC selector. Google packages and VLC are excluded from OEM defaults. Each OEM role must have exactly one matching launcher activity; ambiguous or unclassified players are omitted. No gallery/file-manager label heuristics or assumed OEM package names are used. Below Android 8, OEM classification is omitted because application categories are unavailable.

Android documents the launcher discovery pattern in [Intents and intent filters](https://developer.android.com/guide/components/intents-filters) and category metadata in [ApplicationInfo](https://developer.android.com/reference/android/content/pm/ApplicationInfo).

## Storage

Private SharedPreferences `dock`, key `configuration.v1`, stores `{ version: 1, pins: [{ kind: 'app', packageName, componentName }] }`. A missing preference initializes defaults; an empty saved array stays empty. Saved customization is never automatically rebuilt when new apps appear or USB connects. Unknown/corrupt configuration produces an error and is preserved until an explicit Restore Defaults. Missing components remain saved and are listed as unavailable in Settings; they are hidden from the dock and reappear if the same target becomes available again.

## Interactions

- Open All Apps, long-press an application, then choose Add to Dock. Pinned applications display Pinned and cannot be duplicated.
- Tap an app in either drawer or dock to launch it.
- Long-press a pin for Remove from Dock or Move. Move opens Dock Customization.
- Open Tonsu Drive Settings to move pins earlier/later using accessible buttons, remove unavailable pins or Restore Defaults against a fresh discovery snapshot.
- Closing a modal keeps dashboard state. External launch/return does not remount the dashboard or deliberately replay startup.

## Safety and limitations

There is no verified vehicle parking/speed provider in this milestone. Native launches of known video-capable applications (CATEGORY_VIDEO, video intent handlers, and YouTube) fail closed with a clear parking-unavailable message, even in the showroom. Pinning remains available. A trusted parked-state integration is needed to enable parked video launch. Category and intent metadata are conservative signals, not certification of arbitrary third-party app behavior; video-capable browsers or mixed media apps may also be blocked.

Only the current Android user is supported; managed/work-profile launching is outside v1. OEMs omitting category metadata may have no automatic local-player defaults and users can pin their real players manually. Icons are loaded in a single discovery snapshot; very large app inventories may benefit from a future paged icon cache. No custom player, installation, USB-triggered changes, or physical ORCA G3 compatibility claim is included.

## Validation

Passed TypeScript (both projects), ESLint without warnings, Prettier, all 45 Jest tests across 10 suites, and Android `:app:assembleDebug`. Existing Gradle deprecation warnings remain.

On the connected Android emulator at 1280 × 720, verified:

- Discovery of real installed app names and icons; defaults selected Maps, YouTube and YouTube Music, with OEM players omitted.
- Long-press Add to Dock from All Apps and Pinned indicators.
- Moving Clock earlier in Settings; saved order survived force-stop/restart.
- Explicit Clock component launch confirmed in Android activity state; Back returned to the existing dashboard without replaying startup.
- Long-press removal from the dock.
- Six saved pins with horizontal scrolling to the sixth before the visible capacity was raised to six; All Apps and Settings stayed visible.
- Dark and light dock styling.
- YouTube launch blocked with the parking-unavailable message.
- Explicit Restore Defaults rebuilt the three available preferred pins.

Missing-component handling, duplicate prevention, persistence failures and ambiguous OEM defaults are covered by automated tests; actual ORCA player discovery and physical driving restrictions require device testing. No physical ORCA G3 was tested.
