package com.tonsudrive

internal data class DashboardWake(val id: Long, val windowId: Int, val interactiveAt: Long)

internal data class DashboardWakeDecision(
  val reason: String? = null,
  val offer: DashboardWake? = null,
  val cancel: DashboardWake? = null,
  val focusedAt: Long? = null,
)

internal class DashboardWakePolicy {
  private var interactive: Boolean? = null
  private var lastWindow: Int? = null
  private var stageEligibleWindow: Int? = null
  var stagedWindow: Int? = null
    private set
  private var origin: Int? = null
  private var interactiveAt: Long? = null
  private var focusedAt: Long? = null
  private var attempt: Attempt? = null
  private var blockedReason: String? = null

  private data class Attempt(
    val wake: DashboardWake,
    var offered: Boolean = false,
    var claimed: Boolean = false,
  )

  fun observe(
    now: Long,
    power: Boolean?,
    foreground: Int?,
    detected: Boolean = false,
    dashboardSuspendAt: Long? = null,
    allowImmediate: Boolean = false,
    stageAllowed: Boolean = false,
  ): DashboardWakeDecision? {
    if (power != true) {
      if (power == false && interactive == true) {
        origin = lastWindow
        blockedReason = null
        interactiveAt = null
        focusedAt = null
        stagedWindow = origin?.takeIf { it == stageEligibleWindow }
      } else if (power == null) {
        clearOrigin("Android interactive state unavailable")
      }
      interactive = power
      lastWindow = null
      val ended = endAttempt("Dashboard lost interactive visibility")
      stageEligibleWindow = null
      return ended
    }

    if (interactive == false && origin != null) interactiveAt = now
    interactive = true
    lastWindow = foreground
    stageEligibleWindow = foreground.takeIf { stageAllowed }
    val sameWake = hasDashboardSuspend(dashboardSuspendAt)
    if (stagedWindow != null && (!sameWake ||
        (foreground != null && (foreground != stagedWindow || !allowImmediate)))
    ) {
      stagedWindow = null
    }
    if (stageDeadline()?.let { now >= it } == true) {
      val reason = "Staged dashboard wake expired"
      clearOrigin(reason)
      return endAttempt(reason) ?: DashboardWakeDecision(reason = reason)
    }

    if (origin != null) {
      if (foreground == origin) focusedAt = focusedAt ?: now
      else if (focusedAt != null) {
        clearOrigin("Dashboard lost focus or visibility after wake")
        return endAttempt(checkNotNull(blockedReason))
          ?: if (detected) DashboardWakeDecision(reason = blockedReason) else null
      }
    }

    if (detected) {
      val window = origin ?: return DashboardWakeDecision(
        reason = blockedReason ?: "No focused, uncovered dashboard witnessed before sleep",
      )
      val resumed = checkNotNull(interactiveAt)
      if (now - resumed >= WakeDetectionPolicy.CORRELATION_MS) {
        clearOrigin("Dashboard wake evidence expired")
        return DashboardWakeDecision(reason = blockedReason)
      }
      if (attempt != null) return null
      attempt = Attempt(DashboardWake(now, window, resumed))
    }

    val current = attempt ?: return null
    if (current.claimed) return null
    if (now >= deadline(current)) {
      val reason = "Dashboard wake presentation expired"
      clearOrigin(reason)
      return endAttempt(reason)
    }

    val ready = (allowImmediate && sameWake) || focusSettledAt()?.let { now >= it } == true
    if (!current.offered && ready && foreground == current.wake.windowId) {
      current.offered = true
      return DashboardWakeDecision(offer = current.wake, focusedAt = focusedAt)
    }
    return null
  }

  fun nextCheck(): Long? {
    val offerCheck = attempt?.takeUnless { it.claimed }?.let {
      val ready = if (it.offered) null else focusSettledAt()
      minOf(ready ?: Long.MAX_VALUE, deadline(it))
    }
    return listOfNotNull(offerCheck, stageDeadline()).minOrNull()
  }

  fun confirmFromFocus(
    now: LifecycleObservation,
    foreground: Int?,
    detector: WakeDetectionPolicy,
    allowImmediate: Boolean,
  ): WakeAssessment? {
    if (!allowImmediate || foreground == null || foreground != origin || attempt != null) return null
    if (!hasDashboardSuspend(detector.dashboardSuspendObservedAt(now))) return null
    return detector.confirmFromDashboard(now)
  }

  fun suppressForStartupRecovery() {
    clearOrigin("Continuing interrupted startup")
    lastWindow = null
    stageEligibleWindow = null
  }

  fun presentationMounted(windowId: Int): Boolean {
    if (stagedWindow != windowId || attempt?.claimed != true) return false
    stagedWindow = null
    return true
  }

  fun leaveStage(windowId: Int, reason: String): DashboardWakeDecision? {
    if (stagedWindow != windowId) return null
    clearOrigin(reason)
    return endAttempt(reason) ?: DashboardWakeDecision(reason = reason)
  }

  fun claim(id: Long, windowId: Int): DashboardWake? {
    val current = attempt ?: return null
    if (!current.offered || current.claimed || current.wake.id != id || current.wake.windowId != windowId) return null
    current.claimed = true
    return current.wake
  }

  fun finish(id: Long, windowId: Int) {
    if (attempt?.wake?.let { it.id == id && it.windowId == windowId } == true) {
      attempt = null
      clearOrigin("Dashboard wake already consumed")
    }
  }

  fun covered(windowId: Int): DashboardWakeDecision? {
    if (lastWindow == windowId) lastWindow = null
    if (stageEligibleWindow == windowId) stageEligibleWindow = null
    if (origin != windowId) return null
    clearOrigin("Dashboard was covered or unmounted")
    return endAttempt(checkNotNull(blockedReason))
  }

  fun home(): DashboardWakeDecision? {
    clearOrigin("Home navigation discarded the wake")
    // A Home intent may be followed immediately by a non-interactive sample.
    lastWindow = null
    stageEligibleWindow = null
    return endAttempt(checkNotNull(blockedReason))
  }

  private fun clearOrigin(reason: String) {
    origin = null
    interactiveAt = null
    focusedAt = null
    blockedReason = reason
    stagedWindow = null
  }

  private fun endAttempt(reason: String): DashboardWakeDecision? {
    val previous = attempt ?: return null
    attempt = null
    return DashboardWakeDecision(reason, cancel = previous.wake.takeIf { previous.offered })
  }

  private fun hasDashboardSuspend(observedAt: Long?): Boolean =
    origin != null && observedAt != null && interactiveAt?.let { observedAt >= it } == true

  private fun stageDeadline(): Long? =
    stagedWindow?.let { attempt?.let(::deadline) ?: interactiveAt?.plus(OFFER_MS) }

  private fun focusSettledAt() = focusedAt?.plus(FOCUS_SETTLE_MS)
  private fun deadline(attempt: Attempt) = minOf(
    attempt.wake.id + OFFER_MS,
    attempt.wake.interactiveAt + WakeDetectionPolicy.CORRELATION_MS,
  )

  private companion object {
    const val FOCUS_SETTLE_MS = 1_250L
    const val OFFER_MS = 3_000L
  }
}
