package com.tonsudrive

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ShowroomLoopPolicyTest {
  private fun newState() = ShowroomPlaybackState(
    loopDurationMs = 24_000L,
    hasAsset = { artwork, _ -> artwork == ShowroomLoopRegistry.BMW_M4_F82 },
  )

  @Test
  fun requiresArtworkActiveVisibleAndSurfaceToPlay() {
    val state = newState()
    assertFalse(state.shouldPlay())

    state.setArtwork(ShowroomLoopRegistry.BMW_M4_F82)
    assertFalse(state.shouldPlay())

    state.setActive(true)
    assertFalse(state.shouldPlay())

    state.setVisible(true)
    assertFalse(state.shouldPlay())

    state.setHasSurface(true)
    assertTrue(state.shouldPlay())
    assertEquals(ShowroomLoopKey("bmw-m4-f82", false), state.currentKey())
  }

  @Test
  fun nonBmwVehiclesStayStaticWithoutStartingPlayback() {
    val state = newState()
    state.setActive(true)
    state.setVisible(true)
    state.setHasSurface(true)
    state.setArtwork("toyota-rush")

    assertNull(state.currentKey())
    assertFalse(state.shouldPlay())
  }

  @Test
  fun pausesOnHideDrivingOrSurfaceLossAndResumesSmoothly() {
    val state = newState()
    state.setArtwork(ShowroomLoopRegistry.BMW_M4_F82)
    state.setActive(true)
    state.setVisible(true)
    state.setHasSurface(true)
    assertTrue(state.shouldPlay())

    val nightKey = state.currentKey()!!
    state.recordPosition(nightKey, 10_430L)
    state.setVisible(false)
    assertFalse(state.shouldPlay())
    assertEquals(10_430L, state.savedPositionFor(nightKey))

    // Surface recreation while returning to foreground restores playback
    state.setHasSurface(false)
    state.setVisible(true)
    assertFalse(state.shouldPlay())

    state.setHasSurface(true)
    assertTrue(state.shouldPlay())
    assertEquals(10_430L, state.savedPositionFor(nightKey))
  }

  @Test
  fun themeSwitchPreservesIndependentPositionsAndClearsErrorFallback() {
    val state = newState()
    state.setArtwork(ShowroomLoopRegistry.BMW_M4_F82)
    state.setActive(true)
    state.setVisible(true)
    state.setHasSurface(true)

    val nightKey = state.currentKey()!!
    state.recordPosition(nightKey, 7_200L)
    state.markFailed(nightKey)
    assertFalse(state.shouldPlay())
    assertEquals(0L, state.savedPositionFor(nightKey))

    // Switching to Day clears previous Night failure and allows Day playback
    state.setDaylight(true)
    assertTrue(state.shouldPlay())
    val dayKey = state.currentKey()!!
    assertEquals(ShowroomLoopKey("bmw-m4-f82", true), dayKey)
    state.recordPosition(dayKey, 28_500L)
    assertEquals(4_500L, state.savedPositionFor(dayKey))
  }

  @Test
  fun repeatedIdenticalPropUpdatesDoNotTriggerStateChanges() {
    val state = newState()
    assertTrue(state.setArtwork(ShowroomLoopRegistry.BMW_M4_F82))
    assertFalse(state.setArtwork(ShowroomLoopRegistry.BMW_M4_F82))
    assertFalse(state.setDaylight(false))
    assertTrue(state.setActive(true))
    assertFalse(state.setActive(true))
  }
}
