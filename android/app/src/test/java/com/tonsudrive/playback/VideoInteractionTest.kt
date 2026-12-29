package com.tonsudrive.playback

import androidx.media3.common.C
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class VideoInteractionTest {
  @Test fun directionLocksOnceAndSideComesFromTouchDown() {
    val touch = VideoTouch(x = 495f, y = 200f, width = 1000, slop = 12f)
    assertEquals(VideoSide.LEFT, touch.side)
    assertNull(touch.move(504f, 205f))
    assertTrue(touch.isTap)
    assertNull(touch.move(515f, 220f))
    assertFalse(touch.isTap)
    assertEquals(VideoAxis.VERTICAL, touch.move(520f, 245f))
    assertEquals(VideoAxis.VERTICAL, touch.move(880f, 260f))
    assertEquals(VideoSide.LEFT, touch.side)

    val horizontal = VideoTouch(650f, 200f, 1000, 12f)
    assertEquals(VideoSide.RIGHT, horizontal.side)
    assertEquals(VideoAxis.SEEK, horizontal.move(630f, 198f))
    assertEquals(VideoAxis.SEEK, horizontal.move(630f, 90f))
  }

  @Test fun doubleTapRequiresTheSameRegionNearTheFirstTapWithinTheTimeout() {
    val first = VideoTap(VideoSide.LEFT, 310f, 150f, 1000)
    assertTrue(VideoTap(VideoSide.LEFT, 330f, 152f, 1240).follows(first, 300, 40f))
    assertFalse(VideoTap(VideoSide.LEFT, 310f, 150f, 1301).follows(first, 300, 40f))
    assertFalse(VideoTap(VideoSide.RIGHT, 311f, 150f, 1240).follows(first, 300, 40f))
    assertFalse(VideoTap(VideoSide.LEFT, 385f, 150f, 1240).follows(first, 300, 40f))
  }

  @Test fun cancelledTouchCannotTapOrLockAnAxis() {
    val touch = VideoTouch(10f, 10f, 200, 12f)
    touch.cancel()
    assertFalse(touch.isTap)
    assertNull(touch.move(100f, 10f))
  }

  @Test fun verticalGestureUsesTotalDisplacementAndActualViewportHeight() {
    val full = verticalGestureDelta(450f, 270f, 720)
    val split = verticalGestureDelta(340f, 220f, 480)
    assertEquals(0.1875f, full, 0.0001f)
    assertEquals(full, split, 0.0001f)
    assertEquals(-0.75f, verticalGestureDelta(0f, 720f, 720), 0.0001f)
    assertEquals(0f, verticalGestureDelta(100f, 20f, 0), 0.0001f)
    val brightness = VideoBrightness(0.5f)
    assertEquals(0.6875f, brightness.move(full).windowLevel, 0.0001f)
    assertEquals(1f, brightness.move(0.75f).windowLevel, 0.0001f)
    assertEquals(MIN_VIDEO_BRIGHTNESS, brightness.move(-0.75f).windowLevel, 0.0001f)
    assertTrue(brightness.move(-0.75f).extraDim > 0f)
  }

  @Test fun smallVerticalMovementDoesNotAccumulateVolumeStepsAndCancelEndsTheDrag() {
    val touch = VideoTouch(150f, 120f, 200, 12f)
    val start = MediaVolume(5, 0, 15, false)
    assertNull(touch.move(150f, 109f))
    for (y in 108 downTo 100) {
      assertEquals(VideoAxis.VERTICAL, touch.move(150f, y.toFloat()))
      assertEquals(5, start.target(verticalGestureDelta(touch.y, y.toFloat(), 720)))
    }
    assertEquals(6, start.target(verticalGestureDelta(touch.y, 80f, 720)))
    assertEquals(5, start.target(verticalGestureDelta(touch.y, 120f, 720)))
    touch.cancel()
    assertNull(touch.move(150f, 20f))
    assertFalse(touch.isTap)
  }

  @Test fun seekGesturesUseCatalogDurationWhenMedia3TimelineDurationIsUnset() {
    val anchor = requireNotNull(VideoSeekAnchor.fromPlayback("entry", 1, 120_330, C.TIME_UNSET, 372_365))
    assertEquals(191_603L, anchor.preview(700f / 1280))
    assertEquals(130_330L, anchor.clamp(anchor.position + 10_000))
    assertEquals(110_330L, anchor.clamp(anchor.position - 10_000))
    assertEquals(200_000L, VideoSeekAnchor.fromPlayback("entry", 1, 120_330, 200_000, 372_365)?.duration)
    assertNull(VideoSeekAnchor.fromPlayback("entry", 1, 120_330, C.TIME_UNSET, null))
    assertNull(VideoSeekAnchor.fromPlayback("entry", 1, 120_330, 0, 0))
  }

  @Test fun seekClampsAndRejectsNewOccurrencesOrRepeatTransitions() {
    val short = VideoSeekAnchor("entry", 4, 900, 5000)
    assertEquals(0L, short.preview(-1f))
    assertEquals(5000L, short.preview(1f))
    assertEquals(0L, short.clamp(short.position - 10_000))
    val long = VideoSeekAnchor("entry", 4, 100_000, 7_200_000)
    assertEquals(280_000L, long.preview(1f))
    assertTrue(long.matches(long.copy(position = 120_000)))
    assertFalse(long.matches(long.copy(entryId = "another-entry")))
    assertFalse(long.matches(long.copy(generation = 5)))
    assertFalse(long.matches(null))
  }

  @Test fun extraDimIsBoundedAndReversesBeforeBrightnessRises() {
    val floor = VideoBrightness(0.45f).move(-0.25f)
    assertEquals(0.20f, floor.windowLevel, 0.0001f)
    assertEquals(0f, floor.overlayAlpha, 0.0001f)
    assertTrue(floor.move(-0.02f).overlayAlpha in 0f..0.05f)
    val dim = VideoBrightness(0.35f).move(-10f)
    assertEquals(1f, dim.extraDim, 0f)
    assertEquals(MAX_EXTRA_DIM, dim.overlayAlpha, 0f)
    assertEquals(MIN_VIDEO_BRIGHTNESS, dim.windowLevel, 0f)
    val lessDim = dim.move(0.25f)
    assertTrue(lessDim.extraDim in 0.01f..0.99f)
    assertEquals(MIN_VIDEO_BRIGHTNESS, lessDim.windowLevel, 0f)
    val brighter = lessDim.move(0.5f)
    assertEquals(0f, brighter.overlayAlpha, 0f)
    assertTrue(brighter.windowLevel > MIN_VIDEO_BRIGHTNESS)
    assertEquals(1f, brighter.move(10f).windowLevel, 0f)
  }

  @Test fun brightnessRestoresBothSystemAndExplicitOverridesAndIgnoresStaleOwners() {
    data class TestWindow(var brightness: Float)
    val system = TestWindow(-1f)
    val explicit = TestWindow(0.32f)
    val lease = WindowBrightnessLease<TestWindow>({ it.brightness }, { window, level -> window.brightness = level })

    assertTrue(lease.apply(1, system, 0.7f))
    assertTrue(lease.apply(1, system, 0.5f))
    assertTrue(lease.apply(2, explicit, 0.8f))
    assertEquals(-1f, system.brightness, 0f)
    assertFalse(lease.apply(1, system, 0.9f))
    lease.restore(1)
    assertEquals(0.8f, explicit.brightness, 0f)
    lease.restore(2)
    lease.restore(2)
    assertEquals(0.32f, explicit.brightness, 0f)
  }

  @Test fun volumeReflectsActualStepsAndMuteAndRespectsDeviceLimits() {
    val volume = MediaVolume(4, 0, 15, false)
    assertTrue(volume.adjustable)
    assertFalse(volume.copy(min = 15, step = 15).adjustable)
    assertFalse(volume.copy(step = 16).adjustable)
    assertFalse(volume.copy(min = -1).adjustable)
    assertEquals(27, volume.percent)
    assertEquals(0, volume.target(-3f))
    assertEquals(15, volume.target(3f))
    assertEquals(1, volume.copy(min = 1).target(-3f))
    assertEquals(0, volume.copy(muted = true).percent)
    assertEquals(3, volume.copy(muted = true).target(0.2f))
  }

  @Test fun videoSpeedDoesNotLeakToAudioAndReturnsForVideo() {
    val video = effectivePresentationMode(PlaybackMode.VIDEO, "video", true)
    val mixedAudio = effectivePresentationMode(PlaybackMode.VIDEO, "audio", false)
    assertEquals(1.75f, scopedPlaybackSpeed(video, 1.75f), 0f)
    assertEquals(1f, scopedPlaybackSpeed(mixedAudio, 1.75f), 0f)
    assertEquals(1f, scopedPlaybackSpeed(PlaybackMode.AUDIO_ONLY, 1.75f), 0f)
    assertEquals(1.75f, scopedPlaybackSpeed(video, 1.75f), 0f)
  }

  @Test fun presentationDimensionsPreserveDisplayShapeAndOriginalPixels() {
    assertEquals(405 to 720, computeVideoDimensions(1280, 720, 360, 640, 1f, VideoAspect.FIT))
    assertEquals(1280 to 2276, computeVideoDimensions(1280, 720, 360, 640, 1f, VideoAspect.FILL))
    assertEquals(720 to 480, computeVideoDimensions(760, 560, 640, 480, 1.125f, VideoAspect.ORIGINAL))
    assertEquals(960 to 720, computeVideoDimensions(1280, 720, 960, 720, 1f, VideoAspect.FIT))
    assertEquals(1280 to 960, computeVideoDimensions(1280, 720, 960, 720, 1f, VideoAspect.FILL))
    assertEquals(760 to 560, computeVideoDimensions(760, 560, 0, 0, 1f, VideoAspect.ORIGINAL))
  }

  @Test fun selectionsAcceptOnlyOffOrCurrentSupportedCandidates() {
    val availableAudio = listOf("0:0")
    val availableText = listOf("1:0")
    assertEquals("0:0", resolveVideoTrack(availableAudio, C.TRACK_TYPE_AUDIO, "0:0", 3, 3) { it }?.choice)
    assertNull(resolveVideoTrack(availableAudio, C.TRACK_TYPE_AUDIO, "0:1", 3, 3) { it })
    assertNull(resolveVideoTrack(availableAudio, C.TRACK_TYPE_AUDIO, "0:0", 2, 3) { it })
    assertNull(resolveVideoTrack(availableAudio, C.TRACK_TYPE_AUDIO, null, 3, 3) { it })
    assertEquals("1:0", resolveVideoTrack(availableText, C.TRACK_TYPE_TEXT, "1:0", 3, 3) { it }?.choice)
    assertEquals(VideoTrackSelection<String>(null), resolveVideoTrack(availableText, C.TRACK_TYPE_TEXT, null, 3, 3) { it })
    assertNull(resolveVideoTrack(emptyList<String>(), C.TRACK_TYPE_TEXT, "1:0", 3, 3) { it })
  }
}
