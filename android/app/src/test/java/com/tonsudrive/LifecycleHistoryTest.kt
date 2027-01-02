package com.tonsudrive

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class LifecycleHistoryTest {
  private val initial = LifecycleObservation("first", 42, 600_000, 10_000, 9_000, true)

  @Test fun boundsAndKeepsCaptureOrderAcrossRestoreAndWallClockChanges() {
    val history = LifecycleHistory()
    repeat(LifecycleHistory.LIMIT + 5) { index ->
      history.append(LifecycleEvent(
        "event $index",
        initial.copy(wallMs = initial.wallMs - index, elapsedMs = initial.elapsedMs + index),
      ))
    }
    val restored = LifecycleHistory(history.snapshot())
    val restart = LifecycleEvent("Process initialized", initial.copy(session = "second"))
    restored.append(restart)
    assertEquals(LifecycleHistory.LIMIT, restored.snapshot().size)
    assertEquals("event 6", restored.snapshot().first().name)
    assertEquals(restart, restored.snapshot().last())
    restored.clear()
    assertEquals(emptyList<LifecycleEvent>(), restored.snapshot())
  }

  @Test fun estimatesSuspendFromClockDeltasEvenIfWallClockChanges() {
    val next = initial.copy(wallMs = 500, elapsedMs = 70_000, uptimeMs = 11_000)
    assertEquals(LifecycleInterval(60_000, 58_000), next.since(initial))
    assertEquals(LifecycleInterval(60_000, 58_000), next.copy(session = "second").since(initial))
  }

  @Test fun declinesIntervalsAcrossRebootsUnknownBootsAndRegressingClocks() {
    val next = initial.copy(session = "second", elapsedMs = 20_000, uptimeMs = 10_000)
    assertNull(next.copy(bootCount = 43).since(initial))
    assertNull(next.copy(bootCount = null).since(initial))
    assertNull(next.since(initial.copy(bootCount = null)))
    assertNull(next.copy(uptimeMs = 500).since(initial))
    assertNull(next.copy(elapsedMs = 500).since(initial))
    assertNull(next.since(null))
  }

  @Test fun sameProcessSupportsMissingBootCountAndClampsSamplingSkew() {
    val previous = initial.copy(bootCount = null)
    val next = previous.copy(elapsedMs = 10_001, uptimeMs = 9_002)
    assertEquals(LifecycleInterval(1, 0), next.since(previous))
  }
}
