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
    assertFalse(state.shouldPrepare())

    state.setArtwork(ShowroomLoopRegistry.BMW_M4_F82)
    assertFalse(state.shouldPrepare())

    state.setActive(true)
    assertFalse(state.shouldPrepare())

    state.setVisible(true)
    assertFalse(state.shouldPrepare())

    state.setHasSurface(true)
    assertTrue(state.shouldPrepare())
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
    assertFalse(state.shouldPrepare())
  }

  @Test
  fun pausesOnHideDrivingOrSurfaceLossAndResumesSmoothly() {
    val state = newState()
    state.setArtwork(ShowroomLoopRegistry.BMW_M4_F82)
    state.setActive(true)
    state.setVisible(true)
    state.setHasSurface(true)
    assertTrue(state.shouldPrepare())

    val nightKey = state.currentKey()!!
    state.recordPosition(nightKey, 10_430L)
    state.setVisible(false)
    assertFalse(state.shouldPrepare())
    assertEquals(10_430L, state.savedPositionFor(nightKey))

    // Surface recreation while returning to foreground restores playback
    state.setHasSurface(false)
    state.setVisible(true)
    assertFalse(state.shouldPrepare())

    state.setHasSurface(true)
    assertTrue(state.shouldPrepare())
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
    assertFalse(state.shouldPrepare())
    assertEquals(0L, state.savedPositionFor(nightKey))

    // Switching to Day clears previous Night failure and allows Day playback
    state.setDaylight(true)
    assertTrue(state.shouldPrepare())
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

  @Test
  fun cinematicHandoffPreparesTheMatchingLoopAtFrameZeroAndWaitsToAdvance() {
    val state = newState()
    state.setArtwork(ShowroomLoopRegistry.BMW_M4_F82)
    state.setDaylight(true)
    state.setActive(true)
    state.setVisible(true)
    state.setHasSurface(true)
    val key = state.currentKey()!!
    state.recordPosition(key, 7_200L)

    state.setHandoffRun(4)
    assertTrue(state.shouldPrepare())
    assertFalse(state.shouldAdvance())
    assertEquals(0L, state.savedPositionFor(key))

    state.setVisible(false)
    assertFalse(state.shouldPrepare())
    state.setHandoffRun(0)
    state.setVisible(true)
    assertTrue(state.shouldAdvance())
    assertEquals(7_200L, state.savedPositionFor(key))
  }

  @Test
  fun startupRegistryAcceptsOnlyTheFourPackagedCinematics() {
    assertEquals(R.raw.bmw_startup_night_on, StartupVideoRegistry.resourceFor("bmw_startup_night_on"))
    assertEquals(R.raw.bmw_startup_night_off, StartupVideoRegistry.resourceFor("bmw_startup_night_off"))
    assertEquals(R.raw.bmw_startup_day_on, StartupVideoRegistry.resourceFor("bmw_startup_day_on"))
    assertEquals(R.raw.bmw_startup_day_off, StartupVideoRegistry.resourceFor("bmw_startup_day_off"))
    assertNull(StartupVideoRegistry.resourceFor("bmw_showroom_day_loop"))
    assertNull(StartupVideoRegistry.resourceFor("https://example.org/video.mp4"))
  }
}
