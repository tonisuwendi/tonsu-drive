package com.tonsudrive.playback

import android.media.AudioManager
import android.os.Build
import android.os.SystemClock
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.Window
import kotlin.math.roundToInt

internal data class VideoGestureFeedback(
  val kind: String,
  val percent: Int? = null,
  val volumeDetail: String? = null,
  val targetMs: Long? = null,
  val deltaMs: Long? = null,
  val durationMs: Long? = null,
)

/** Processes MotionEvents and drives the existing player and device APIs on the main looper. */
internal class VideoGestureController(
  private val view: View,
  private val seekAnchor: () -> VideoSeekAnchor?,
  private val seek: (VideoSeekAnchor, Long) -> Boolean,
  private val readBrightness: () -> VideoBrightness?,
  private val writeBrightness: (VideoBrightness) -> Boolean,
  private val feedback: (VideoGestureFeedback) -> Unit,
) {
  private val audio = view.context.getSystemService(AudioManager::class.java)
  private val config = ViewConfiguration.get(view.context)
  private val slop = maxOf(config.scaledTouchSlop.toFloat(), 12f * view.resources.displayMetrics.density)
  private val edge = 20f * view.resources.displayMetrics.density
  private val doubleTapTimeout = ViewConfiguration.getDoubleTapTimeout().toLong()
  private var touch: VideoTouch? = null
  private var doubleTap = false
  private var pendingTap: VideoTap? = null
  private var anchor: VideoSeekAnchor? = null
  private var seekTarget: Long? = null
  private var brightness: VideoBrightness? = null
  private var volume: MediaVolume? = null
  private var volumeReadback: MediaVolume? = null
  private var lastVolumeRequest: Int? = null
  private var volumeWriteFailed = false
  private var volumeStartY = 0f
  private var trackAdvanced = false
  private var hud: VideoGestureFeedback? = null
  private var lastEmission = 0L
  private var lastVerticalUpdate = 0L

  private val single = Runnable {
    pendingTap = null
    view.performClick()
  }
  private val hide = Runnable { dismissHud() }
  private val observeVolume = object : Runnable {
    override fun run() {
      if (hud?.kind != "volume") return
      val actual = mediaVolume()
      showVolume(actual, keepDeadline = true)
      if (hud?.kind == "volume") view.postDelayed(this, 125)
    }
  }

  fun onTouch(event: MotionEvent, advanced: Boolean): Boolean {
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        if (event.x < edge || event.x > view.width - edge || view.height <= 0) return false
        val next = VideoTouch(event.x, event.y, view.width, slop)
        val start = VideoTap(next.side, event.x, event.y, event.eventTime)
        anchor = if (advanced) seekAnchor() else null
        val previous = pendingTap
        doubleTap = previous != null && anchor != null &&
          start.follows(previous, doubleTapTimeout, config.scaledDoubleTapSlop.toFloat())
        view.removeCallbacks(single)
        pendingTap = null
        if (previous != null && !doubleTap) view.performClick()
        touch = next
        trackAdvanced = advanced
        seekTarget = null
        brightness = if (advanced && next.side == VideoSide.LEFT) readBrightness() else null
        volume = if (advanced && next.side == VideoSide.RIGHT) mediaVolume() else null
        volumeReadback = volume
        volumeStartY = event.y
        lastVolumeRequest = null
        volumeWriteFailed = false
        lastVerticalUpdate = 0L
      }
      MotionEvent.ACTION_MOVE -> move(event.x, event.y, force = false)
      MotionEvent.ACTION_POINTER_DOWN, MotionEvent.ACTION_CANCEL -> cancel()
      MotionEvent.ACTION_UP -> {
        val active = touch ?: return true
        move(event.x, event.y, force = true)
        touch = null
        if (active.isTap) {
          when {
            doubleTap -> {
              val live = seekAnchor()
              if (live != null && anchor?.matches(live) == true) {
                val step = if (active.side == VideoSide.LEFT) -10_000L else 10_000L
                if (seek(live, live.clamp(live.position + step))) {
                  show(VideoGestureFeedback(if (step < 0) "backward" else "forward"), force = true)
                  holdHud()
                }
              }
            }
            anchor != null -> {
              pendingTap = VideoTap(active.side, event.x, event.y, event.eventTime)
              view.postDelayed(single, doubleTapTimeout)
            }
            else -> view.performClick()
          }
        } else {
          val target = seekTarget
          val initial = anchor
          if (target != null && initial != null && target != initial.position) seek(initial, target)
          holdHud()
        }
        anchor = null
        seekTarget = null
      }
    }
    return true
  }

  private fun move(x: Float, y: Float, force: Boolean) {
    val active = touch ?: return
    val axis = active.move(x, y) ?: return
    if (!trackAdvanced) return
    when (axis) {
      VideoAxis.SEEK -> {
        val start = anchor ?: return
        if (!start.matches(seekAnchor())) {
          cancel()
          return
        }
        val target = start.preview((x - active.x) / view.width)
        seekTarget = target
        show(VideoGestureFeedback("seek", targetMs = target, deltaMs = target - start.position, durationMs = start.duration), force)
      }
      VideoAxis.VERTICAL -> {
        val now = SystemClock.uptimeMillis()
        if (!force && now - lastVerticalUpdate < 32) return
        lastVerticalUpdate = now
        when (active.side) {
          VideoSide.LEFT -> {
            val next = brightness?.move(verticalGestureDelta(active.y, y, view.height))
            if (next == null || !writeBrightness(next)) {
              show(VideoGestureFeedback("brightnessUnavailable"), force)
            } else {
              val dim = next.extraDim > 0f
              val percent = ((if (dim) next.extraDim else next.windowLevel) * 100).roundToInt()
              show(VideoGestureFeedback(if (dim) "dim" else "brightness", percent), force)
            }
          }
          VideoSide.RIGHT -> moveVolume(y)
        }
      }
    }
  }

  private fun mediaVolume(): MediaVolume? = runCatching {
    val stream = AudioManager.STREAM_MUSIC
    val min = if (Build.VERSION.SDK_INT >= 28) audio.getStreamMinVolume(stream) else 0
    if (audio.isVolumeFixed) return null
    MediaVolume(audio.getStreamVolume(stream), min, audio.getStreamMaxVolume(stream), audio.isStreamMute(stream))
      .takeIf { it.adjustable }
  }.getOrNull()

  private fun moveVolume(y: Float) {
    val current = mediaVolume()
    if (current == null || volumeWriteFailed) {
      showVolume(null)
      return
    }
    // Re-anchor only for an external volume change. Our own quantized readbacks
    // must not accumulate as new starting steps.
    if (volume == null || (current != volumeReadback && current.step != lastVolumeRequest)) {
      volume = current
      volumeStartY = y
      lastVolumeRequest = null
    }
    val target = volume?.target(verticalGestureDelta(volumeStartY, y, view.height)) ?: return
    val shouldWrite = if (current.muted) target > current.min else target != current.step
    if (target != lastVolumeRequest && shouldWrite) {
      lastVolumeRequest = target
      if (runCatching { audio.setStreamVolume(AudioManager.STREAM_MUSIC, target, 0) }.isFailure) {
        volumeWriteFailed = true
        showVolume(null)
        return
      }
    }
    val readback = mediaVolume()
    volumeReadback = readback
    showVolume(readback)
  }

  private fun showVolume(actual: MediaVolume?, keepDeadline: Boolean = false) {
    if (actual == null) {
      val detail = when {
        volumeWriteFailed -> "Android rejected the volume change"
        runCatching { audio.isVolumeFixed }.getOrDefault(false) -> "Fixed Android media stream"
        else -> null
      }
      show(VideoGestureFeedback("volumeUnavailable", volumeDetail = detail), force = true, keepDeadline)
      return
    }
    val observing = hud?.kind == "volume"
    val detail = "Android step ${actual.step} (${actual.min}–${actual.max})"
    val request = lastVolumeRequest?.takeIf { it != actual.step }
    val next = VideoGestureFeedback("volume", actual.percent,
      volumeDetail = if (request == null) detail else "$detail · requested $request")
    show(next, force = !observing, keepDeadline)
    if (!observing) view.postDelayed(observeVolume, 125)
  }

  private fun show(next: VideoGestureFeedback, force: Boolean, keepDeadline: Boolean = false) {
    if (!keepDeadline) view.removeCallbacks(hide)
    if (next == hud && next.kind != "forward" && next.kind != "backward") return
    val now = SystemClock.uptimeMillis()
    if (!force && next.kind == hud?.kind && now - lastEmission < 40) return
    if (next.kind != "volume") view.removeCallbacks(observeVolume)
    hud = next
    lastEmission = now
    feedback(next)
  }

  private fun holdHud() {
    view.removeCallbacks(hide)
    if (hud != null) view.postDelayed(hide, 900)
  }

  private fun dismissHud() {
    view.removeCallbacks(hide)
    view.removeCallbacks(observeVolume)
    if (hud != null) feedback(VideoGestureFeedback("hide"))
    hud = null
  }

  fun cancel() {
    touch?.cancel()
    touch = null
    anchor = null
    seekTarget = null
    pendingTap = null
    view.removeCallbacks(single)
    dismissHud()
  }
}

internal object VideoWindowBrightness {
  private val lease = WindowBrightnessLease<Window>(
    read = { it.attributes.screenBrightness },
    write = { window, level ->
      window.attributes = window.attributes.apply { screenBrightness = level }
    },
  )

  fun apply(owner: Long, window: Window, level: Float) = lease.apply(owner, window, level)
  fun restore(owner: Long) = lease.restore(owner)
}
