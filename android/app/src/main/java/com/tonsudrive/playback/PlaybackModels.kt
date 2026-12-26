package com.tonsudrive.playback

import kotlin.math.roundToInt

internal const val MAX_QUEUE = 2000
internal const val PREVIOUS_RESTART_MS = 3_000L

internal enum class PlaybackMode(val wire: String) {
  AUDIO_ONLY("audioOnly"),
  VIDEO("video");

  companion object {
    fun fromWire(value: String?): PlaybackMode? = when (value) {
      "audioOnly" -> AUDIO_ONLY
      "video" -> VIDEO
      else -> null
    }
  }
}

internal data class MediaRef(val mediaId: String, val sourceId: String)
internal data class QueueRef(val id: String, val media: MediaRef)

internal data class PlaybackFailure(val code: String, val message: String) {
  val blocksSource get() = code == "sourceUnavailable" || code == "permissionDenied"
}

internal val sourceUnavailable = PlaybackFailure("sourceUnavailable", "Reconnect the original storage source, then press Play.")
internal val permissionDenied = PlaybackFailure("permissionDenied", "Restore access to the original source, then press Play.")
internal val missingMedia = PlaybackFailure("missingMedia", "This file is missing. Refresh the library or remove it from the queue.")
internal val unsupportedMedia = PlaybackFailure("unsupportedMedia", "Android could not read this media format or the file is damaged.")
internal val noAudio = PlaybackFailure("noPlayableAudioTrack", "This file has no playable audio track.")
internal val noVideo = PlaybackFailure("noPlayableVideoTrack", "This file has no playable video track.")
internal val decoderFailure = PlaybackFailure("decoderError", "Android could not decode the audio in this file.")
internal val videoDecoderFailure = PlaybackFailure("videoDecoderError", "Android could not decode the video in this file.")
internal val surfaceUnavailable = PlaybackFailure("surfaceUnavailable", "Open the video player to display video playback.")
internal val unknownFailure = PlaybackFailure("unknown", "Playback failed. Try again or select another item.")

internal fun shouldAdvanceAfterFailure(
  failure: PlaybackFailure,
  play: Boolean,
  seekingVideo: Boolean,
): Boolean = play && !failure.blocksSource && !seekingVideo && failure != videoDecoderFailure

internal data class PlaybackCheckpoint(
  val queue: List<QueueRef>,
  val currentId: String?,
  val position: Long,
  val shuffle: Boolean,
  val order: List<Int>,
  val repeat: Int,
  val updatedAt: Long,
  val playIntent: Boolean,
  val mode: String = PlaybackMode.AUDIO_ONLY.wire,
  val ended: Boolean = false,
)

/**
 * Resolves the effective presentation mode for the current queue entry.
 * Audio-only items inside a mixed queue never require a video surface even when
 * the session's requested presentation mode is video.
 */
internal fun effectivePresentationMode(
  requestedMode: PlaybackMode,
  mediaKind: String?,
  hasVideoTrack: Boolean?,
): PlaybackMode {
  if (requestedMode == PlaybackMode.AUDIO_ONLY) return PlaybackMode.AUDIO_ONLY
  if (mediaKind == "audio") return PlaybackMode.AUDIO_ONLY
  if (hasVideoTrack == false && mediaKind != "video") return PlaybackMode.AUDIO_ONLY
  return PlaybackMode.VIDEO
}

internal fun shouldEnableVideoTrack(
  effectiveMode: PlaybackMode,
  surfaceReady: Boolean,
): Boolean = effectiveMode == PlaybackMode.VIDEO && surfaceReady

internal fun canWatchVideo(
  mediaKind: String?,
  hasVideoTrack: Boolean?,
  failure: PlaybackFailure?,
): Boolean {
  if (failure?.blocksSource == true) return false
  return when (hasVideoTrack) {
    true -> true
    false -> false
    null -> mediaKind == "video"
  }
}

internal fun canListenAsAudio(
  mediaKind: String?,
  hasAudioTrack: Boolean?,
  failure: PlaybackFailure?,
): Boolean {
  if (failure?.blocksSource == true) return false
  return when (hasAudioTrack) {
    true -> true
    false -> false
    null -> mediaKind != null
  }
}

/**
 * Validates actual Media3 track selection at STATE_READY.
 * - Audio-only mode requires a selected audio track.
 * - Video mode requires a selected video track (silent videos without audio succeed).
 * - Audio-only entries in a mixed queue are handled in effective audio-only mode.
 */
internal fun validateReadyTracks(
  effectiveMode: PlaybackMode,
  mediaKind: String?,
  hasAudio: Boolean,
  audioSelected: Boolean,
  hasVideo: Boolean,
  videoSelected: Boolean,
): PlaybackFailure? = when (effectiveMode) {
  PlaybackMode.AUDIO_ONLY -> when {
    audioSelected -> null
    hasAudio -> decoderFailure
    else -> noAudio
  }
  PlaybackMode.VIDEO -> when {
    videoSelected -> null
    hasVideo -> videoDecoderFailure
    audioSelected && mediaKind != "video" -> null
    else -> noVideo
  }
}

/**
 * Computes Fit-mode video dimensions preserving the original aspect ratio without stretching.
 */
internal fun computeFitDimensions(
  containerWidth: Int,
  containerHeight: Int,
  videoWidth: Int,
  videoHeight: Int,
  pixelWidthHeightRatio: Float = 1f,
): Pair<Int, Int> {
  if (containerWidth <= 0 || containerHeight <= 0) return 0 to 0
  if (videoWidth <= 0 || videoHeight <= 0) return containerWidth to containerHeight
  val ratio = if (pixelWidthHeightRatio.isFinite() && pixelWidthHeightRatio > 0f) pixelWidthHeightRatio else 1f
  val displayAspect = (videoWidth.toDouble() * ratio.toDouble()) / videoHeight.toDouble()
  if (!displayAspect.isFinite() || displayAspect <= 0.0) return containerWidth to containerHeight
  val containerAspect = containerWidth.toDouble() / containerHeight.toDouble()
  return if (displayAspect > containerAspect) {
    val fittedHeight = (containerWidth.toDouble() / displayAspect).roundToInt().coerceIn(1, containerHeight)
    containerWidth to fittedHeight
  } else {
    val fittedWidth = (containerHeight.toDouble() * displayAspect).roundToInt().coerceIn(1, containerWidth)
    fittedWidth to containerHeight
  }
}

internal enum class VideoAspect { FIT, FILL, ORIGINAL }

internal fun computeVideoDimensions(
  containerWidth: Int,
  containerHeight: Int,
  videoWidth: Int,
  videoHeight: Int,
  pixelRatio: Float,
  aspect: VideoAspect,
): Pair<Int, Int> {
  val (fitWidth, fitHeight) = computeFitDimensions(
    containerWidth, containerHeight, videoWidth, videoHeight, pixelRatio,
  )
  if (aspect == VideoAspect.FIT || videoWidth <= 0 || videoHeight <= 0 ||
    containerWidth <= 0 || containerHeight <= 0) return fitWidth to fitHeight
  val displayWidth = videoWidth.toDouble() * pixelRatio.takeIf { it.isFinite() && it > 0f }.let { it ?: 1f }
  val displayHeight = videoHeight.toDouble()
  val scale = if (aspect == VideoAspect.FILL) {
    maxOf(containerWidth / displayWidth, containerHeight / displayHeight)
  } else 1.0
  return (displayWidth * scale).roundToInt().coerceAtLeast(1) to
    (displayHeight * scale).roundToInt().coerceAtLeast(1)
}

/**
 * Pure state machine guarding native video surface ownership so stale views
 * from unmounting screens can never clear or hijack a newer screen's surface.
 */
internal class SurfaceOwnershipTracker {
  var activeOwnerId: Long? = null
    private set
  var surfaceReady: Boolean = false
    private set

  fun claim(ownerId: Long): Boolean {
    val changed = activeOwnerId != ownerId
    if (changed) {
      activeOwnerId = ownerId
      surfaceReady = false
    }
    return changed
  }

  fun onSurfaceCreated(ownerId: Long): Boolean {
    if (activeOwnerId != ownerId) return false
    surfaceReady = true
    return true
  }

  fun onSurfaceDestroyed(ownerId: Long): Boolean {
    if (activeOwnerId != ownerId) return false
    val wasReady = surfaceReady
    surfaceReady = false
    return wasReady
  }

  fun release(ownerId: Long): Boolean {
    if (activeOwnerId != ownerId) return false
    val wasReady = surfaceReady
    activeOwnerId = null
    surfaceReady = false
    return wasReady
  }
}

internal fun validShuffleOrder(order: List<Int>, size: Int): Boolean =
  order.size == size && order.toSet().size == size && order.all { it in 0 until size }

internal fun insertAfterCurrent(order: List<Int>, index: Int, count: Int, current: Int): List<Int> {
  val adjusted = order.map { if (it >= index) it + count else it }
  val currentAdjusted = if (current >= index) current + count else current
  val insertAt = adjusted.indexOf(currentAdjusted) + 1
  return adjusted.take(insertAt) + (index until index + count).toList() + adjusted.drop(insertAt)
}

internal fun appendToOrder(order: List<Int>, index: Int, count: Int): List<Int> {
  val adjusted = order.map { if (it >= index) it + count else it }
  return adjusted + (index until index + count).toList()
}

internal fun moveLinearInOrder(order: List<Int>, fromIndex: Int, toIndex: Int): List<Int> {
  if (fromIndex == toIndex) return order
  return order.map { idx ->
    when {
      idx == fromIndex -> toIndex
      fromIndex < toIndex && idx in (fromIndex + 1)..toIndex -> idx - 1
      toIndex < fromIndex && idx in toIndex until fromIndex -> idx + 1
      else -> idx
    }
  }
}

internal fun moveWithinEffectiveOrder(order: List<Int>, fromEffective: Int, toEffective: Int): List<Int> {
  if (fromEffective !in order.indices || toEffective !in order.indices || fromEffective == toEffective) return order
  val mutable = order.toMutableList()
  val item = mutable.removeAt(fromEffective)
  mutable.add(toEffective, item)
  return mutable
}

internal fun removeIndicesFromOrder(order: List<Int>, removedRawIndices: Set<Int>): List<Int> {
  if (removedRawIndices.isEmpty()) return order
  val sortedRemoved = removedRawIndices.sorted()
  return order.filterNot { it in removedRawIndices }.map { raw ->
    val shift = sortedRemoved.count { it < raw }
    raw - shift
  }
}

internal fun nextUnfailed(order: List<String>, current: String, failed: Set<String>, wrap: Boolean): String? {
  val index = order.indexOf(current)
  if (index < 0) return null
  return order.drop(index + 1).firstOrNull { it !in failed }
    ?: if (wrap) order.take(index).firstOrNull { it !in failed } else null
}

internal fun togglePauses(playIntent: Boolean, ended: Boolean, loading: Boolean): Boolean =
  loading || (playIntent && !ended)

internal fun resumePosition(position: Long, duration: Long, ended: Boolean): Long =
  if (ended || (duration > 0 && position >= duration)) 0L else position.coerceAtLeast(0)

/** Use the active timeline first, then the catalog duration for local files with an unset timeline duration. */
internal fun knownPlaybackDuration(timelineMs: Long?, catalogMs: Long?): Long? =
  timelineMs?.takeIf { it > 0L } ?: catalogMs?.takeIf { it > 0L }
