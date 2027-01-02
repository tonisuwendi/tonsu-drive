package com.tonsudrive

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WakeDetectionPolicyTest {
  private val initial = LifecycleObservation("orca", 16, 0, 0, 0, true)

  private class Trace(initial: LifecycleObservation) {
    private val policy = WakeDetectionPolicy(initial)
    private val template = initial
    private var elapsed = initial.elapsedMs
    private var uptime = initial.uptimeMs
    val decisions = mutableListOf<WakeAssessment>()
    val candidates get() = decisions.filter { it.result == "Candidate" }

    fun step(
      signal: WakeSignal = WakeSignal.LIFECYCLE,
      awakeMs: Long = 10,
      suspendedMs: Long = 0,
      interactive: Boolean? = true,
    ): WakeAssessment? {
      elapsed += awakeMs + suspendedMs
      uptime += awakeMs
      return policy.observe(signal, template.copy(
        wallMs = elapsed, elapsedMs = elapsed, uptimeMs = uptime, interactive = interactive,
      ))?.also(decisions::add)
    }
  }

  @Test fun ordinaryAppSwitchHasNoWakeCandidate() {
    val trace = Trace(initial)
    trace.step() // Pause, focus loss, stop.
    trace.step()
    trace.step()
    trace.step(awakeMs = 30_000, suspendedMs = 1) // Start.
    assertEquals("No qualifying suspend gap", trace.step(WakeSignal.RESUME)?.reason)
    trace.step() // Focus gained.
    assertTrue(trace.candidates.isEmpty())
  }

  @Test fun dashboardResumePrecedingScreenOnBy2370msProducesOneCandidate() {
    val trace = Trace(initial)
    trace.step(WakeSignal.SCREEN_OFF, interactive = false)
    trace.step(interactive = false)
    assertEquals("Pending", trace.step(WakeSignal.RESUME, suspendedMs = 76_350)?.result)
    trace.step() // Focus arrival isn't required.
    assertEquals("Candidate", trace.step(WakeSignal.SCREEN_ON, awakeMs = 2_360)?.result)
    assertEquals("Deduplicated", trace.step(WakeSignal.SCREEN_ON)?.result)
    assertEquals(76_350L, trace.candidates.single().suspendedMs)
  }

  @Test fun repeatedDashboardWakeBeforeFocusIsAnIndependentCandidate() {
    val trace = Trace(initial)
    trace.step(WakeSignal.SCREEN_OFF, interactive = false)
    trace.step(WakeSignal.RESUME, suspendedMs = 76_350)
    trace.step(WakeSignal.SCREEN_ON, awakeMs = 2_370)
    trace.step(WakeSignal.SCREEN_OFF, awakeMs = 30_000, interactive = false)
    trace.step(WakeSignal.RESUME, suspendedMs = 81_427)
    assertEquals("Candidate", trace.step(WakeSignal.SCREEN_ON)?.result)
    trace.step() // Focus gained after screen-on.
    assertEquals(listOf(76_350L, 81_427L), trace.candidates.map { it.suspendedMs })
  }

  @Test fun mapsWakeAcceptsLateOffWhileInteractiveAndDoesNotWaitForHome() {
    val trace = Trace(initial)
    trace.step() // MainActivity stopped for Maps.
    trace.step(awakeMs = 90_000, suspendedMs = 72_448) // Brief MainActivity start.
    trace.step(WakeSignal.RESUME)
    trace.step() // Pause; Maps is restored by ORCA.
    assertEquals("Pending", trace.step(WakeSignal.SCREEN_OFF)?.result) // Already interactive.
    assertEquals("Candidate", trace.step(WakeSignal.SCREEN_ON, awakeMs = 4_000)?.result)
    trace.step(WakeSignal.RESUME, awakeMs = 45_000) // Manual Home.
    assertEquals(72_448L, trace.candidates.single().suspendedMs)
  }

  @Test fun reorderedBroadcastsCanConfirmAfterAnInteractiveSample() {
    val trace = Trace(initial)
    assertEquals(
      "Waiting for interactive state",
      trace.step(WakeSignal.SCREEN_ON, suspendedMs = 12_000, interactive = false)?.reason,
    )
    assertEquals("Candidate", trace.step(WakeSignal.RESUME)?.result)
    assertEquals("Deduplicated", trace.step(WakeSignal.SCREEN_OFF)?.result)
    assertEquals("Deduplicated", trace.step(WakeSignal.SCREEN_ON)?.result)
    assertEquals(1, trace.candidates.size)
  }

  @Test fun staleAndMissingPowerEvidenceCannotBeConsumedOnLaterHome() {
    val trace = Trace(initial)
    trace.step(WakeSignal.SCREEN_OFF, interactive = false)
    assertEquals(
      "Interactive state unavailable",
      trace.step(WakeSignal.SCREEN_ON, suspendedMs = 60_000, interactive = null)?.reason,
    )
    val expired = trace.step(WakeSignal.RESUME, awakeMs = WakeDetectionPolicy.CORRELATION_MS)
    assertEquals("Expired", expired?.result)
    assertEquals("Rejected", trace.step(WakeSignal.SCREEN_ON)?.result)
    assertTrue(trace.candidates.isEmpty())
  }

  @Test fun resumeAloneDoesNotConfirmEvenAfterSuspend() {
    val trace = Trace(initial)
    assertEquals("Pending", trace.step(WakeSignal.RESUME, suspendedMs = 45_000)?.result)
    assertEquals("Expired", trace.step(WakeSignal.RESUME, awakeMs = 30_000)?.result)
    assertTrue(trace.candidates.isEmpty())
  }

  @Test fun processRestartAndColdBootResetThePolicyWithoutCandidates() {
    for ((boot, reason) in listOf(
      16 to "Fresh process on the same OS boot",
      17 to "Fresh process on a different OS boot",
      null to "Fresh process; OS boot comparison unavailable",
    )) {
      val policy = WakeDetectionPolicy(initial)
      policy.observe(WakeSignal.RESUME, initial.copy(elapsedMs = 90_000, uptimeMs = 1))
      val next = initial.copy(session = "new-process", bootCount = boot)
      assertEquals(WakeAssessment("Baseline", reason), policy.observe(WakeSignal.SCREEN_ON, next))
      assertEquals("Rejected", policy.observe(WakeSignal.RESUME, next.copy(elapsedMs = 10, uptimeMs = 10))?.result)
      val fresh = WakeDetectionPolicy(next)
      assertNull(fresh.observe(WakeSignal.LIFECYCLE, next))
      assertEquals("Rejected", fresh.observe(WakeSignal.SCREEN_ON, next)?.result)
    }
  }
}
