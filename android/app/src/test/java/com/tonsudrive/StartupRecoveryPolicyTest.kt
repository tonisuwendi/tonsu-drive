package com.tonsudrive

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

class StartupRecoveryPolicyTest {
  private val run = StartupRun(windowId = 1, id = 7, video = true)

  @Test fun crankingResumesSameRunWithoutWaitingForFiveSecondSuspend() {
    val policy = armed()
    assertEquals("interrupted", policy.observe(1000, false, null, false)?.kind)
    assertNull(policy.observe(1350, false, null, false))
    assertNull(policy.observe(1600, true, null, true))
    assertNull(policy.observe(1640, true, 1, false))
    assertEquals("eligible", policy.observe(1670, true, 1, true)?.kind)
    assertNull(policy.observe(1680, true, 1, true)) // Late screen-on is not a second offer.
    assertEquals(run, policy.claim(1, 7, 1690, 1, true))
    assertNull(policy.claim(1, 7, 1691, 1, true))
    assertEquals("Recovery already used for this startup", policy.observe(1800, false, null, false)?.reason)
    assertNull(policy.observe(1900, true, 1, true))
  }

  @Test fun interactiveActivitySwitchCannotBeReclassifiedByLateScreenOff() {
    val policy = armed()
    assertEquals("Dashboard lost foreground while interactive", policy.observe(1000, true, null, true)?.reason)
    assertNull(policy.observe(1020, false, null, false))
    assertNull(policy.observe(1210, true, 1, true))
  }

  @Test fun interruptionExpiresEvenIfMainThreadDidNotRunDuringSleep() {
    val policy = armed()
    policy.observe(1000, false, null, false)
    val expiredAt = 1000 + StartupRecoveryPolicy.RECOVERY_MS
    assertNull(policy.claim(1, 7, expiredAt, 1, true))
    assertEquals("Recovery expired", policy.observe(expiredAt, true, 1, true)?.reason)
    assertFalse(policy.pending(1, 7))
  }

  @Test fun completedAndSkippedRunsLeaveNoRecovery() {
    val policy = armed()
    policy.finish(1, 7)
    assertNull(policy.observe(1000, false, null, false))
    assertNull(policy.observe(1200, true, 1, true))
    policy.arm(run.copy(id = 8, video = false), foreground = 1)
    policy.observe(2000, false, null, false)
    policy.finish(1, 8)
    assertNull(policy.observe(2200, true, 1, true))
  }

  @Test fun otherWindowCoverageAndHomeCannotConsumePendingPlayback() {
    val policy = armed()
    policy.observe(1000, false, null, false)
    assertNull(policy.claim(2, 7, 1100, 2, true))
    assertEquals("Another dashboard owns foreground", policy.observe(1200, true, 2, true)?.reason)
    assertNull(policy.observe(1280, true, 1, true))
    policy.arm(run.copy(id = 8), foreground = 1)
    policy.observe(2000, false, null, false)
    policy.reject("Home navigation")
    assertNull(policy.observe(2200, true, 1, true))
  }

  @Test fun losingFocusAfterAnOfferRevokesItBeforeClaim() {
    val policy = armed()
    policy.observe(1000, false, null, false)
    assertEquals("eligible", policy.observe(1200, true, 1, true)?.kind)
    assertEquals("Dashboard lost recovery focus", policy.observe(1220, true, null, true)?.reason)
    assertNull(policy.claim(1, 7, 1230, 1, true))
  }

  @Test fun anotherPowerDropAfterAnOfferCannotStartALaterContinuation() {
    val policy = armed()
    policy.observe(1000, false, null, false)
    policy.observe(1300, true, 1, true)
    val decision = policy.observe(1330, false, null, false)
    assertEquals("Power interrupted again before recovery", decision?.reason)
    assertEquals(true, decision?.suppressNewWake)
    assertNull(policy.observe(1700, true, 1, true))
  }

  @Test fun artworkTimelineCheckpointUsesUptimeAndExcludesSuspend() {
    val policy = StartupRecoveryPolicy()
    policy.arm(run.copy(video = false), foreground = 1, uptime = 500)
    val interruption = policy.observe(70_000, false, null, false, uptime = 1_450)
    assertEquals("interrupted", interruption?.kind)
    assertEquals(950L, interruption?.timelineLimitMs)
  }

  private fun armed() = StartupRecoveryPolicy().apply { arm(run, foreground = 1) }
}
