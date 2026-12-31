package com.tonsudrive

import androidx.annotation.RawRes

data class ShowroomLoopKey(
  val artwork: String,
  val daylight: Boolean,
)

object ShowroomLoopRegistry {
  const val BMW_M4_F82 = "bmw-m4-f82"

  @RawRes
  fun resourceFor(artwork: String?, daylight: Boolean): Int? = when (artwork) {
    BMW_M4_F82 -> if (daylight) R.raw.bmw_showroom_day_loop else R.raw.bmw_showroom_night_loop
    else -> null
  }
}

/**
 * Pure lifecycle & fallback state machine for native Showroom ambient lighting playback.
 * Decoupled from Android View/ExoPlayer APIs so transitions can be unit-tested on the JVM.
 */
class ShowroomPlaybackState(
  private val loopDurationMs: Long = 24_000L,
  private val hasAsset: (artwork: String?, daylight: Boolean) -> Boolean = { artwork, daylight ->
    ShowroomLoopRegistry.resourceFor(artwork, daylight) != null
  },
) {
  var artwork: String? = null
    private set
  var daylight: Boolean = false
    private set
  var active: Boolean = false
    private set
  var visible: Boolean = false
    private set
  var hasSurface: Boolean = false
    private set
  var failedKey: ShowroomLoopKey? = null
    private set
  var handoffRunId: Int = 0
    private set

  private val savedPositionsMs = mutableMapOf<ShowroomLoopKey, Long>()

  fun currentKey(): ShowroomLoopKey? {
    val art = artwork ?: return null
    return if (hasAsset(art, daylight)) ShowroomLoopKey(art, daylight) else null
  }

  fun setArtwork(next: String?): Boolean {
    if (artwork == next) return false
    val previousKey = currentKey()
    artwork = next
    if (currentKey() != previousKey) {
      failedKey = null
    }
    return true
  }

  fun setDaylight(day: Boolean): Boolean {
    if (daylight == day) return false
    val previousKey = currentKey()
    daylight = day
    if (currentKey() != previousKey) {
      failedKey = null
    }
    return true
  }

  fun setActive(next: Boolean): Boolean {
    if (active == next) return false
    active = next
    return true
  }

  fun setVisible(next: Boolean): Boolean {
    if (visible == next) return false
    visible = next
    return true
  }

  fun setHasSurface(next: Boolean): Boolean {
    if (hasSurface == next) return false
    hasSurface = next
    return true
  }

  fun setHandoffRun(next: Int) {
    handoffRunId = next
  }

  fun shouldPrepare(): Boolean {
    val key = currentKey() ?: return false
    return active && visible && hasSurface && key != failedKey
  }

  fun shouldAdvance(): Boolean = handoffRunId == 0

  fun markFailed(key: ShowroomLoopKey) {
    failedKey = key
    savedPositionsMs.remove(key)
  }

  fun recordPosition(key: ShowroomLoopKey, positionMs: Long) {
    if (positionMs <= 0L) {
      savedPositionsMs[key] = 0L
      return
    }
    savedPositionsMs[key] = if (loopDurationMs > 0L) positionMs % loopDurationMs else positionMs
  }

  fun savedPositionFor(key: ShowroomLoopKey): Long =
    if (handoffRunId != 0) 0L else savedPositionsMs[key] ?: 0L
}
