package com.tonsudrive

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class DashboardWakePolicyTest {
  private val dashboard = 1

  private class Trace {
    val presentation = DashboardWakePolicy()
    private var clock = LifecycleObservation("orca", 16, 0, 0, 0, true)
    private val detection = WakeDetectionPolicy(clock)
    val time get() = clock.elapsedMs
    val candidates = mutableListOf<WakeAssessment>()
    var displayOn = true
    var optedIn = true
    var stageAllowed = true

    fun timer(foreground: Int?, awake: Long): DashboardWakeDecision? {
      clock = clock.copy(elapsedMs = clock.elapsedMs + awake, uptimeMs = clock.uptimeMs + awake)
      return present(foreground)
    }

    fun observe(
      foreground: Int?,
      signal: WakeSignal = WakeSignal.LIFECYCLE,
      interactive: Boolean? = true,
      awake: Long = 10,
      suspend: Long = 0,
    ): DashboardWakeDecision? {
      clock = clock.copy(
        elapsedMs = clock.elapsedMs + awake + suspend,
        uptimeMs = clock.uptimeMs + awake,
        interactive = interactive,
      )
      val candidate = detection.observe(signal, clock)?.takeIf { it.result == "Candidate" }
      candidate?.let(candidates::add)
      return present(foreground, candidate != null)
    }

    private fun present(foreground: Int?, detected: Boolean = false): DashboardWakeDecision? {
      val gap = detection.dashboardSuspendObservedAt(clock)
      val allowImmediate = displayOn && optedIn
      val decision = presentation.observe(
        time, clock.interactive, foreground, detected, gap, allowImmediate, stageAllowed && optedIn,
      )
      val early = presentation.confirmFromFocus(clock, foreground, detection, allowImmediate)
        ?: return decision
      candidates.add(early)
      return presentation.observe(
        time, clock.interactive, foreground, true, gap, allowImmediate, stageAllowed && optedIn,
      )
    }
  }

  @Test fun ordinaryAppSwitchAndHomeDoNotPresent() {
    val trace = Trace()
    trace.observe(dashboard)
    trace.observe(null)
    assertNull(trace.presentation.home())
    assertNull(trace.observe(dashboard, WakeSignal.RESUME, awake = 30_000, suspend = 1))
    assertNull(trace.presentation.stagedWindow)
    assertNull(trace.presentation.nextCheck())
  }

  @Test fun latestOrcaTraceStagesBeforeSleepAndOffersAtFocusWithoutScreenOn() {
    val trace = Trace()
    trace.observe(dashboard)
    trace.observe(null, interactive = false) // Pre-suspend lifecycle sample; no SCREEN_OFF.
    assertEquals(dashboard, trace.presentation.stagedWindow)

    trace.observe(null, suspend = 76_350) // Activity started.
    val activityStartedAt = trace.time
    assertEquals(dashboard, trace.presentation.stagedWindow)
    trace.observe(null, WakeSignal.RESUME, awake = 500)
    val offer = checkNotNull(trace.observe(dashboard, awake = 892))
    val wake = checkNotNull(offer.offer)
    assertEquals(1_392L, wake.id - activityStartedAt)
    assertEquals(wake.id, offer.focusedAt)
    assertEquals(dashboard, trace.presentation.stagedWindow)
    assertEquals(wake, trace.presentation.claim(wake.id, dashboard))
    assertNull(trace.presentation.claim(wake.id, dashboard))
    assertEquals(true, trace.presentation.presentationMounted(dashboard))
    assertNull(trace.presentation.stagedWindow)

    assertNull(trace.observe(dashboard, WakeSignal.SCREEN_OFF, awake = 100))
    assertNull(trace.observe(dashboard, WakeSignal.SCREEN_ON, awake = 1_997))
    assertEquals(3_489L, trace.time - activityStartedAt)
    assertEquals(1, trace.candidates.size)
  }

  @Test fun lateInteractiveScreenOffBeforeFocusAlsoProducesOneCandidate() {
    val trace = Trace()
    trace.observe(dashboard)
    trace.observe(null, interactive = false)
    trace.observe(null, WakeSignal.RESUME, suspend = 81_427)
    assertNull(trace.observe(null, WakeSignal.SCREEN_OFF, awake = 900))
    val wake = checkNotNull(trace.observe(dashboard, awake = 400)?.offer)
    trace.presentation.claim(wake.id, dashboard)
    trace.presentation.presentationMounted(dashboard)
    assertNull(trace.observe(dashboard, WakeSignal.SCREEN_ON, awake = 2_000))
    assertEquals(1, trace.candidates.size)
  }

  @Test fun oldDashboardTraceStillAcceptsARealScreenOffAndFocusBeforeScreenOn() {
    val trace = Trace()
    trace.observe(dashboard)
    trace.observe(null, WakeSignal.SCREEN_OFF, interactive = false)
    trace.observe(null, WakeSignal.RESUME, suspend = 76_350)
    assertNotNull(trace.observe(dashboard, awake = 100)?.offer)
    assertNull(trace.observe(dashboard, WakeSignal.SCREEN_ON, awake = 2_270))
    assertEquals(76_350L, trace.candidates.single().suspendedMs)
  }

  @Test fun dashboardScreenOnBeforeFocusOffersAtFocusWithWakeEvidence() {
    val trace = Trace()
    trace.observe(dashboard)
    trace.observe(null, WakeSignal.SCREEN_OFF, interactive = false)
    trace.observe(null, WakeSignal.RESUME, suspend = 81_427)
    assertNull(trace.observe(null, WakeSignal.SCREEN_ON))
    val wake = checkNotNull(trace.observe(dashboard)?.offer)
    assertNotNull(trace.presentation.claim(wake.id, dashboard))
    assertEquals(wake, trace.observe(null)?.cancel)
    assertNull(trace.presentation.stagedWindow)
    assertNull(trace.observe(dashboard, awake = 1_250))
  }

  @Test fun displayOffAtFocusReleasesStageAndFallsBackToScreenOn() {
    val trace = Trace()
    trace.observe(dashboard)
    trace.observe(null, interactive = false)
    trace.displayOn = false
    assertNull(trace.observe(dashboard, WakeSignal.RESUME, suspend = 76_350))
    assertNull(trace.presentation.stagedWindow)
    assertEquals(0, trace.candidates.size)
    trace.displayOn = true
    assertNotNull(trace.observe(dashboard, WakeSignal.SCREEN_ON, awake = 1_250)?.offer)
  }

  @Test fun mapsWithLateInteractiveScreenOffNeverCreatesPresentation() {
    val trace = Trace()
    trace.observe(dashboard)
    trace.observe(null) // Launcher leaves for Maps while interactive.
    trace.observe(null, interactive = false) // Native lifecycle callback while Maps owns the task.
    trace.observe(dashboard, WakeSignal.RESUME, awake = 60_000, suspend = 72_448)
    assertNull(trace.presentation.stagedWindow)
    assertEquals(0, trace.candidates.size)
    trace.observe(null) // Brief launcher appearance ends before Maps is restored.
    trace.observe(null, WakeSignal.SCREEN_OFF) // Delivered late and interactive.
    assertEquals(
      "No focused, uncovered dashboard witnessed before sleep",
      trace.observe(null, WakeSignal.SCREEN_ON, awake = 4_000)?.reason,
    )
    assertNull(trace.presentation.home())
    assertNull(trace.observe(dashboard, WakeSignal.RESUME, awake = 15_000))
    assertNull(trace.presentation.nextCheck())
  }

  @Test fun coveredDashboardCannotStageOrPresent() {
    val trace = Trace()
    trace.observe(dashboard)
    trace.presentation.covered(dashboard)
    trace.observe(null, WakeSignal.SCREEN_OFF, interactive = false)
    assertNull(trace.presentation.stagedWindow)
    assertNull(trace.observe(dashboard, WakeSignal.RESUME, suspend = 76_350))
    assertEquals(0, trace.candidates.size)
  }

  @Test fun shortSleepReleasesStageOnFirstInteractiveCallbackWithoutPresenting() {
    val trace = Trace()
    trace.observe(dashboard)
    trace.observe(null, interactive = false)
    assertEquals(dashboard, trace.presentation.stagedWindow)
    trace.observe(null, suspend = WakeDetectionPolicy.MIN_SUSPEND_MS - 1)
    assertNull(trace.presentation.stagedWindow)
    assertNull(trace.observe(dashboard, WakeSignal.SCREEN_ON))
    assertEquals(0, trace.candidates.size)
  }

  @Test fun stageExpiresWithoutFocusAndLateBroadcastCannotPlay() {
    val trace = Trace()
    trace.observe(dashboard)
    trace.observe(null, interactive = false)
    trace.observe(null, WakeSignal.RESUME, suspend = 76_350)
    assertEquals(dashboard, trace.presentation.stagedWindow)
    assertEquals("Staged dashboard wake expired", trace.timer(null, awake = 3_000)?.reason)
    assertNull(trace.presentation.stagedWindow)
    assertEquals("Staged dashboard wake expired", trace.observe(dashboard, WakeSignal.SCREEN_ON)?.reason)
    assertNull(trace.presentation.nextCheck())
  }

  @Test fun homeAndDirectInputDiscardStageWithoutLateReplay() {
    for (home in listOf(false, true)) {
      val trace = Trace()
      trace.observe(dashboard)
      trace.observe(null, interactive = false)
      trace.observe(null, WakeSignal.RESUME, suspend = 76_350)
      assertEquals(dashboard, trace.presentation.stagedWindow)
      if (home) trace.presentation.home()
      else assertNotNull(trace.presentation.leaveStage(dashboard, "Touch")?.reason)
      assertNull(trace.presentation.stagedWindow)
      assertNull(trace.observe(dashboard)?.offer)
      assertNull(trace.observe(dashboard, WakeSignal.SCREEN_ON)?.offer)
    }
  }

  @Test fun optedOutDashboardNeverStagesOrOffersEarly() {
    val trace = Trace()
    trace.optedIn = false
    trace.observe(dashboard)
    trace.observe(null, interactive = false)
    assertNull(trace.presentation.stagedWindow)
    assertNull(trace.observe(dashboard, WakeSignal.RESUME, suspend = 76_350))
    assertEquals(0, trace.candidates.size)
  }

  @Test fun lostFocusRevokesTheUnclaimedImmediateOffer() {
    val trace = Trace()
    trace.observe(dashboard)
    trace.observe(null, interactive = false)
    val wake = checkNotNull(trace.observe(dashboard, WakeSignal.RESUME, suspend = 76_350)?.offer)
    assertEquals(wake, trace.observe(null)?.cancel)
    assertNull(trace.presentation.stagedWindow)
    assertNull(trace.presentation.claim(wake.id, dashboard))
    assertNull(trace.observe(dashboard, WakeSignal.SCREEN_ON)?.offer)
  }

  @Test fun unknownInteractiveStateReleasesStageWithoutAnOffer() {
    val trace = Trace()
    trace.observe(dashboard)
    trace.observe(null, interactive = false)
    assertEquals(dashboard, trace.presentation.stagedWindow)
    assertNull(trace.observe(null, interactive = null))
    assertNull(trace.presentation.stagedWindow)
    val decision = trace.observe(dashboard, WakeSignal.SCREEN_ON, suspend = 76_350)
    assertEquals("Android interactive state unavailable", decision?.reason)
    assertNull(decision?.offer)
  }

  @Test fun expiredOfferCannotBeClaimed() {
    val trace = Trace()
    trace.observe(dashboard)
    trace.observe(null, interactive = false)
    val wake = checkNotNull(trace.observe(dashboard, WakeSignal.RESUME, suspend = 76_350)?.offer)
    assertEquals(wake, trace.timer(dashboard, awake = 3_000)?.cancel)
    assertNull(trace.presentation.stagedWindow)
    assertNull(trace.presentation.claim(wake.id, dashboard))
  }
}
