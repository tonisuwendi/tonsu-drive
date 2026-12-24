package com.tonsudrive.trip

import org.junit.Assert.*
import org.junit.Test

class TripEngineTest {
  private val wall = 1_700_000_000_000L

  private fun TripEngine.fix(at: Long, meters: Double, kmh: Double, accuracy: Double = 3.0) =
    accept(TripFix(at, 0.0, meters / 111_194.9266, accuracy, kmh), wall + at)

  @Test fun startsAtThreeAndMeasuresDistanceFromPositions() {
    val trip = TripEngine()
    trip.fix(1_000, 0.0, 2.99)
    assertEquals(TripPhase.STANDBY, trip.phase)
    trip.fix(2_000, 0.0, 3.0)
    assertEquals(TripPhase.RECORDING, trip.phase)
    trip.fix(3_000, 10.0, 36.0)
    trip.fix(4_000, 21.0, 40.0)
    val record = trip.snapshot(4_000)!!
    assertEquals(wall + 2_000, record.startedAt)
    assertEquals(21.0, record.distanceMeters, 0.01)
    assertEquals(2_000L, record.movingMs)
    assertEquals(40.0, record.maxKmh, 0.01)
  }

  @Test fun stationarityDoesNotAddDistanceAndResumeKeepsTheSameTrip() {
    val trip = TripEngine()
    trip.fix(1_000, 0.0, 36.0)
    val id = trip.active!!.id
    trip.fix(2_000, 10.0, 36.0)
    trip.fix(3_000, 11.0, 0.0)
    trip.fix(4_000, 13.0, 0.0)
    trip.fix(5_000, 10.0, 0.0)
    assertEquals(TripPhase.STOPPED, trip.phase)
    assertTrue(trip.isParked(5_000))
    trip.fix(6_000, 12.0, 36.0)
    trip.fix(7_000, 22.0, 36.0)
    val record = trip.snapshot(7_000)!!
    assertEquals(id, record.id)
    assertEquals(20.0, record.distanceMeters, 0.01)
    assertEquals(2_000L, record.stoppedMs)
    assertEquals(2_000L, record.movingMs)
    assertEquals(2_000L, record.elapsedMs - record.movingMs - record.stoppedMs)
    assertEquals(TripPhase.RECORDING, trip.phase)
    assertNull(trip.finishParked(7_000, wall + 7_000))
  }

  @Test fun onlyContinuousStationaryEvidenceCompletesARecording() {
    for (minutes in listOf(15, 30, 60)) {
      val trip = TripEngine().apply { completionMs = minutes * 60_000L }
      trip.fix(1_000, 0.0, 20.0)
      for (at in 2_000L until 901_000L step 1_000) assertNull(trip.fix(at, 0.0, 0.0))
      trip.interrupt()
      assertFalse(trip.isParked(901_000))
      val recovered = 1_005_000L
      for (at in recovered until recovered + trip.completionMs step 1_000) {
        assertNull(trip.fix(at, 20.0, 0.0))
      }
      val end = recovered + trip.completionMs
      val finished = trip.fix(end, 20.0, 0.0)!!
      assertEquals(wall + recovered, finished.endedAt)
      assertEquals(recovered - 1_000, finished.elapsedMs)
      assertEquals(898_000L, finished.stoppedMs)
      assertTrue(finished.positionGaps)
      assertEquals(TripPhase.COMPLETED, trip.phase)
      assertNull(trip.finishParked(end, wall + end))
      assertNull(trip.fix(end + 1_000, 20.0, 0.0))
    }
  }

  @Test fun rejectsJumpsStaleDuplicatesAndInaccurateFixes() {
    val trip = TripEngine()
    trip.fix(1_000, 0.0, 36.0)
    trip.fix(2_000, 10.0, 36.0)
    trip.fix(2_000, 15.0, 99.0)
    trip.fix(3_000, 500.0, 100.0)
    assertEquals(TripMotion.UNKNOWN, trip.motion)
    trip.fix(4_000, 510.0, 36.0)
    trip.fix(7_000, 540.0, 36.0)
    trip.fix(8_000, 550.0, 36.0, accuracy = 26.0)
    trip.fix(9_000, 560.0, 36.0)
    trip.fix(10_000, 570.0, 36.0)
    val record = trip.snapshot(10_000)!!
    assertEquals(20.0, record.distanceMeters, 0.01)
    assertEquals(36.0, record.maxKmh, 0.01)
    assertEquals(2_000L, record.movingMs)
    assertTrue(record.positionGaps)
  }

  @Test fun restoresByIdWithoutBridgingAGapOrFinishingWithoutFreshEvidence() {
    val previous = TripRecord("persisted", wall, elapsedMs = 110_000, movingMs = 20_000, stoppedMs = 80_000, distanceMeters = 100.0)
    val trip = TripEngine().apply {
      restore(previous, 140_000, 30_000)
      automatic = false
    }
    assertNull(trip.finishParked(30_000, wall + 140_000))
    trip.fix(31_000, 2_000.0, 36.0)
    assertEquals(100.0, trip.active!!.distanceMeters, 0.0)
    trip.fix(32_000, 2_010.0, 36.0)
    trip.fix(33_000, 2_010.0, 0.0)
    trip.fix(34_000, 2_010.0, 0.0)
    trip.fix(35_000, 2_010.0, 0.0)
    val completed = trip.finishParked(35_000, wall + 145_000)!!
    assertEquals(previous.id, completed.id)
    assertEquals(145_000L, completed.elapsedMs)
    assertEquals(110.0, completed.distanceMeters, 0.01)
    assertEquals(21_000L, completed.movingMs)
    assertEquals(82_000L, completed.stoppedMs)
    trip.fix(36_000, 2_020.0, 36.0)
    assertNull(trip.active)
    assertEquals(completed, trip.completed)
  }

  @Test fun recoveryKeepsShortGapsAndClosesLongGapsAtTheLastObservation() {
    val saved = TripRecord(
      "persisted", wall, elapsedMs = 60_000, movingMs = 40_000, stoppedMs = 10_000,
      distanceMeters = 400.0, lastObservedAt = wall + 60_000,
    )
    val short = TripEngine().apply { restore(saved, 70_000, 20_000, 10_000) }
    assertNull(short.recoverIfExpired(20_000))
    short.fix(21_000, 800.0, 36.0)
    assertEquals(saved.id, short.active!!.id)
    assertEquals(71_000L, short.snapshot(21_000)!!.elapsedMs)
    assertEquals(400.0, short.active!!.distanceMeters, 0.0)

    val long = TripEngine().apply {
      completionMs = 900_000
      restore(saved, 1_060_000, 30_000, 1_000_000)
    }
    val recovered = long.recoverIfExpired(30_000)!!
    assertEquals(saved.copy(endedAt = saved.lastObservedAt, positionGaps = true, interrupted = true), recovered)
    assertNull(long.recoverIfExpired(31_000))
    long.fix(32_000, 800.0, 36.0)
    assertNotEquals(saved.id, long.active!!.id)
  }

  @Test fun creepingInterruptsStationaryConfirmationAndExpiredEvidenceCannotFinish() {
    val trip = TripEngine()
    trip.fix(1_000, 0.0, 20.0)
    trip.fix(2_000, 0.0, 0.0)
    trip.fix(3_000, 0.0, 0.0)
    trip.fix(4_000, 0.0, 0.0)
    assertTrue(trip.isParked(4_000))
    assertFalse(trip.isParked(7_000))
    trip.fix(5_000, 0.0, 2.0)
    trip.fix(6_000, 0.0, 0.0)
    assertFalse(trip.isParked(6_000))
  }
}
