package com.tonsudrive

import org.junit.Assert.assertFalse
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class GpsSpeedPolicyTest {
  private fun valid(
    age: Double = 100.0, hasSpeed: Boolean = true, speed: Float = 10f,
    accuracy: Float? = 5f, speedAccuracy: Float? = 0.5f,
  ) = GpsSpeedPolicy.valid(age, hasSpeed, speed, accuracy, speedAccuracy)

  @Test fun acceptsMeasuredZeroAndSuddenSpeedChanges() {
    for (speed in listOf(0f, 2f, 45f, 3f, 0f)) assertTrue(valid(speed = speed))
  }
  @Test fun rejectsMissingNegativeAndNonfiniteSpeeds() {
    assertFalse(valid(hasSpeed = false))
    for (speed in listOf(-1f, Float.NaN, Float.POSITIVE_INFINITY)) assertFalse(valid(speed = speed))
  }
  @Test fun freshnessUsesMonotonicSampleAge() {
    assertTrue(valid(age = 2999.0))
    for (age in listOf(-1.0, 3000.0, 10000.0, Double.NaN)) assertFalse(valid(age = age))
  }
  @Test fun requiresHorizontalAndChecksReportedSpeedAccuracy() {
    for (error in listOf(null, -1f, 25.1f, Float.NaN, Float.POSITIVE_INFINITY)) assertFalse(valid(accuracy = error))
    for (error in listOf(-1f, 1.1f, Float.NaN, Float.POSITIVE_INFINITY)) assertFalse(valid(speedAccuracy = error))
    assertTrue(valid(accuracy = 25f, speedAccuracy = 1f))
    assertTrue(valid(speedAccuracy = null))
    assertTrue(valid(speed = 0f, speedAccuracy = null))
  }
  @Test fun explainsMissingMetadataAndRejectedFixes() {
    assertNull(GpsSpeedPolicy.rejection(100.0, true, 5f, 0.5f, null))
    assertEquals("Speed not reported", GpsSpeedPolicy.rejection(100.0, false, 0f, 0.5f, null))
    assertEquals("Speed accuracy exceeds limit", GpsSpeedPolicy.rejection(100.0, true, 5f, 0.5f, 1.1f))
    assertEquals("Stale or invalid fix time", GpsSpeedPolicy.rejection(3000.0, true, 5f, 0.5f, null))
  }
}
