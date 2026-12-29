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
  ) = DrivingFix.assess(horizontal, speed, speedError, bearing, bearingError, altitude, vertical).fix

  @Test fun validatesEachFieldIndependently() {
    assertEquals(DrivingFix(8f, 359f, 102.5, 7f), fix())
    assertEquals(DrivingFix(65f, null, 102.5, 7f), fix(horizontal = 65f, speed = null))
    assertEquals(DrivingFix(8f, 0f, 102.5, null), fix(bearing = 0f, vertical = null))
    assertEquals(DrivingFix(8f, 359f, -15.0, 7f), fix(altitude = -15.0))
  }

  @Test fun suppressesCourseWithoutConfidentMovementAndBearing() {
    assertNull(fix(speed = 0f)?.courseDegrees)
    assertNull(fix(speed = 2.8f)?.courseDegrees)
    assertEquals(359f, fix(speedError = null)?.courseDegrees)
    assertNull(fix(speed = 3.49f, speedError = null)?.courseDegrees)
    assertNull(fix(bearing = null)?.courseDegrees)
    assertNull(fix(bearing = 360f)?.courseDegrees)
    assertEquals(0f, fix(bearing = 0f, bearingError = null)?.courseDegrees)
    assertTrue(fix(bearingError = null)?.courseAccuracyUnknown == true)
    assertNull(fix(bearing = Float.NaN)?.courseDegrees)
    assertNull(fix(bearingError = Float.NaN)?.courseDegrees)
    assertNull(fix(bearingError = -1f)?.courseDegrees)
    assertNull(fix(bearingError = 20f)?.courseDegrees)
  }

  @Test fun diagnosticsDistinguishMissingAccuracyFromPoorAccuracy() {
    val unknown = DrivingFix.assess(0.5f, 9.6f, null, 194.6f, null, 8.4, null)
    assertEquals(194.6f, unknown.fix?.courseDegrees)
    assertEquals(8.4, unknown.fix?.altitudeM)
    assertEquals("Accepted: bearing and speed accuracy unknown", unknown.courseReason)
    assertEquals("Accepted: vertical accuracy unknown", unknown.elevationReason)
    val poor = DrivingFix.assess(0.5f, 9.6f, null, 194.6f, 16f, 8.4, 21f)
    assertNull(poor.fix?.courseDegrees)
    assertNull(poor.fix?.altitudeM)
    val invalid = DrivingFix.assess(0.5f, 9.6f, null, 194.6f, Float.NaN, 8.4, null)
    assertNull(invalid.fix?.courseDegrees)
    assertEquals("Invalid bearing accuracy", invalid.courseReason)
    val unverified = DrivingFix.assess(0.5f, null, 2f, 194.6f, null, 8.4, null,
      speedRejection = "Speed accuracy exceeds limit")
    assertEquals("Movement unverified: Speed accuracy exceeds limit", unverified.courseReason)
    assertEquals(8.4, unverified.fix?.altitudeM)
    assertEquals("Bearing accuracy exceeds 15°", poor.courseReason)
    assertEquals("Invalid or poor vertical accuracy", poor.elevationReason)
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
    for (vertical in listOf(0f, 21f, Float.NaN, Float.POSITIVE_INFINITY)) {
      assertNull(fix(vertical = vertical)?.altitudeM)
    }
    assertNull(fix(altitude = Double.NaN)?.altitudeM)
    assertNull(fix(altitude = Double.POSITIVE_INFINITY, vertical = null)?.altitudeM)
    assertNull(fix(horizontal = 26f, vertical = null)?.altitudeM)
    assertEquals(0.0, fix(altitude = 0.0, vertical = null)?.altitudeM)
    assertEquals(-15.0, fix(altitude = -15.0, vertical = null)?.altitudeM)
    assertNull(fix(altitude = null, vertical = null)?.altitudeM)
  }
}
