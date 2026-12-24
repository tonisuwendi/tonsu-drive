package com.tonsudrive

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class DrivingFixTest {
  private fun fix(
    horizontal: Float? = 8f,
    speed: Float? = 12f,
    speedError: Float? = 0.5f,
    bearing: Float? = 359f,
    bearingError: Float? = 4f,
    altitude: Double? = 102.5,
    vertical: Float? = 7f,
  ) = DrivingFix.from(horizontal, speed, speedError, bearing, bearingError, altitude, vertical)

  @Test fun validatesEachFieldIndependently() {
    assertEquals(DrivingFix(8f, 359f, 102.5, 7f), fix())
    assertEquals(DrivingFix(65f, null, 102.5, 7f), fix(horizontal = 65f, speed = null))
    assertEquals(DrivingFix(8f, 0f, null, null), fix(bearing = 0f, vertical = null))
    assertEquals(DrivingFix(8f, 359f, -15.0, 7f), fix(altitude = -15.0))
  }

  @Test fun suppressesCourseWithoutConfidentMovementAndBearing() {
    assertNull(fix(speed = 0f)?.courseDegrees)
    assertNull(fix(speed = 2.8f)?.courseDegrees)
    assertNull(fix(speedError = null)?.courseDegrees)
    assertNull(fix(bearing = null)?.courseDegrees)
    assertNull(fix(bearing = 360f)?.courseDegrees)
    assertNull(fix(bearingError = null)?.courseDegrees)
    assertNull(fix(bearingError = 20f)?.courseDegrees)
  }

  @Test fun previewCourseSweepsThroughNorthAndPausesInTraffic() {
    val sample = PreviewDrive.Sample()
    val route = (0..44).map { second ->
      sample.update(second * 1000L)
      sample.drivingFix()
    }
    val bearings = route.mapNotNull { it.courseDegrees }
    assertTrue(bearings.zipWithNext().any { (before, after) -> before > 350 && after < 10 })
    assertTrue(route.mapNotNull { it.altitudeM }.distinct().size > 10)

    sample.update(40_000)
    val stopped = sample.drivingFix()
    sample.update(41_000)
    assertNull(stopped.courseDegrees)
    assertEquals(stopped, sample.drivingFix())
  }

  @Test fun suppressesImpreciseAndInvalidPositionData() {
    for (horizontal in listOf(null, 0f, 101f, Float.NaN, Float.POSITIVE_INFINITY)) {
      assertNull(fix(horizontal = horizontal))
    }
    for (vertical in listOf(null, 0f, 21f, Float.NaN, Float.POSITIVE_INFINITY)) {
      assertNull(fix(vertical = vertical)?.altitudeM)
    }
    assertNull(fix(altitude = Double.NaN)?.altitudeM)
  }
}
