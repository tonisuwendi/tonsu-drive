# Android media sessions

The dashboard media card now uses the platform MediaSessionManager through an explicitly enabled NotificationListenerService. The listener only reports connection lifecycle; notification payloads are never read, stored or sent anywhere. No privileged MEDIA_CONTENT_CONTROL, storage, or additional runtime permissions are requested.

## Files and flow

- `MediaAccessService.kt`: notification-listener connection/disconnection signals.
- `ActiveMediaModule.kt`: registers active-session and controller callbacks while the card is foregrounded, serializes snapshots, validates supported transport commands and handles authorization/settings.
- `MediaSelection.kt`: pure deterministic session selection, tested by `MediaSelectionTest.kt`.
- Android manifest and DashboardPackage register the service and bridge; app Gradle adds JUnit for native unit tests.
- `src/features/media/activeMedia.ts`: native snapshot/transport types and playback-position calculation.
- `useActiveMediaSession.ts`: one event subscription, foreground refresh, cleanup and one-second local progress clock.
- `ConnectedMediaPanel.tsx`: maps snapshot fields/capabilities to the existing presentation contract and isolates progress renders from DashboardScreen.
- MediaPanel adds concise permission/loading/error text and an Enable Media Access action. DashboardScreen uses the connected card. Native sessions take priority; the legacy sample is only usable in development when no media bridge exists.
- `__tests__/activeMedia.test.tsx`: position/speed/clamping, permission/ready/paused/empty transitions, foreground/background and listener cleanup.

## Selection and transport

Only playing or paused controllers are suitable. Playing wins over paused. Relevance records playback-state transitions using Android's position-update timestamp; ordinary metadata/position callbacks do not change it. The most recently relevant playing controller wins, retaining the current controller on ties. If none is playing, the current suitable paused controller remains selected; otherwise the newest paused candidate is used. Disappearing controllers are removed and selection refreshes. Session tokens receive process-local UUID identities that remain stable for a controller during resume. They are never persisted.

Play, pause, previous and next are exposed only when supported by PlaybackState actions, including play/pause toggle support. Native commands verify authorization and the selected session identity again. They never launch an application. Failure refreshes the snapshot and displays a concise message. USB connection and dock launches do not select a media source.

## Artwork and progress

Native bitmap artwork is resized to at most 256 pixels on a worker thread and written to an eight-file cache keyed by session identity and bitmap generation. Old files are evicted. Bitmap data never crosses the bridge. Metadata content/file/HTTP(S) URIs are passed through to the existing Image view; revoked/unreadable images retain the record placeholder. Access to content URIs still depends on the publishing app and Android grants. Remote URLs may be fetched by the image loader; there is no separate cloud integration.

Snapshots include duration, position, speed, state, supported actions and update time. Native elapsed-realtime correction accounts for age of PlaybackState. The card advances locally at one-second intervals while playing and foregrounded, freezes while paused, and resets on new snapshots/seeks. Unknown position or duration hides the progress bar; live streams are not assigned a fabricated duration. No recurring native position polling is used.

## Permission and compatibility

Enable Media Access opens Android's notification-listener settings. The user must enable access manually; no silent grant occurs. Returning refreshes authorization and sessions. Service disconnection and permission revocation clear the selected controller. Android's permission page grants broad notification-listener access, but Tonsu Drive uses it solely for the supported MediaSession API described in [Android documentation](https://developer.android.com/reference/android/media/session/MediaSessionManager).

Compatibility depends on each player publishing a valid session, metadata, supported actions and accessible artwork. This does not add a player or library scanner. Work profiles and OEM session restrictions may differ. The paused fallback does not guarantee restoration of a session after its owner removes it. The observer can discover Tonsu Drive’s own session alongside other Android sessions. The internal controller connects directly to its native service. [Shared audio playback](audio-playback.md) ORCA G3 physical performance and actual YouTube Music/VLC/OEM transport interoperability remain to be tested.

## Validation

Passed TypeScript, ESLint, Prettier, all 52 Jest tests in 12 suites, Android debug assembly and three Kotlin selection unit tests. On the emulator, verified the permission-required card and opening notification access settings. Hook tests simulate grant, revoke, paused, playing, session disappearance and lifecycle. No notification permission was silently enabled and no live third-party playback or physical ORCA G3 test is claimed.
