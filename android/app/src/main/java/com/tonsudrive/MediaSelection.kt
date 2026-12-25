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
    SessionPhase.PLAYING ->
      input.hasMeaningfulMetadata ||
        input.hasTransportActions ||
        input.positionMs > 0L ||
        input.lastPositionUpdateTimeMs > 0L
    SessionPhase.BUFFERING ->
      input.hasMeaningfulMetadata ||
        input.hasObservedPlayback ||
        input.hasTransportActions
    SessionPhase.PAUSED ->
      input.hasMeaningfulMetadata &&
        (input.hasTransportActions ||
          input.hasObservedPlayback ||
          input.positionMs > 0L ||
          input.lastPositionUpdateTimeMs > 0L)
    SessionPhase.STOPPED ->
      input.hasMeaningfulMetadata &&
        (input.hasObservedPlayback ||
          (input.lastPositionUpdateTimeMs > 0L &&
            (input.positionMs > 0L || input.durationMs > 0L || input.hasTransportActions)))
    SessionPhase.OTHER -> false
  }
}

internal data class SessionActivityRecord(
  val lastPhase: SessionPhase,
  val lastActivityElapsedMs: Long,
  val hasObservedPlayback: Boolean,
  val lastStateUpdateTimeMs: Long,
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

  // If we reconnected after an observation gap (e.g. Activity recreation or listener reconnect)
  // and Android reports a genuinely newer PlaybackState.lastPositionUpdateTime, reconcile it.
  if (reconcileAfterGap && stateTime > previous.lastStateUpdateTimeMs && phase != SessionPhase.OTHER) {
    val observed = previous.hasObservedPlayback || phase == SessionPhase.PLAYING
    return SessionActivityRecord(
      lastPhase = phase,
      lastActivityElapsedMs = maxOf(previous.lastActivityElapsedMs, stateTime),
      hasObservedPlayback = observed,
      lastStateUpdateTimeMs = stateTime,
    )
  }

  // Same phase: never refresh recency for identical snapshots or position-only updates.
  if (previous.lastPhase == phase) {
    return previous.copy(lastStateUpdateTimeMs = maxOf(previous.lastStateUpdateTimeMs, stateTime))
  }

  // Transition INTO genuine PLAYING:
  if (phase == SessionPhase.PLAYING) {
    val activity = maxOf(previous.lastActivityElapsedMs, if (stateTime > 0L) stateTime else nowElapsedMs)
    return SessionActivityRecord(
      lastPhase = phase,
      lastActivityElapsedMs = activity,
      hasObservedPlayback = true,
      lastStateUpdateTimeMs = maxOf(previous.lastStateUpdateTimeMs, stateTime),
    )
  }

  // Transition OUT OF genuine PLAYING (captures the exact pause/stop/buffering moment):
  if (previous.lastPhase == SessionPhase.PLAYING &&
    (phase == SessionPhase.PAUSED || phase == SessionPhase.STOPPED || phase == SessionPhase.BUFFERING)
  ) {
    val activity = maxOf(previous.lastActivityElapsedMs, if (stateTime > 0L) stateTime else nowElapsedMs)
    return SessionActivityRecord(
      lastPhase = phase,
      lastActivityElapsedMs = activity,
      hasObservedPlayback = true,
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
    return SessionActivityRecord(
      lastPhase = phase,
      lastActivityElapsedMs = activity,
      hasObservedPlayback = previous.hasObservedPlayback,
      lastStateUpdateTimeMs = maxOf(previous.lastStateUpdateTimeMs, stateTime),
    )
  }

  // Initial non-OTHER state arriving after a placeholder STATE_NONE/null snapshot:
  // adopt its real native PlaybackState.lastPositionUpdateTime without fabricating nowElapsedMs.
  if (previous.lastPhase == SessionPhase.OTHER &&
    previous.lastActivityElapsedMs == 0L &&
    phase != SessionPhase.OTHER
  ) {
    return SessionActivityRecord(
      lastPhase = phase,
      lastActivityElapsedMs = stateTime,
      hasObservedPlayback = previous.hasObservedPlayback,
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
  val hasObservedPlayback: Boolean = false,
)

/**
 * Provider-independent external MediaSession arbitration:
 * Priority 1: Currently PLAYING (newest playback transition wins; current breaks ties).
 * Priority 2: Active BUFFERING transitions (preserve selected session; block background buffering hijack).
 * Priority 3: Most recently used eligible PAUSED or STOPPED session by monotonic lastActivityElapsedMs
 *             (older PAUSED never automatically outranks newer STOPPED).
 * Priority 4: Fallback to remaining eligible session or null.
 */
internal fun selectMedia(candidates: List<MediaCandidate>, currentId: String?): String? {
  if (candidates.isEmpty()) return null
  val current = candidates.find { it.id == currentId }

  // Priority 1: Currently PLAYING
  val playing = candidates.filter { it.phase == SessionPhase.PLAYING }
  if (playing.isNotEmpty()) {
    val newest = playing
      .sortedWith(compareByDescending<MediaCandidate> { it.lastActivityElapsedMs }.thenBy { it.id })
      .first()
    return if (current?.phase == SessionPhase.PLAYING && newest.lastActivityElapsedMs <= current.lastActivityElapsedMs) {
      current.id
    } else {
      newest.id
    }
  }

  // Priority 2: Active playback transitions (BUFFERING)
  if (current?.phase == SessionPhase.BUFFERING) {
    return current.id
  }
  val buffering = candidates.filter { it.phase == SessionPhase.BUFFERING }
  if (buffering.isNotEmpty()) {
    val bestBuffering = buffering
      .sortedWith(compareByDescending<MediaCandidate> { it.lastActivityElapsedMs }.thenBy { it.id })
      .first()
    val bestNonBufferingActivity = candidates
      .filter { it.phase != SessionPhase.BUFFERING }
      .maxOfOrNull { it.lastActivityElapsedMs } ?: 0L
    if (bestBuffering.lastActivityElapsedMs > bestNonBufferingActivity ||
      (bestBuffering.hasObservedPlayback && bestNonBufferingActivity == 0L) ||
      candidates.size == buffering.size
    ) {
      return bestBuffering.id
    }
  }

  // Priority 3: Most recently used eligible PAUSED or STOPPED session
  return candidates
    .sortedWith(
      compareByDescending<MediaCandidate> { it.lastActivityElapsedMs }
        .thenByDescending { it.id == currentId }
        .thenByDescending { it.phase == SessionPhase.PAUSED }
        .thenBy { it.id },
    )
    .firstOrNull()?.id
}
