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
- MediaPanel adds concise permission/loading/error text and an Enable Media Access action. DashboardScreen uses the connected card. The unified controller selects between the shared Tonsu Drive playback engine and eligible external Android sessions.
- `__tests__/activeMedia.test.tsx`: position/speed/clamping, permission/ready/paused/empty transitions, foreground/background and listener cleanup.

## Selection and transport

Playing sessions take priority. Buffering retains the active source when consistent with playback activity. Paused and stopped sessions are compared by the last genuine playback activity using Android monotonic timestamps. Opening an app or receiving a metadata update does not count as playback. Session tokens receive process-local IDs that remain stable while the controller is tracked.

Play, pause, previous and next are exposed only when supported by PlaybackState actions, including play/pause toggle support. Native commands verify authorization and the selected session identity again. They never launch an application. Failure refreshes the snapshot and displays a concise message. USB connection and dock launches do not select a media source.

## Artwork and progress

Native bitmap artwork is resized to at most 256 pixels on a worker thread and written to an eight-file cache keyed by session identity and bitmap generation. Old files are evicted. Bitmap data never crosses the bridge. Metadata content/file/HTTP(S) URIs are passed through to the existing Image view; revoked/unreadable images retain the record placeholder. Access to content URIs still depends on the publishing app and Android grants. Remote URLs may be fetched by the image loader; there is no separate cloud integration.

Snapshots include duration, position, speed, state, supported actions and update time. Native elapsed-realtime correction accounts for age of PlaybackState. The card advances locally at one-second intervals while playing and foregrounded, freezes while paused, and resets on new snapshots/seeks. Unknown position or duration hides the progress bar; live streams are not assigned a fabricated duration. No recurring native position polling is used.

## Permission and compatibility

Enable Media Access opens Android's notification-listener settings. The user must enable access manually; no silent grant occurs. Returning refreshes authorization and sessions. Service disconnection and permission revocation clear the selected controller. Android's permission page grants broad notification-listener access, but Tonsu Drive uses it solely for the supported MediaSession API described in [Android documentation](https://developer.android.com/reference/android/media/session/MediaSessionManager).

Compatibility depends on each player publishing a valid session, metadata, supported actions and accessible artwork. This does not add a player or library scanner. Work profiles and OEM session restrictions may differ. The paused fallback does not guarantee restoration of a session after its owner removes it. The external observer excludes Tonsu Drive’s own Android session. The unified controller reads it through the internal playback bridge. [Shared audio playback](audio-playback.md) ORCA G3 physical performance and actual YouTube Music/VLC/OEM transport interoperability remain to be tested.

## Tonsu Video dashboard integration (M6.4)

The dashboard uses the effective mode of the shared player to label internal playback. A video presented in audio-only mode is attributed to Tonsu Music. A video in video mode uses the Tonsu Video icon, the shared title and duration policies, and a cached static thumbnail. The same dashboard card serves showroom and driving layouts.

Selecting metadata or artwork opens Tonsu Music Now Playing or the current Tonsu Video player. For paused video, the header preserves pause and position. Dashboard Play resumes eligible background video audio on the shared session. When background playback is disabled or audio eligibility has not been confirmed, it opens the visible player with a one-time play request. Native playback checks the expected entry, mode and surface for that request. The video screen uses its existing surface owner for window and playback cleanup.

Up Next reads the existing effective queue and highlights the current entry. Video rows in a video-mode queue use landscape thumbnails and known durations. Audio rows retain their artwork treatment. Selecting an upcoming video from the dashboard opens the same visible player before issuing the queue command. External providers retain their Android-reported transport capabilities.

## Original media-access validation

Passed TypeScript, ESLint, Prettier, all 52 Jest tests in 12 suites, Android debug assembly and three Kotlin selection unit tests. On the emulator, verified the permission-required card and opening notification access settings. Hook tests simulate grant, revoke, paused, playing, session disappearance and lifecycle. No notification permission was silently enabled and no live third-party playback or physical ORCA G3 test is claimed.
