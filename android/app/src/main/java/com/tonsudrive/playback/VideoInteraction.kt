package com.tonsudrive.playback

import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.math.roundToLong

internal enum class VideoSide { LEFT, RIGHT }
internal enum class VideoAxis { SEEK, VERTICAL }

internal class VideoTouch(val x: Float, val y: Float, width: Int, private val slop: Float) {
  val side = if (x < width / 2f) VideoSide.LEFT else VideoSide.RIGHT
  var axis: VideoAxis? = null
    private set
  private var moved = false
  private var cancelled = false
  val isTap get() = !moved && !cancelled

  fun move(x: Float, y: Float): VideoAxis? {
    if (cancelled) return null
    val dx = abs(x - this.x)
    val dy = abs(y - this.y)
    if (maxOf(dx, dy) >= slop) moved = true
    if (moved && axis == null) {
      axis = when {
        dx >= dy * 1.2f -> VideoAxis.SEEK
        dy >= dx * 1.2f -> VideoAxis.VERTICAL
        else -> null
      }
    }
    return axis
  }

  fun cancel() {
    cancelled = true
  }
}

// A full viewport-height swipe covers 75% of the control range.
internal fun verticalGestureDelta(startY: Float, y: Float, viewportHeight: Int): Float =
  if (viewportHeight > 0) (startY - y) / viewportHeight * 0.75f else 0f

internal data class VideoTap(val side: VideoSide, val x: Float, val y: Float, val time: Long) {
  fun follows(previous: VideoTap, timeout: Long, distance: Float): Boolean {
    val dx = x - previous.x
    val dy = y - previous.y
    return side == previous.side && time - previous.time in 0..timeout &&
      dx * dx + dy * dy <= distance * distance
  }
}

internal data class VideoSeekAnchor(
  val entryId: String,
  val generation: Long,
  val position: Long,
  val duration: Long,
) {
  fun matches(other: VideoSeekAnchor?) =
    other?.entryId == entryId && other.generation == generation

  fun preview(horizontalFraction: Float): Long {
    val span = minOf(duration.toDouble(), (duration * 0.35).coerceIn(15_000.0, 180_000.0))
    return clamp(position + (horizontalFraction.coerceIn(-1f, 1f) * span).roundToLong())
  }

  fun clamp(target: Long) = target.coerceIn(0, duration)

  companion object {
    fun fromPlayback(
      entryId: String,
      generation: Long,
      position: Long,
      timelineDuration: Long,
      catalogDuration: Long?,
    ): VideoSeekAnchor? {
      val duration = knownPlaybackDuration(timelineDuration, catalogDuration) ?: return null
      return VideoSeekAnchor(entryId, generation, position.coerceIn(0, duration), duration)
    }
  }
}

// Keep the window away from near-black levels before software dimming begins.
internal const val MIN_VIDEO_BRIGHTNESS = 0.20f
internal const val MAX_EXTRA_DIM = 0.72f
internal data class VideoBrightness(val control: Float) {
  val windowLevel get() = control.coerceIn(MIN_VIDEO_BRIGHTNESS, 1f)
  val extraDim get() = (-control / DIM_RANGE).coerceIn(0f, 1f)
  val overlayAlpha get() = extraDim * MAX_EXTRA_DIM

  fun move(delta: Float): VideoBrightness {
    val start = if (control < 0f) control else control - MIN_VIDEO_BRIGHTNESS
    val next = (start + delta).coerceIn(-DIM_RANGE, 1f - MIN_VIDEO_BRIGHTNESS)
    return VideoBrightness(if (next < 0f) next else next + MIN_VIDEO_BRIGHTNESS)
  }

  private companion object { const val DIM_RANGE = 0.45f }
}

internal data class MediaVolume(val step: Int, val min: Int, val max: Int, val muted: Boolean) {
  val adjustable get() = min >= 0 && max > min && step in min..max
  val percent get() = if (muted) 0 else (100f * step / max).roundToInt()
  fun target(delta: Float): Int =
    ((if (muted) min else step) + delta * (max - min)).roundToInt().coerceIn(min, max)
}

/** A lease holds the precise window attribute, including Android's negative system sentinel. */
internal class WindowBrightnessLease<T>(
  private val read: (T) -> Float,
  private val write: (T, Float) -> Unit,
) {
  private data class Override<T>(val owner: Long, val window: T, val previous: Float, var level: Float)
  private var override: Override<T>? = null

  fun apply(owner: Long, window: T, level: Float): Boolean {
    val existing = override
    if (existing != null && owner < existing.owner) return false
    return runCatching {
      if (existing != null && (existing.owner != owner || existing.window !== window)) restore(existing.owner)
      val active = override ?: Override(owner, window, read(window), Float.NaN).also { override = it }
      if (active.level != level) {
        write(window, level)
        active.level = level
      }
      true
    }.getOrDefault(false)
  }

  fun restore(owner: Long) {
    val active = override?.takeIf { it.owner == owner } ?: return
    override = null
    runCatching { write(active.window, active.previous) }
  }
}

internal val videoSpeeds = setOf(0.5f, 0.75f, 1f, 1.25f, 1.5f, 1.75f, 2f)
internal fun scopedPlaybackSpeed(mode: PlaybackMode, videoSpeed: Float) =
  if (mode == PlaybackMode.VIDEO) videoSpeed else 1f
