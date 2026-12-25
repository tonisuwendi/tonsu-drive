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

## Audio-only mode and errors

The player disables video and subtitle track selection across all entries and uses the original content URI. There is no surface in the service or UI. The player checks actual tracks at readiness and considers playback active only with selected audio. A video without audio produces a structured error. An unsupported decoder or malformed container gets its own failure category.

For a failed item, the engine can advance to another queued occurrence in the current order. It keeps failed occurrence IDs until playback succeeds or the user explicitly changes transport. Repeat One does not trap failure recovery on the same item. If eligible occurrences are exhausted, the final failure is visible. Offline storage and denied access pause the session without advancing to another source. Reconnecting revalidates the expected source and keeps playback paused. An explicit Play retries the original occurrence and its retained position.

The file is opened on demand for playback and metadata comes from the catalog. The queue and session carry title, artist, and album where available. Metadata includes a slot for a future bounded artwork reference. No artwork blobs cross the bridge.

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

## Physical ORCA G3 checklist

- Test a MediaStore source and a persisted USB folder grant with supported audio, an MP4 with audio, a video without audio, and representative MKV or WEBM files.
- Unplug USB during playback, while paused, and during a queue transition. Reconnect the same disk and verify the same queue and paused recovery. Try the vehicle’s usual boot order with USB connected late.
- Test Google Maps guidance, phone and Bluetooth interruptions, noisy-output behavior, and switching to an external player. Check the media notification, steering wheel controls, and dashboard GPS and trip recording while playing.
- Power-cycle at a known position, then reopen playback. Compare the recovered queue and position to the most recent checkpoint. Check startup, thermal behavior, and seek responsiveness on the head unit.

## Limits and Phase 3

Codec support depends on the device and Media3’s available extractors and decoders. Provider failures can surface only when Android signals a change, the active source is revalidated, or the next read fails. Abrupt power loss may discard the latest checkpoint. Standard system media controls target the live MediaSession. Playback after service shutdown starts from an explicit app controller connection. Physical ORCA G3 USB, audio routing, ACC, and steering wheel behavior need hardware testing.

Phase 3 can build Tonsu Music on `usePlaybackState`, paged catalog queries, and the existing session commands. Use stable catalog IDs for selections and queue-entry IDs for transport edits. Keep progress renders local to player controls and load artwork lazily. Future video mode can change the same engine’s track policy and surface ownership.
