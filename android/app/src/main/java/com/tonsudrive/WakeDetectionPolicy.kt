package com.tonsudrive

internal enum class WakeSignal { LIFECYCLE, RESUME, SCREEN_OFF, SCREEN_ON }

internal data class WakeAssessment(val result: String, val reason: String, val suspendedMs: Long? = null)

internal class WakeDetectionPolicy(initial: LifecycleObservation) {
  private var previous = initial
  private var episode: Episode? = null

  private data class Episode(
    val openedAtMs: Long,
    val suspendedMs: Long,
    val nonInteractiveBeforeGap: Boolean,
    var screenOnSeen: Boolean = false,
    var reported: Boolean = false,
  )

  fun observe(signal: WakeSignal, now: LifecycleObservation): WakeAssessment? {
    val before = previous
    previous = now
    if (now.session != before.session || now.bootCount != before.bootCount) {
      episode = null
      return processBaseline(before, now)
    }
    val interval = now.since(before)
    if (interval == null) {
      episode = null
      return WakeAssessment("Rejected", "Monotonic clocks regressed; evidence reset")
    }

    val old = episode
    val expired = old != null && now.elapsedMs - old.openedAtMs >= CORRELATION_MS
    if (expired || (old?.reported == true && now.interactive == false)) episode = null

    // A large gap can be observed on any callback, including a late SCREEN_OFF.
    // SCREEN_ON is only eligible at or after that first observation of the gap.
    if (episode == null && interval.suspendedMs >= MIN_SUSPEND_MS) {
      episode = Episode(
        now.elapsedMs, interval.suspendedMs, before.interactive == false && now.interactive == true,
      )
    }

    val current = episode
    if (current == null) {
      return when {
        expired && !old.reported ->
          WakeAssessment("Expired", "Correlation window ended before wake was confirmed", old.suspendedMs)
        signal == WakeSignal.RESUME || signal == WakeSignal.SCREEN_ON ->
          WakeAssessment("Rejected", "No qualifying suspend gap", interval.suspendedMs)
        else -> null
      }
    }
    if (current.reported) {
      return if (signal == WakeSignal.SCREEN_ON || signal == WakeSignal.SCREEN_OFF) {
        WakeAssessment("Deduplicated", "Wake already observed in this window", current.suspendedMs)
      } else null
    }

    if (signal == WakeSignal.SCREEN_ON) current.screenOnSeen = true
    if (current.screenOnSeen && now.interactive == true) {
      current.reported = true
      return WakeAssessment("Candidate", "Suspend gap, screen-on delivery and interactive state observed", current.suspendedMs)
    }
    return if (now.elapsedMs == current.openedAtMs || signal != WakeSignal.LIFECYCLE) {
      val reason = when {
        !current.screenOnSeen -> "Waiting for screen-on delivery"
        now.interactive == null -> "Interactive state unavailable"
        else -> "Waiting for interactive state"
      }
      WakeAssessment("Pending", reason, current.suspendedMs)
    } else null
  }

  // Only the dashboard presentation policy can confirm this path, after checking
  // pre-sleep ownership and current post-wake focus on the same window.
  fun dashboardSuspendObservedAt(now: LifecycleObservation): Long? = episode?.takeIf {
    it.nonInteractiveBeforeGap && now.interactive == true &&
      now.session == previous.session && now.bootCount == previous.bootCount &&
      now.elapsedMs - it.openedAtMs in 0 until CORRELATION_MS
  }?.openedAtMs

  fun confirmFromDashboard(now: LifecycleObservation): WakeAssessment? {
    if (dashboardSuspendObservedAt(now) == null) return null
    val current = checkNotNull(episode)
    if (current.reported) return null
    current.reported = true
    return WakeAssessment(
      "Candidate", "Pre-suspend non-interactive state, suspend gap and same dashboard focus observed",
      current.suspendedMs,
    )
  }

  companion object {
    // Provisional QA thresholds: above ordinary callback jitter, with room for the
    // observed four-second broadcast delay. This is a correlation window, not a timer.
    const val MIN_SUSPEND_MS = 5_000L
    const val CORRELATION_MS = 10_000L

    fun processBaseline(before: LifecycleObservation?, now: LifecycleObservation): WakeAssessment {
      val previousBoot = before?.bootCount
      val currentBoot = now.bootCount
      val reason = when {
        before == null -> "Fresh process; no earlier observation"
        previousBoot == null || currentBoot == null -> "Fresh process; OS boot comparison unavailable"
        previousBoot != currentBoot -> "Fresh process on a different OS boot"
        else -> "Fresh process on the same OS boot"
      }
      return WakeAssessment("Baseline", reason)
    }
  }
}
