# Customizable App Dock v1

The existing floating glass dock now contains user pins followed by permanent All Apps and Tonsu Drive Settings buttons. Home is removed. The dock shows up to five app slots alongside the permanent system buttons. Older configurations with extra pins can still scroll horizontally.

## Files and execution flow

- `src/features/dock/model.ts`: reusable app/component identities, separate system shortcuts, default selection and immutable add/remove/move operations.
- `applications.ts`: native discovery and launching adapter; sorts authentic labels and translates launch failures into user messages.
- `preferences.ts`: versioned JSON validation and serialization; persists only identities, never icon blobs.
- `useDock.ts`: loads on dashboard readiness and foreground return, serializes discovery and edits, initializes defaults once, and saves before publishing state. Failed saves preserve the previous visible configuration.
- `AppIcon.tsx`: authentic icon rendering with a neutral fallback for broken resources.
- `DockScreens.tsx`: responsive All Apps drawer. The Settings button opens [launcher settings](settings.md).
- `src/features/dashboard/components/DockBar.tsx`: glass dock renderer and long-press menu.
- `android/app/src/main/java/com/tonsudrive/LauncherAppsModule.kt`: PackageManager discovery, icon rasterization, component launching and private SharedPreferences storage. Icon discovery and disk writes run on a worker thread.
- `DashboardPackage.kt`: registers the new bridge alongside the existing device module.
- `android/app/src/main/AndroidManifest.xml`: narrowly scoped launcher, music-selector and content video queries. No QUERY_ALL_PACKAGES or new permissions.
- `__tests__/dock.test.ts`, `useDock.test.tsx`, `applications.test.ts`, `DockBar.test.tsx`: model, persistence, lifecycle, serialized edits, errors and launching tests.
- `__tests__/DashboardScreen.test.tsx`: async React act boundaries for the new asynchronous dock load.

## Discovery and defaults

Discovery uses MAIN + LAUNCHER activities for the current Android user. Only enabled, exported launchable activities appear, excluding Tonsu Drive itself. Labels and icons come from each ResolveInfo, preserving activity aliases and multiple distinct launcher components. Explicit launches revalidate the component against installed launchable activities, then use Intent.makeMainActivity. Missing, disabled or inaccessible activities return an unavailable result.

The default order is installed Maps, Tonsu Music, YouTube, YouTube Music, and an eligible OEM video app when available. Tonsu Video is available in All Apps and starts unpinned. Both built-in apps use launcher-local identities. OEM video requires a preinstalled/updated-system app declaring CATEGORY_VIDEO and handling content video intents; OEM music requires CATEGORY_AUDIO and the APP_MUSIC selector. Google packages and VLC are excluded from OEM defaults. Each OEM role must have exactly one matching launcher activity; ambiguous or unclassified players are omitted. No gallery/file-manager label heuristics or assumed OEM package names are used. Below Android 8, OEM classification is omitted because application categories are unavailable.

Android documents the launcher discovery pattern in [Intents and intent filters](https://developer.android.com/guide/components/intents-filters) and category metadata in [ApplicationInfo](https://developer.android.com/reference/android/content/pm/ApplicationInfo).

## Storage

Private SharedPreferences `dock`, key `configuration.v1`, stores a version 1 list of external component identities and built-in identities. Tonsu Video is stored as `{ kind: 'builtin', id: 'tonsu-video' }`. Existing `tonsu-music` IDs, external pins, and saved order use the same schema. A missing preference initializes defaults; an empty saved array stays empty. Saved customization is never automatically rebuilt when new apps appear or USB connects. Unknown/corrupt configuration produces an error and is preserved until an explicit Restore Defaults. Missing components remain saved and hidden from the dock until the same target becomes available again.

## Interactions

- Open All Apps, long-press an application, then choose Add to Dock. Pinned applications display Pinned. If all five slots are occupied, choose the slot to replace or cancel.
- Tap an app in either the drawer or dock to launch it. Tonsu Video opens the local video library, where Resume is available for the current item.
- Open [App Pairs](app-pairs.md) from the fixed dashboard shortcut or via **All Apps → App Pairs**. Set dock visibility under **Settings → Appearance → Show App Pairs shortcut**.
- Move a pin by holding and dragging it. Drag it upward to remove it, or hold and release it to open its removal menu.
- Restore dock defaults from the All Apps footer. See [Dock gestures](dock-interactions.md) for details.
- Closing a modal keeps dashboard state. External launch/return does not remount the dashboard or deliberately replay startup.

## Safety and limitations

Single external app launches use the existing Android launcher path. App Pairs exclude Tonsu Video and external apps identified as video-restricted. On the built-in video path, the native surface gates video playback. Use visible playback on the emulator or while parked and follow any vehicle or OEM restrictions.

Only the current Android user is supported; managed/work-profile launching is outside v1. OEMs omitting category metadata may have no automatic local-player defaults and users can pin their real players manually. Icons are loaded in a single discovery snapshot; very large app inventories may benefit from a future paged icon cache. No custom player, installation, USB-triggered changes, or physical ORCA G3 compatibility claim is included.

## Original dock validation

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
