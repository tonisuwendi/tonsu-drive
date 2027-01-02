package com.tonsudrive

internal data class LifecycleObservation(
  val session: String,
  val bootCount: Int?,
  val wallMs: Long,
  val elapsedMs: Long,
  val uptimeMs: Long,
  val interactive: Boolean?,
)

internal data class LifecycleInterval(val elapsedMs: Long, val suspendedMs: Long)

internal fun LifecycleObservation.since(previous: LifecycleObservation?): LifecycleInterval? {
  if (previous == null) return null
  if (bootCount != null && previous.bootCount != null && bootCount != previous.bootCount) return null
  if (session != previous.session && (bootCount == null || previous.bootCount == null)) return null
  val elapsed = elapsedMs - previous.elapsedMs
  val awake = uptimeMs - previous.uptimeMs
  if (elapsed < 0 || awake < 0) return null
  // The two clock reads aren't atomic, so clamp small negative estimates to zero.
  return LifecycleInterval(elapsed, (elapsed - awake).coerceAtLeast(0))
}

internal data class LifecycleEvent(
  val name: String,
  val observation: LifecycleObservation,
  val detail: String? = null,
  val wake: WakeAssessment? = null,
)

internal class LifecycleHistory(restored: List<LifecycleEvent> = emptyList()) {
  private val events = ArrayDeque(restored.takeLast(LIMIT))
  fun append(event: LifecycleEvent) {
    if (events.size == LIMIT) events.removeFirst()
    events.addLast(event)
  }

  fun snapshot() = events.toList()
  fun clear() = events.clear()

  companion object {
    const val LIMIT = 120
  }
}
