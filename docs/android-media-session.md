# Android media sessions

The Universal Media Panel combines Tonsu Drive's shared playback state with external Android media sessions. External discovery uses [MediaSessionManager](https://developer.android.com/reference/android/media/session/MediaSessionManager) and [MediaController](https://developer.android.com/reference/android/media/session/MediaController). Tonsu Music and Tonsu Video share the existing Media3 player and session. The observer excludes that Android session because the dashboard already receives its state and controls through the internal playback bridge.

## Discovery and selection

`ActiveMediaModule` observes the active-session list and controller callbacks. It keeps one callback and a stable process-local ID per tracked token and unregisters obsolete controllers. It tracks playback transitions while the dashboard is covered, then publishes the current selection when the dashboard is visible. The React host shares one external event subscription across dashboard roots.

A media session reporting `STATE_PLAYING` is eligible even when the provider omits metadata, position, and transport actions. Sessions with known non-media audio usage and inactive placeholders are excluded. The observer remembers whether it saw a session playing, so a paused or stopped session can remain visible even if its metadata disappears.

Both arbitration layers prioritize playing sessions. When several sessions are playing, the newer playback activity wins using Android elapsed realtime. Exact ties retain the current session. With no selection, external ties use platform discovery order and cross-source ties have a deterministic internal default. The cross-source arbiter also uses an explicit dashboard action to break an exact playing tie. A selected eligible session stays selected while paused, buffering, or stopped until another plays. The native observer reports the start of genuine external playback, so a session can take over on return to Home even when the provider paused or stopped it during that transition. On disappearance or lost access, the panel selects a remaining eligible session or shows the idle card. Restoring a dashboard without a previous selection uses the available session states and recency.

Selection sends no playback commands. Dashboard visibility and HUD readiness still gate rendering and controls during startup, app coverage, and wake recovery.

## Metadata, progress, and transport

The panel publishes playback status, title, artist, position, duration, and capabilities from the provider. A session with an absent title displays **Untitled track**. Unknown duration or position hides progress. With both available, position advances locally once a second while playing and visible. The native observer has no recurring progress poll.

The panel publishes text and state as soon as selection is ready. A worker handles selected-session artwork and app icons. Bitmap artwork is resized to at most 256 pixels and stored in a bounded cache. An obsolete result is discarded when its session or metadata changes. The Android image loader can render provider URIs when readable. The card uses its existing placeholder when artwork is absent or unreadable.

Play, Pause, Previous, and Next appear as available according to the provider's advertised actions. The external bridge validates authorization, the selected ID, token availability, and current action flags before dispatch. Internal controls use the shared playback bridge and the existing Music and Video visibility rules. Provider applications decide how to implement the commands they advertise. If a Play command is dispatched and the session stays paused or stopped, the panel prompts the user to open the source app to resume.

## Permission and compatibility

Use **Tonsu Drive Settings → System → Media access → Notification access**, or **Enable Media Access** on the idle card. Enable **Tonsu Drive media access** through Android Settings. Android grants notification-listener authorization. The service uses lifecycle events to refresh MediaSession discovery and leaves notification contents unread. Authorization changes and Android session availability are checked independently. When access is unavailable, internal controls remain available.

YouTube Music, YouTube, Spotify, and other players can participate if Android exposes an active, compatible session to Tonsu Drive. Metadata, artwork access, available commands, background playback, and work-profile visibility depend on the provider and Android device. See the [Phase 6 M2.1 verification record](verification/phase-6-universal-media-panel.md) for evidence and physical QA.

## Tonsu Video dashboard integration (M6.4)

The dashboard uses the effective mode of the shared player to label internal playback. A video presented in audio-only mode is attributed to Tonsu Music. A video in video mode uses the Tonsu Video icon, the shared title and duration policies, and a cached static thumbnail. The same dashboard card serves showroom and driving layouts.

Selecting metadata or artwork opens Tonsu Music Now Playing or the current Tonsu Video player. For paused video, the header preserves pause and position. Dashboard Play resumes eligible background video audio on the shared session. When background playback is disabled or audio eligibility has not been confirmed, it opens the visible player with a one-time play request. Native playback checks the expected entry, mode and surface for that request. The video screen uses its existing surface owner for window and playback cleanup.

Up Next reads the existing effective queue and highlights the current entry. Video rows in a video-mode queue use landscape thumbnails and known durations. Audio rows retain their artwork treatment. Selecting an upcoming video from the dashboard opens the same visible player before issuing the queue command. External providers retain their Android-reported transport capabilities.

## Original media-access validation

Passed TypeScript, ESLint, Prettier, all 52 Jest tests in 12 suites, Android debug assembly and three Kotlin selection unit tests. On the emulator, verified the permission-required card and opening notification access settings. Hook tests simulate grant, revoke, paused, playing, session disappearance and lifecycle. No notification permission was silently enabled and no live third-party playback or physical ORCA G3 test is claimed.
