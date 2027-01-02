package com.tonsudrive

internal enum class SessionPhase {
  PLAYING,
  BUFFERING,
  PAUSED,
  STOPPED,
  OTHER,
}

internal data class SessionEligibilityInput(
  val packageName: String,
  val ownPackageName: String,
  val phase: SessionPhase,
  val isNonMediaAudioUsage: Boolean,
  val hasMeaningfulMetadata: Boolean,
  val hasTransportActions: Boolean,
  val positionMs: Long,
  val durationMs: Long,
  val lastPositionUpdateTimeMs: Long,
  val hasObservedPlayback: Boolean,
)

internal fun isSessionEligible(input: SessionEligibilityInput): Boolean {
  if (input.packageName.isBlank() || input.packageName == input.ownPackageName) return false
  if (input.isNonMediaAudioUsage) return false
  return when (input.phase) {
    // PLAYING itself is sufficient evidence. Metadata and transport are optional.
    SessionPhase.PLAYING -> true
    SessionPhase.BUFFERING ->
      input.hasMeaningfulMetadata ||
        input.hasObservedPlayback ||
        input.hasTransportActions
    SessionPhase.PAUSED ->
      input.hasObservedPlayback ||
        (input.hasMeaningfulMetadata &&
          (input.hasTransportActions || input.positionMs > 0L || input.lastPositionUpdateTimeMs > 0L))
    SessionPhase.STOPPED ->
      input.hasObservedPlayback ||
        (input.hasMeaningfulMetadata && input.lastPositionUpdateTimeMs > 0L &&
          (input.positionMs > 0L || input.durationMs > 0L || input.hasTransportActions))
    SessionPhase.OTHER -> false
  }
}

internal data class SessionActivityRecord(
  val lastPhase: SessionPhase,
  val lastActivityElapsedMs: Long,
  val hasObservedPlayback: Boolean,
  val lastStateUpdateTimeMs: Long,
  val lastPlayStartedElapsedMs: Long = 0L,
)

/**
 * Tracks monotonic playback recency on SystemClock.elapsedRealtime() without counting
 * controller creation, callback registration, identical snapshots, or position-only ticks
 * as new playback activity.
 */
internal fun updateSessionActivity(
  previous: SessionActivityRecord?,
  phase: SessionPhase,
  rawStateUpdateTimeMs: Long,
  nowElapsedMs: Long,
  reconcileAfterGap: Boolean = false,
): SessionActivityRecord {
  val stateTime = rawStateUpdateTimeMs.takeIf { it in 1L..nowElapsedMs } ?: 0L

  if (previous == null) {
    return when (phase) {
      SessionPhase.PLAYING -> SessionActivityRecord(
        lastPhase = phase,
        lastActivityElapsedMs = if (stateTime > 0L) stateTime else nowElapsedMs,
        hasObservedPlayback = true,
        lastStateUpdateTimeMs = stateTime,
        lastPlayStartedElapsedMs = if (stateTime > 0L) stateTime else nowElapsedMs,
      )
      SessionPhase.BUFFERING, SessionPhase.PAUSED, SessionPhase.STOPPED -> SessionActivityRecord(
        lastPhase = phase,
        lastActivityElapsedMs = stateTime,
        hasObservedPlayback = false,
        lastStateUpdateTimeMs = stateTime,
      )
      SessionPhase.OTHER -> SessionActivityRecord(
        lastPhase = phase,
        lastActivityElapsedMs = 0L,
        hasObservedPlayback = false,
        lastStateUpdateTimeMs = stateTime,
      )
    }
  }

  if (phase == SessionPhase.PLAYING && previous.lastPhase != SessionPhase.PLAYING) {
    val playStarted = if (stateTime > 0L) stateTime else nowElapsedMs
    return SessionActivityRecord(
      lastPhase = phase,
      lastActivityElapsedMs = maxOf(previous.lastActivityElapsedMs, playStarted),
      hasObservedPlayback = true,
      lastStateUpdateTimeMs = maxOf(previous.lastStateUpdateTimeMs, stateTime),
      lastPlayStartedElapsedMs = maxOf(previous.lastPlayStartedElapsedMs, playStarted),
    )
  }

  // After reconnecting, a newer state timestamp can restore recency.
  if (reconcileAfterGap && stateTime > previous.lastStateUpdateTimeMs && phase != SessionPhase.OTHER) {
    return previous.copy(
      lastPhase = phase,
      lastActivityElapsedMs = maxOf(previous.lastActivityElapsedMs, stateTime),
      lastStateUpdateTimeMs = stateTime,
    )
  }

  // Identical phases and position-only updates keep playback recency.
  if (previous.lastPhase == phase) {
    return previous.copy(lastStateUpdateTimeMs = maxOf(previous.lastStateUpdateTimeMs, stateTime))
  }

  // Transition OUT OF genuine PLAYING (captures the exact pause/stop/buffering moment):
  if (previous.lastPhase == SessionPhase.PLAYING &&
    (phase == SessionPhase.PAUSED || phase == SessionPhase.STOPPED || phase == SessionPhase.BUFFERING)
  ) {
    val activity = maxOf(previous.lastActivityElapsedMs, if (stateTime > 0L) stateTime else nowElapsedMs)
    return previous.copy(
      lastPhase = phase,
      lastActivityElapsedMs = activity,
      lastStateUpdateTimeMs = maxOf(previous.lastStateUpdateTimeMs, stateTime),
    )
  }

  // Transition from BUFFERING to PAUSED/STOPPED: never fabricate nowElapsedMs; keep best real stateTime.
  if (previous.lastPhase == SessionPhase.BUFFERING &&
    (phase == SessionPhase.PAUSED || phase == SessionPhase.STOPPED)
  ) {
    val activity = if (previous.hasObservedPlayback) {
      maxOf(previous.lastActivityElapsedMs, stateTime)
    } else {
      previous.lastActivityElapsedMs
    }
    return previous.copy(
      lastPhase = phase,
      lastActivityElapsedMs = activity,
      lastStateUpdateTimeMs = maxOf(previous.lastStateUpdateTimeMs, stateTime),
    )
  }

  // Initial non-OTHER state arriving after a placeholder STATE_NONE/null snapshot:
  // adopt its real native PlaybackState.lastPositionUpdateTime without fabricating nowElapsedMs.
  if (previous.lastPhase == SessionPhase.OTHER &&
    previous.lastActivityElapsedMs == 0L &&
    phase != SessionPhase.OTHER
  ) {
    return previous.copy(
      lastPhase = phase,
      lastActivityElapsedMs = stateTime,
      lastStateUpdateTimeMs = maxOf(previous.lastStateUpdateTimeMs, stateTime),
    )
  }

  // PAUSED <-> STOPPED or OTHER transitions: never artificially bump recency.
  return previous.copy(
    lastPhase = phase,
    lastStateUpdateTimeMs = maxOf(previous.lastStateUpdateTimeMs, stateTime),
  )
}

internal data class MediaCandidate(
  val id: String,
  val phase: SessionPhase,
  val lastActivityElapsedMs: Long,
)

/**
 * Playing wins. Retain the current eligible session during pause, stop or buffering.
 * With no selection, recency wins and stable registration order breaks exact ties.
 */
internal fun selectMedia(candidates: List<MediaCandidate>, currentId: String?): String? {
  val current = candidates.find { it.id == currentId }
  val newestPlaying = candidates
    .filter { it.phase == SessionPhase.PLAYING }
    .maxByOrNull { it.lastActivityElapsedMs }
  if (newestPlaying != null) {
    return if (current?.phase == SessionPhase.PLAYING &&
      current.lastActivityElapsedMs >= newestPlaying.lastActivityElapsedMs
    ) current.id else newestPlaying.id
  }
  return current?.id ?: candidates.maxWithOrNull(
    compareBy<MediaCandidate> { it.lastActivityElapsedMs }
      .thenBy { it.phase == SessionPhase.PAUSED },
  )?.id
}
