# Tonsu Video advanced controls

Open **All Apps → Tonsu Video** or tap its dock shortcut if pinned, then open a local video. Fullscreen playback keeps the title, source and resolution, Listen as Audio, and transport in their existing positions. Shuffle and Repeat sit on the left below the timeline. Speed, aspect, settings, and Up Next sit on the right. The split queue keeps its existing dock and puts the advanced options in the gear menu. Settings use an in-player popup so the video surface and play intent survive opening, switching pages, and dismissing.

## Gestures and presentation

| Interaction                   | Result                                                                                                                                               |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Single tap on the video       | Show or hide controls. Controls stay visible when paused, scrubbing, using settings, or viewing the queue.                                           |
| Swipe up or down on the left  | Adjust the player window's brightness. Continue downward at the brightness floor to engage Extra Dim. Swiping upward removes software dimming first. |
| Swipe up or down on the right | Change Android media volume in device-supported steps.                                                                                               |
| Horizontal swipe              | Preview a seek relative to the position at touch-down. Release to seek once.                                                                         |
| Double tap on one side        | Seek 10 seconds backward on the left or forward on the right.                                                                                        |

Android recognizes gestures in the native video viewport, including when controls auto-hide after four seconds. It uses a movement threshold, locks the axis once the direction is clear, and fixes the side at touch-down. Buttons, the timeline, modal content, the queue, and the system navigation edges have their own touch handling. A nearby second tap consumes the pending single tap. The service checks queue occurrence and transition generation again when committing a seek. Swipe seeking spans 35% of the duration per viewport width, bounded to 15 seconds through 3 minutes and capped at the clip duration. Targets stay within the available duration. Cancellation and multi-touch discard the preview.

The gesture HUD uses a separate React component and non-interactive overlay. Android stages brightness and volume updates locally and sends changed HUD values at a bounded rate. Vertical displacement is measured from the touch anchor in the current video viewport. A full viewport-height swipe moves the brightness control by 0.75 units or traverses 75% of the media volume range, down from a multiplier of 1.45. The volume target rounds to an Android media stream step using the device minimum, maximum, and mute state. The HUD reads the actual volume after a request and follows external changes while visible. The HUD shows the Android media step and range, plus the requested step when it differs from readback. Fixed streams, invalid ranges, and failed reads or writes show unavailable without a percentage. A separate head-unit hardware mixer may report a different level. Volume persists as a system setting after leaving the player.

Brightness uses the actual player window, including the React Native dialog window. The current window attribute takes precedence. For system-managed brightness, Android's saved brightness provides a starting estimate. Adaptive brightness and an OEM's minimum panel brightness can differ. The window request has a 20% floor as a conservative compatibility default. The physical brightness at that setting depends on the head unit and panel. Extra Dim then blends up to 72% black above the existing Android `SurfaceView` and below captions and controls. The HUD identifies software dimming separately and shows **Max** at the top of the dim range. The lease restores the precise original attribute on window or surface exit, Activity pause or destruction, mode exit, or when gestures are disabled. Older surfaces cannot restore over the current owner.

Fit shows the full frame. Fill proportionally covers the viewport and crops centered overflow. Original centers one display pixel per adjusted video pixel, using Media3's reported display dimensions and pixel ratio. Both crop to the video viewport, including above the split queue dock. Orientation follows the decoder's reported output size. Encoded black bars are part of the frame. Aspect and gesture preferences persist in the existing launcher settings snapshot.

The fullscreen dialog hides the status bar and hides the navigation bar while playback controls and the queue are closed. Hidden bars can be revealed transiently by swiping. The dialog restores both bars on focus loss or player exit and reapplies the player policy when it regains focus. The Video library shows both bars. [Android immersive mode](https://developer.android.com/develop/ui/views/layout/immersive)

## Video playback options

- Speed supports 0.5× through 2× with Media3's default pitch. The active video speed follows the video queue during the lifetime of the playback service. Audio-only playback, including Listen as Audio and audio entries in mixed queues, runs at 1×. Returning via Watch Video restores the video speed from the same service.
- Audio and subtitle options come from supported tracks on the current item. Selections use Media3 track overrides scoped to the queue occurrence. Listen as Audio preserves the chosen audio track on the same item. A different item gets its own default audio selection and starts with subtitles Off.
- Media3's native subtitle view displays embedded cues above the video. Fullscreen reserves space above the timeline so captions keep their position when controls appear or fade away. Caption styles follow Android where Media3 supports them. Decoder and embedded subtitle support vary by device and container.
- Video information combines cached catalog fields and active Media3 format metadata. Known codec identifiers get readable names alongside the original identifier. Fields without known values are omitted and storage is shown by its display name. Track language comes from file metadata. For example, the reported Indonesian music video declared its AAC-LC track as `eng`, which appears as English. An undefined language falls back to a numbered track label when the file supplies no title.

## Manual verification on Android 13

Run tests on the emulator or while parked. The primary target is 1280 × 720 at 160 dpi. Prepare a 90-second or longer landscape MP4 with two audio tracks and two embedded subtitle tracks, plus portrait, ultrawide, 4:3, and silent samples. Use locally authorized files or the synthetic fixtures below. Copy them into an accessible source. In a debug build, go to **Settings → System → Media Library Test**, choose the source, and rescan it. Open Tonsu Video and filter the library to the fixtures.

1. Start the landscape video. Wait four seconds and check that the controls fade. Tap the video to show them again. Pause, wait four seconds, and confirm that the controls stay visible.
2. With controls both visible and hidden, swipe down and up on the left. Expect the brightness HUD and no seek. Continue down until **Extra Dim** appears. Compare a bright portion of the video and the legibility of white controls and captions. Swipe up until Extra Dim clears, then continue to increase brightness.
3. Repeat a left swipe, then press Android Home. Expect paused video and the previous window brightness. On the emulator, `adb shell dumpsys power | grep mScreenBrightnessOverrideFromWindowManager` can confirm the window override clears or returns to its previous value. Reopen Tonsu Drive, verify the paused frame and position, and repeat the brightness restoration check with in-player Back and Listen as Audio.
4. Swipe the right side down to minimum and back up. Check the displayed percentage and mute state against Android media volume. Use the hardware volume buttons while the HUD is visible and start another gesture from the changed value. Verify volume persists after exit.
5. With the video paused, swipe right and left. Verify the target, signed difference, clamping at both ends, and one seek on release. Repeat while playing. Cancel an in-progress swipe or add a second finger and confirm the preview clears without a seek. Try an initially diagonal movement and ensure a locked horizontal or vertical gesture never switches actions.
6. Double tap on the right, then the left. Check for ±10 seconds while preserving play/pause and overlay visibility. Repeat several times and near the start and end of the clip. A normal tap should still toggle the overlay. Drag the regular timeline and use the transport buttons to check that gestures stay out of their way.
7. Set 0.5×, 1.5×, and 2×. Check the highlighted option and that the timeline and captions follow playback. Advance to another video and confirm the speed follows the queue. Open **Listen as Audio**, verify 1×, then choose **Watch Video** and verify the video speed returns. Play an ordinary music item and verify 1×.
8. For landscape, portrait, ultrawide, and 4:3 clips, compare Fit, Fill, and Original. Expect full-frame bars as needed in Fit, centered cropping in Fill, and centered source-size pixels in Original. Repeat in split queue mode and look for any image outside the video viewport.
9. Choose each embedded subtitle track. Verify the selected cue while paused, playing, after seeking, at different speeds, and with controls hidden. Select Off. Advance to a video with no embedded subtitles and check the empty state.
10. Select a different audio language, check the active selection, then switch to Listen as Audio and back to Watch Video on the same item. Advance to a silent clip and check that it plays, the selector reports no supported audio tracks, and Listen as Audio is unavailable.
11. Open **Video information** and verify filename, storage label, resolution, and available format and track metadata against the active fixture. Verify no raw content URI appears.
12. Open Up Next while playing. Scroll and select entries, swipe within the video side, and open the settings gear from the dock. Verify the queue receives its own touches and the layout changes preserve uninterrupted playback and the current position.
13. Open and dismiss settings using the close button, a tap outside, and Android Back. Back from a selector opened through settings should return to the settings list. Keep the popup open for five seconds while playing and verify playback continues and controls stay visible.
14. Disable gestures and repeat a swipe and double tap. Verify no advanced gesture actions, then tap once and operate the play button and timeline. Reopen the player and verify the gesture preference and aspect choice persisted. Re-enable gestures. Use the dashboard transport on audio playback and confirm it still controls the same session.

### Reproducing the M6.3.1 seek regression

The reported local MP4 delivered `MotionEvent`s to the video surface and was seekable, but Media3 returned `C.TIME_UNSET` for its runtime duration. The catalog contained 372,365 ms. The timeline used that duration and successfully sought, while both gesture paths required a runtime duration and received a null anchor. Both paths now prefer a positive Media3 duration and fall back to the current catalog entry's positive duration. The gesture begins with the current player position and retains the queue occurrence and presentation generation. Android uses the same anchor policy again at commit, and Media3 receives the clamped target once on release.

On the 1280 × 720 emulator, the reported clip stayed at 8.478 s during the rightward preview and moved to 79.755 s on release. A leftward swipe returned to 8.482 s. The injected double taps then moved it to 18.482 s and back to 8.482 s. The MediaSession stayed paused throughout.

To reproduce with a real touch stream on the Android 13 emulator, compile the [emulator input helper](verification/VideoTouchInput.java) with the installed Android SDK. It injects two taps through one shell process so startup latency does not affect Android's double-tap timeout.

```sh
sdk="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
mkdir -p /tmp/tonsu-input
javac --release 8 -cp "$sdk/platforms/android-33/android.jar" \
  -d /tmp/tonsu-input docs/verification/VideoTouchInput.java
"$sdk/build-tools/37.0.0/d8" --lib "$sdk/platforms/android-33/android.jar" \
  --output /tmp/tonsu-input/input.jar /tmp/tonsu-input/VideoTouchInput.class
adb push /tmp/tonsu-input/input.jar /data/local/tmp/tonsu-input.jar
touch_video() {
  adb shell CLASSPATH=/data/local/tmp/tonsu-input.jar app_process /system/bin VideoTouchInput "$@"
}
position() {
  adb shell dumpsys media_session | awk '/package=com.tonsudrive/{app=1} app && /state=PlaybackState/{print;exit}'
}
```

1. Open the seekable video in fullscreen, pause it, and move the seek bar to about 2:00 on the reported clip. Run `position` before each gesture.
2. Run `touch_video swipe 300 360 1000 360 1500 &`, wait about one second, and run `position`. Look for a preview while the reported position stays fixed. After the process finishes, expect a forward seek of about 71 seconds on the reported clip. Run `touch_video swipe 1000 360 300 360` and expect the opposite movement.
3. Run `touch_video double 1050 360` and `touch_video double 230 360` separately. Expect +10 seconds and −10 seconds on the same queue occurrence, with the paused state preserved. Repeat near both bounds. Run `touch_video cancel 300 360 1000 360` and expect the position to remain fixed.
4. In split queue mode use `touch_video double 585 240` or `touch_video swipe 190 230 580 230` within the left stage. Scroll the queue separately to verify it leaves the video position alone. While an injected swipe is holding before release, advance the queue through media transport and check that the new item never jumps to the previous item's preview.
5. Play fullscreen and wait for the controls and navigation bar to hide. A single stage tap restores the controls. In split view and after leaving playback, the navigation bar should be present when it was present before playback. Use system Back and Home to check both exit paths.

### Synthetic emulator fixtures

These commands generate color bars and silent audio channels. Run them on a host with ffmpeg and adb.

```sh
mkdir -p /tmp/tonsu-m63
cat > /tmp/tonsu-m63/english.srt <<'SRT'
1
00:00:00,000 --> 00:02:00,000
Tonsu Video English captions
SRT
cat > /tmp/tonsu-m63/indonesian.srt <<'SRT'
1
00:00:00,000 --> 00:02:00,000
Takarir Tonsu Video Indonesia
SRT
ffmpeg -y -f lavfi -i smptebars=size=640x360:rate=24 \
  -f lavfi -i anullsrc=r=48000:cl=mono -f lavfi -i anullsrc=r=44100:cl=stereo \
  -i /tmp/tonsu-m63/english.srt -i /tmp/tonsu-m63/indonesian.srt \
  -map 0:v -map 1:a -map 2:a -map 3:s -map 4:s -t 120 \
  -c:v libx264 -pix_fmt yuv420p -preset ultrafast -c:a aac -c:s mov_text \
  -metadata:s:a:0 language=eng -metadata:s:a:1 language=ind \
  -metadata:s:s:0 language=eng -metadata:s:s:1 language=ind /tmp/tonsu-m63/M63-Landscape.mp4
for size in 360x640 640x320 960x720; do
  ffmpeg -y -f lavfi -i "smptebars=size=${size}:rate=24" -t 45 -an \
    -c:v libx264 -pix_fmt yuv420p -preset ultrafast "/tmp/tonsu-m63/M63-${size}.mp4"
done
adb shell mkdir -p /sdcard/Movies/TonsuM63
adb push /tmp/tonsu-m63/*.mp4 /sdcard/Movies/TonsuM63/
for fixture in /tmp/tonsu-m63/*.mp4; do
  adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE \
    -d "file:///sdcard/Movies/TonsuM63/${fixture##*/}"
done
```

Physical ORCA G3 verification should cover panel response, decoder and caption support, and volume routing with the installed firmware and vehicle audio system.

[Android window brightness](https://developer.android.com/reference/android/view/WindowManager.LayoutParams#screenBrightness) · [Android media volume](https://developer.android.com/reference/android/media/AudioManager) · [Media3 track selection](https://developer.android.com/media/media3/exoplayer/track-selection)

## M6.4 launcher and dashboard verification

Tonsu Video is registered as `builtin:tonsu-video`. Its original 256 × 256 icon uses a purple-to-indigo tile and a white screen and play glyph. The existing Tonsu Music icon and the in-player accent color are retained. See [dock setup](customizable-dock.md) and [dashboard media routing](android-media-session.md#tonsu-video-dashboard-integration-m64).

On the API 33 emulator at 1280 × 720 and 160 dpi, mixed-case All Apps search found Tonsu Video and opened its library. The full dock prompted for an explicit replacement. Reordering the pin persisted across a restart. Unpinning and Restore Defaults returned the dock to the established default app set. The dashboard video card and queue were checked in Light and Dark Mode, and the pinned icon and paused video card were visible in the driving preview.

With the synthetic M6.3 video fixtures, leaving playback paused the shared session. Tapping the dashboard header reopened it paused at the saved position. The dashboard Play button resumed it in the visible player. Listen as Audio and Watch Video kept the same item and position and changed dashboard identity. Switching back to video restored the selected 1.5× speed. Extra Dim engaged in the player and Android's brightness override returned to its prior value on exit. The dashboard queue showed the current item, thumbnails, durations, upcoming counts and shuffled order. Selecting an upcoming video played it in the visible player. The final entry showed the empty-queue state. A synthetic MP3 played under the Tonsu Music identity and retained the original audio queue presentation.

YouTube Music played a synthetic local file through its Device Files Only mode. The dashboard showed the external app and issued Pause to its Android session. The session reported Paused, and the card showed its reported position and supported transport controls. Starting a track in Tonsu Music returned dashboard ownership to the internal session. Opening YouTube without playback left Tonsu Music selected. Live YouTube playback and Spotify interoperability remain unverified. Spotify was absent from the emulator. Jest exercises paused and stopped external session selection and transport routing.

TypeScript, formatting, 183 Jest tests across 30 suites, 58 Kotlin tests, and the Android debug build passed. ESLint reported two existing inline-style warnings in the Music UI and zero errors.

When Tonsu Drive is the Android Home launcher, pressing system Home from the video player closes it, pauses playback and returns to the dashboard. The paused item and queue are available to resume. The player disables video tracks before releasing its surface so a late decoder error during teardown does not replace the paused state. Prior emulator testing reported an intermittent video decoder error. Repeat decoding, surface transitions, Android system bars, parked-use policies, and dashboard and queue interactions on physical ORCA G3 hardware with the installed OEM firmware. Physical head-unit compatibility remains unverified.

Reopening a paused video from the dashboard prepares its new surface at the saved position. A decoder error from the previous surface is cleared before the player reports the new surface as ready. Dashboard Play waits until the player can accept the explicit play request. If the decoder fails on the reopened surface, the player retries once at the same position. A repeated failure appears on the current item and keeps the queue in place.

Double-tap, horizontal swipe, and progress-bar seeks share the native seek path. If the video decoder fails while preparing a seek, the engine retries once at that target in the same queue entry. If playback still fails, the error appears on that entry. Normal queue advancement still occurs when a video reaches its end or the user selects Next. On the Android emulator, ordinary H.264 playback prefers Android's software decoder to avoid the Goldfish decoder's seek-related flush failures. Physical head units keep the default Media3 decoder selection.

## M6.4.1 Background Playback

**Video settings → Background Playback** is on by default and saved with existing launcher preferences. It keeps playing audio when a visible video with a selected audio track is left. Silent videos and videos paused by the user stay paused. Returning to the player restores video and subtitle selection at the current position. The split queue keeps the same surface.

This uses the existing player, MediaSession, queue and audio focus. Background video keeps the Tonsu Video identity and selected video speed. **Listen as Audio** explicitly opens Tonsu Music at 1×, with **Watch Video** available to return.

### Emulator verification

On Android 13 at 1280 × 720, the original MediaSession continued playing after Home and while Chrome was foregrounded. It retained Tonsu Video identity and 1.5× speed. Dashboard Pause and Play targeted the same session. The dashboard resumed visible playback from the advanced position, and a paused session stayed paused on reopening. The queue advanced at the end of a clip, dashboard Next retained playback for the next audible clip, and selecting a silent video stopped background playback on that entry. Selecting an upcoming video from the dashboard queue opened the player.

The split queue left playback active. Listen as Audio and Watch Video preserved the same item and position and restored the 1.5× video speed. Three quick Home and player reopen cycles preserved the paused state, shuffle and repeat selections. Turning Background Playback off restored pause on Home, and the choice survived a process restart. A synthetic local tone played by Chrome took audio focus, paused Tonsu Drive, and became the selected dashboard session. Android diagnostics showed the video surface disconnecting on exit and the brightness override returning to its default value.

Passed TypeScript, formatting, 184 Jest tests, 59 Kotlin tests and Android debug assembly. ESLint reported two existing Music UI warnings. Timing continuity was checked through position snapshots. Physical ORCA G3 performance and detailed audio/video sync remain unverified.
