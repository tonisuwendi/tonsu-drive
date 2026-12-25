package com.tonsudrive.playback

internal const val MAX_QUEUE = 2000
internal const val PREVIOUS_RESTART_MS = 3_000L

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
internal val decoderFailure = PlaybackFailure("decoderError", "Android could not decode the audio in this file.")
internal val unknownFailure = PlaybackFailure("unknown", "Playback failed. Try again or select another item.")

internal data class PlaybackCheckpoint(
  val queue: List<QueueRef>,
  val currentId: String?,
  val position: Long,
  val shuffle: Boolean,
  val order: List<Int>,
  val repeat: Int,
  val updatedAt: Long,
  val playIntent: Boolean,
  val mode: String = "audioOnly",
  val ended: Boolean = false,
)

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
