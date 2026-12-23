package com.tonsudrive

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class GpsSpeedPolicyTest {
  private fun valid(
    age: Double = 100.0, hasSpeed: Boolean = true, speed: Float = 10f,
    accuracy: Float? = 5f, speedAccuracy: Float? = 0.5f, modern: Boolean = true,
  ) = GpsSpeedPolicy.valid(age, hasSpeed, speed, accuracy, speedAccuracy, modern)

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
  @Test fun requiresHorizontalAndModernSpeedAccuracy() {
    for (error in listOf(null, -1f, 25.1f, Float.NaN, Float.POSITIVE_INFINITY)) assertFalse(valid(accuracy = error))
    for (error in listOf(null, -1f, 1.1f, Float.NaN, Float.POSITIVE_INFINITY)) assertFalse(valid(speedAccuracy = error))
    assertTrue(valid(accuracy = 25f, speedAccuracy = 1f))
    assertTrue(valid(speedAccuracy = null, modern = false))
  }
}
