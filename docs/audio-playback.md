# Shared audio playback

**Settings → System → Audio Playback Test** opens the Android debug interface. It reads the Phase 1 catalog and controls the same native session that Android presents in its media controls.

## Native architecture

Tonsu Drive pins the stable AndroidX Media3 1.11.1 ExoPlayer and session artifacts. They build against the existing SDK 37 configuration and support the app’s API 24 minimum. Android 13 on the ORCA emulator is the primary validation environment. [Media3 release notes](https://developer.android.com/jetpack/androidx/releases/media3)

- `TonsuPlaybackService.kt` owns one ExoPlayer and one MediaSession. Media3 publishes the playback notification and manages foreground promotion. The service starts on demand when a controller connects. It releases its player, session, storage receiver, and observers at destruction. Media3’s task-removal policy keeps ongoing playback active after the Activity’s task is dismissed. The service checkpoints first.
- `PlaybackEngine.kt` keeps command semantics and playback state on the player looper. Catalog lookups and descriptor checks run on a separate worker. The playlist stays in Media3, which advances items and applies shuffle and repeat. The engine tracks queue-entry IDs and the shuffle permutation needed to restore and update that playlist.
- `PlaybackResolver.kt` batches catalog lookups by source and serves only original authorized content URIs. It verifies the initial selection and checks the active source on storage changes, playback transitions, foreground reconnect, and periodically during playback. Android checks actual URI access when Media3 opens each item. Each saved occurrence remains pinned to its original source.
- `PlaybackStore.kt` writes a private, versioned atomic checkpoint. It records the occurrence IDs, selected item, position, mode, shuffle order, repeat, previous play intent, and timestamp. Writes run on one disk worker. During active playback, position is checkpointed every five seconds. Queue edits, seeks, and transport changes also checkpoint. A service connection restores the queue and position paused, including when the prior intent was to play. Pressing Play at a completed checkpoint restarts that item.
- `PlaybackModule.kt` binds a Media3 controller on demand. App-only commands use the same session and release the controller when there are no outstanding requests or listeners. The service sends event-driven snapshots and position updates every 1.5 seconds while playing and observed. Queue pages contain at most 60 entries.

The manifest declares a media playback foreground service and the corresponding Android permission. The session admits Android-trusted controllers and the Media3 system notification controller. External transport commands cover play, pause, seek, previous, next, and stop. Playlist mutations require a controller running under Tonsu Drive’s UID. This preserves the existing external session observer’s normal selection rules. The observer may discover the one internal session when notification access is already authorized. Internal controls connect directly through Media3. [MediaSession background playback](https://developer.android.com/media/media3/session/background-playback)

ExoPlayer uses media audio attributes and manages focus and noisy output changes. Android and Media3 handle interruptions and ducking. The engine tracks explicit pause and stop and cancels pending play preparation on those actions. Foreground service startup refusal pauses the player and asks the user to start playback from the app.

## Audio-only mode and playback recovery

Audio-only presentation disables video and subtitle selection and requires selected audio. Visible video requires a selected video track. A silent video can play in Tonsu Video. Catalog metadata and artwork are optional and never trigger playback recovery.

| Failure                                               | Policy                                                                                                                                                                                                                     |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Malformed container or manifest                       | Skip if playback was requested.                                                                                                                                                                                            |
| Unsupported container, codec, or decoder capabilities | Skip if playback was requested. When no extractor recognizes the bytes, report that the file may be damaged or unsupported.                                                                                                |
| Decoder initialization or query failure               | Media3 can try other available decoders during initialization. After Media3 reports failure, advance the queue.                                                                                                            |
| Recoverable decoder failure                           | Retry once for a reclaimed decoder, a codec exception that reports itself recoverable or transient, or a decoder failure associated with a recent video seek or surface change. Other decoding failures advance the queue. |
| Missing file on an available source                   | Advance when playback was requested.                                                                                                                                                                                       |
| Offline source or denied access                       | Pause on the same occurrence and keep its position and queue. Press Play after the original source is available.                                                                                                           |
| Temporary read failure or I/O timeout                 | Retry once after checking the original source.                                                                                                                                                                             |
| Unknown error                                         | Advance if playback was requested. If source verification times out, stop on the affected occurrence.                                                                                                                      |

An automatic retry waits at least 300 ms from failure. It uses the same player, source and occurrence at the retained position, with the same mode, shuffle, repeat, playback speed and applicable track overrides. A five-second deadline caps the recovery decision while the storage provider is unresponsive. Media3 reports local load failures to the engine without its default load retry sequence. Explicit playback attempts reset the retry budget. Successful playback resets it at the next existing five-second checkpoint once media position has advanced at least one second. Pause, Stop, manual selection, video ownership changes and audio focus loss cancel pending decisions.

Failure traversal follows the effective shuffle or sequential order by occurrence ID. Repeat One uses forward-only traversal on failure. Repeat All can wrap to as-yet-unfailed occurrences in the current episode. The engine stops with an exhaustion message when a multi-item traversal has no eligible successor. Terminal errors keep the affected occurrence selected and retain the entire queue and library. A paused session never advances on failure.

The dashboard card, Music and Video share a dismissible skip notice. It names the first failed occurrence, gives the reason and counts additional skips in the same episode. Terminal messages replace the skip notice. Background playback uses the existing MediaSession and exposes the terminal message through system media controls. Android decides whether to render the text. The latest skip can be shown when returning to Tonsu Drive. Eligible background video audio keeps Tonsu Video presentation. Hidden video without playable audio pauses until it can be viewed. A terminal video error covers the last frame in both player layouts until the renderer produces a frame for the active presentation. Retry and queue controls remain available. Normal pause, seeking and automatic recovery keep the current frame visible.

The launcher reapplies its hidden status bar when the Activity regains window focus. Its dialogs inherit that setting. Android can still reveal the status bar temporarily with an edge swipe, and Video controls still govern the navigation bar in fullscreen.

Codec availability and recovery depend on the Android device. On the emulator, the existing software-first AVC ordering applies. The deadline bounds the playback decision while Android is still waiting on a provider. USB reconnect policy and storage identity changes belong to M7.2.2. [Media3 player errors](https://developer.android.com/media/media3/exoplayer/listening-to-player-events#playback-errors) [Media3 decoder fallback](<https://developer.android.com/reference/androidx/media3/exoplayer/DefaultRenderersFactory#setEnableDecoderFallback(boolean)>)

## TypeScript controller

Import `playback` from `src/features/playback/playback.ts` and `usePlaybackState` from `src/features/playback/usePlaybackState.ts`. Use `playbackRef(entry)` with a Phase 1 catalog entry.

| Action            | Contract                                                                                                                                                                                                                                                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Replace and start | `playEntry(ref)`, `playQueue(refs, startIndex)`, or `playCatalog(query)`. The catalog query accepts a source and folder. A command accepts up to 2,000 entries within the bridge payload limit.                                                                                                                                                  |
| Transport         | `play()`, `pause()`, `toggle()`, `stop()`, `seek(ms)`, `previous()`, and `next()`. Stop resets the current position and retains the queue. Previous restarts the current seekable item after three seconds and otherwise goes to the previous item if available.                                                                                 |
| Queue edits       | `append(refs)`, `insertNext(refs)`, `remove(entryId)`, `select(entryId)`, and `clear()`. Insert Next puts the new entries immediately after the current one in both linear and shuffled playback. Removing the current entry delegates the transition to Media3. If there is an eligible successor it becomes current, otherwise the queue ends. |
| Modes             | `setShuffle(enabled)` and `setRepeat(0 \| 1 \| 2)` for Off, One, and All. Manual Next follows Media3’s navigation order.                                                                                                                                                                                                                         |
| Observation       | `getState()`, `getQueue(offset)`, and `usePlaybackState()`. State contains status, capabilities, audio-track selection, timing, source identity, occurrence ID, queue revision, and structured error. Fetch queue pages again when the revision changes.                                                                                         |

A command returning `true` means the native service accepted it. Playback state reports actual progress, readiness, errors, and source recovery. Two copies of the same catalog item have different queue-entry IDs. Removing by queue-entry ID affects only that occurrence.

## Tonsu Music in split-screen

Tonsu Music adapts its layout to the available window width, from fullscreen to compact and narrow split-screen. Resizing within the same Music activity retains its active screen and UI state while the shared native player continues the current queue and playback. See [App Pairs](app-pairs.md) for native split-screen requests and Android's warm relaunch behavior.

## Emulator validation

Use the existing Android 13 ORCA landscape emulator with `npm run android:orca`. The following commands create silent synthetic fixtures on a host with ffmpeg.

```sh
mkdir -p /tmp/tonsu-playback-fixtures
ffmpeg -f lavfi -i anullsrc=r=48000:cl=mono -t 24 /tmp/tonsu-playback-fixtures/silence.wav
ffmpeg -f lavfi -i color=c=black:s=160x90:r=12 -f lavfi -i anullsrc=r=48000:cl=mono -t 24 -c:v libx264 -c:a aac /tmp/tonsu-playback-fixtures/video-with-audio.mp4
ffmpeg -f lavfi -i color=c=black:s=160x90:r=12 -t 3 -an /tmp/tonsu-playback-fixtures/video-without-audio.mp4
touch /tmp/tonsu-playback-fixtures/corrupt.mp3
adb shell mkdir -p /sdcard/Movies/TonsuPhaseTwo
adb push /tmp/tonsu-playback-fixtures/. /sdcard/Movies/TonsuPhaseTwo/
```

1. Authorize **Movies → TonsuPhaseTwo** in **Media Library Test** and scan it. In **Audio Playback Test**, select that source. Play the WAV and the video with audio. Verify playhead movement, **Audio track selected**, and **Video disabled**.
2. Mark both playable entries and start the marked queue. Try seek, pause, previous, next, insertion, removal, shuffle, and each repeat mode. Play the video without audio and the corrupt file individually, then together with Repeat All. Verify failure feedback and finite advancement.
3. Start the longer fixture and leave the test. Open another app and verify that Android’s media controls still show a progressing session. Pause and resume through Android controls. Reopen the debug screen to confirm it reconnects to the same session.
4. Seek, change shuffle and repeat, wait for a checkpoint, then force-stop and relaunch. Reopen the debug screen and confirm the queue is paused at a checkpoint. Repeat with the authorized folder temporarily renamed. Restore the original name and verify that Play becomes usable again without an audible auto-resume.
5. Compare the dashboard, GPS display, Trip Computer, Settings, and dock with the existing launcher. Install the release build and verify that **Audio Playback Test** is absent from System settings.

### M7.2.1 failure fixtures

```sh
mkdir -p /tmp/tonsu-m721-fixtures
cd /tmp/tonsu-m721-fixtures
ffmpeg -y -f lavfi -i anullsrc=r=48000:cl=mono -t 30 -c:a pcm_s16le m721-01-good.wav
ffmpeg -y -f lavfi -i testsrc2=size=320x180:rate=15 -f lavfi -i anullsrc=r=48000:cl=mono -t 30 -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest m721-01-good.mp4
ffmpeg -y -f lavfi -i testsrc2=size=320x180:rate=15 -t 30 -c:v libx264 -pix_fmt yuv420p -an m721-02-silent.mp4
printf 'synthetic invalid audio\n' > m721-03-bad.mp3
printf 'synthetic invalid video\n' > m721-04-bad.mp4
printf 'another synthetic invalid audio\n' > m721-05-bad.mp3
ffmpeg -y -f lavfi -i testsrc2=size=320x180:rate=15 -t 3 -c:v ffv1 -an m721-06-ffv1.mkv
adb shell mkdir -p /sdcard/Movies/TonsuM721
adb push . /sdcard/Movies/TonsuM721/
for file in m721-*; do
  adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file:///sdcard/Movies/TonsuM721/$file"
done
adb logcat -s TonsuPlayback:D
```

1. Rescan **Internal shared storage** in **Settings → System → Media Library Test**. In Music, search for `m721-` or use **Audio Playback Test** to mark an explicit queue. Start with both invalid MP3s followed by the WAV. Verify the WAV plays and all occurrences remain in the queue.
2. Play the invalid MP3s only with Repeat Off and Repeat All. Verify the playhead stops and exhaustion is visible. Press Play explicitly. Test Repeat One with a valid successor and Shuffle using the effective Up Next order.
3. In Video, use the fixture folder or search. Try an invalid MP4 followed by a playable MP4, including the silent video. FFV1 was rejected on the emulator with the malformed-container code. Kotlin tests exercise the explicit unsupported-codec and recoverable-decoder branches.
4. Enable Background Playback and queue the H.264/AAC MP4, invalid MP4 and another occurrence of the H.264/AAC MP4. Seek near the end of the first video and run `adb shell am start -a android.settings.SETTINGS`. Use `adb shell dumpsys media_session` to check that Tonsu Drive is playing the third occurrence while Settings stays foregrounded. Return to verify its Tonsu Video identity.
5. Check the dashboard card, Music Now Playing, and Video fullscreen and split queue for failure feedback and consistent transport state. In Video, pause a fixture with a recognizable frame, then select an invalid occurrence. Check the dedicated placeholder in both layouts. Retry, then select a valid video and verify the frame returns. With Repeat All enabled in the fixture folder, start one of the invalid videos and verify one notice names the first skipped file and counts subsequent skips. The Kotlin policy tests use simulated transient and decoder failures to check the retry budget and cancellation.

## Physical ORCA G3 checklist

- Test a MediaStore source and a persisted USB folder grant with supported audio, an MP4 with audio, a video without audio, and representative MKV or WEBM files.
- Unplug USB during playback, while paused, and during a queue transition. Reconnect the same disk and verify the same queue and paused recovery. Try the vehicle’s usual boot order with USB connected late.
- Test Google Maps guidance, phone and Bluetooth interruptions, noisy-output behavior, and switching to an external player. Check the media notification, steering wheel controls, and dashboard GPS and trip recording while playing.
- Power-cycle at a known position, then reopen playback. Compare the recovered queue and position to the most recent checkpoint. Check startup, thermal behavior, and seek responsiveness on the head unit.

## Shared Video Playback Foundation (M6.1)

M6.1 extends the same service-owned Media3 engine to render local videos without introducing a second ExoPlayer, a second MediaSession, or a duplicate queue.

### Playback modes and track validation

- `requestedMode` (`"audioOnly"` | `"video"`) records the session presentation intent, while `mode` reports the effective presentation mode for the active queue entry.
- **`audioOnly`**: Disables video and subtitle track selection, keeps the video surface detached, requires a selected audio track at `STATE_READY`, and continues supporting background playback (Tonsu Music behavior unchanged).
- **`video`**: Enables hardware-accelerated video track selection when an active surface is ready, renders through the native `SurfaceView`, supports silent videos without requiring an audio track, and reports a structured error if a video track cannot be selected or rendered. Visible playback uses a ready surface and selected video track. With Background Playback enabled, selected audio can continue in video mode after the surface is detached.

### Native video surface ownership

- `TonsuVideoSurfaceView` (`TonsuVideoSurfaceManager`, exported to React Native as `VideoSurfaceView`) wraps an Android `SurfaceView` inside a black `FrameLayout` and computes Fit dimensions (`computeFitDimensions`) preserving the video's display aspect ratio without stretching.
- `VideoSurfaceRegistry` coordinates surface ownership strictly in-process on the main looper using `SurfaceOwnershipTracker`. External and untrusted MediaSession controllers are never granted `COMMAND_SET_VIDEO_SURFACE`.
- Only the newest mounted active view holds surface ownership; delayed `surfaceDestroyed` or detach callbacks from an older unmounting screen cannot clear or hijack a newer screen's surface.

### Seamless Watch Video / Listen as Audio and mixed queues

- `playback.setMode('video' | 'audioOnly')` switches modes on the live `ExoPlayer` instance while preserving the current item, occurrence `entryId`, playback position, play/pause state, queue contents, shuffle order, and repeat mode.
- When Media3 confirms a video has no playable audio track (`hasAudio === false`), `canListenAsAudio` is `false` and `setMode('audioOnly')` refuses cleanly rather than pretending the transition succeeded.
- Mixed audio/video queues remain valid: when `requestedMode` is `"video"` and playback advances to an audio-only item, `effectivePresentationMode` resolves to `"audioOnly"` so the audio entry plays normally without requiring a video surface. A subsequent video item can play its audio in the background when Background Playback is enabled. Media3 must select a playable audio track for it to continue.

### Activity, background lifecycle, and persistence

- In `video` mode, Activity pause, surface destruction, and view detach release the presentation and disable video and subtitle tracks. The native engine reads Background Playback from the existing launcher settings. With it enabled, an already-playing video with selected audio keeps its play intent and video speed. Turning it off or leaving a silent video pauses playback. Returning attaches a surface and restores video and subtitle selection at the current position. The explicit debug suspend command still pauses video.
- Explicit **Listen as Audio** (`setMode('audioOnly')`) transitions to standard background audio playback.
- `PlaybackStore` retains checkpoint schema `version = 1` and accepts both `"audioOnly"` (default if omitted) and `"video"` modes with full backward compatibility for existing M2–M5 checkpoints. Restored checkpoints always load paused and never decode or auto-start visible video without an active surface.

### Video Playback Test (debug-only)

In `__DEV__` Android builds, open **Settings → System → Video Playback Test** (absent in release builds). Select a storage source and local video on the left to test native Fit rendering, transport controls, seeking, **Watch Video / Listen as Audio** switching, and live track/surface diagnostics on the right.

#### Emulator verification steps

```sh
mkdir -p /tmp/tonsu-m61-fixtures
ffmpeg -y -f lavfi -i smptebars=size=640x360:rate=24 -f lavfi -i sine=frequency=440:sample_rate=48000 -t 30 -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest /tmp/tonsu-m61-fixtures/m61_colorbars_audio.mp4
ffmpeg -y -f lavfi -i testsrc=size=480x360:rate=24 -t 20 -c:v libx264 -pix_fmt yuv420p -an /tmp/tonsu-m61-fixtures/m61_silent_4x3.mp4
printf 'not-a-valid-mp4-container' > /tmp/tonsu-m61-fixtures/m61_corrupt.mp4
adb shell mkdir -p /sdcard/Movies/TonsuVideoM61
adb push /tmp/tonsu-m61-fixtures/. /sdcard/Movies/TonsuVideoM61/
```

1. Rescan **Internal shared storage** in **Settings → System → Media Library Test**, then open **Settings → System → Video Playback Test**.
2. Play `m61_colorbars_audio.mp4`: verify 16:9 Fit color bars, `Mode: video`, `Surface: ready`, `Audio: selected`, `Video: selected · 640×360`, and advancing progress.
3. Tap **Listen as Audio**, verify `Mode: audioOnly`, `Video: off`, preserved position, and identical queue `entryId`. Tap **Watch Video** and verify seamless return to `Mode: video` at the preserved position and `entryId`.
4. While playing in `video` mode, press Android Home and verify playback resumes its background audio when enabled. Repeat with Background Playback off and verify a paused session. Return to Tonsu Drive and confirm the paused frame and preserved position.
5. Switch to **Listen as Audio**, press Play, press Android Home, and verify background audio continues (`state=3 PLAYING`).
6. Play `m61_silent_4x3.mp4`: verify 4:3 pillarboxed Fit rendering, `Audio: off (avail: false)`, `Video: selected · 480×360`, and disabled **Listen as Audio** with unavailable notice.
7. Play `m61_corrupt.mp4` and confirm structured error handling without false playing state.

## Advanced video controls (M6.3)

The service also owns video playback speed and occurrence-scoped audio and subtitle selection. The existing native viewport handles gestures, aspect layout, software dimming, and Media3 captions. The launcher preference snapshot stores the aspect and gesture settings. See [Tonsu Video advanced controls](video-controls.md) for the control map, lifecycle, and emulator verification steps.

## Limits and Phase 3

Codec support depends on the device and Media3’s available extractors and decoders. Provider failures can surface only when Android signals a change, the active source is revalidated, or the next read fails. Abrupt power loss may discard the latest checkpoint. Standard system media controls target the live MediaSession. Playback after service shutdown starts from an explicit app controller connection. Physical ORCA G3 USB, audio routing, ACC, and steering wheel behavior need hardware testing.

Phase 3 can build Tonsu Music on `usePlaybackState`, paged catalog queries, and the existing session commands. Use stable catalog IDs for selections and queue-entry IDs for transport edits. Keep progress renders local to player controls and load artwork lazily. Future video mode can change the same engine’s track policy and surface ownership.
