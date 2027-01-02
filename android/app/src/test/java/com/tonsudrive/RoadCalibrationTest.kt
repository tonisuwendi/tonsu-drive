package com.tonsudrive

import com.facebook.react.bridge.JavaOnlyArray
import com.facebook.react.bridge.JavaOnlyMap
import org.junit.Assert.assertEquals
import org.junit.Test

class RoadCalibrationTest {
  private val left = RoadLane(-1.151f, 810f)
  private val right = RoadLane(1.179f, 810f)
  private val calibration = RoadCalibration(
    width = 1440f,
    height = 810f,
    vanishingPoint = RoadPoint(718.56f, 264.93f),
    lanes = listOf(left, right),
    occlusion = emptyList(),
    color = 0xB8C3D7,
  )

  @Test fun theLanePathsConvergeAtTheArtworkVanishingPoint() {
    assertEquals(718.56f, calibration.laneX(left, 0f), 0.001f)
    assertEquals(718.56f, calibration.laneX(right, 0f), 0.001f)
    assertEquals(373.26f, calibration.laneX(left, 300f), 0.001f)
    assertEquals(1072.26f, calibration.laneX(right, 300f), 0.001f)
  }

  @Test fun theNativeCalibrationReadsMotionRatesAndDefaultsMissingValues() {
    val map = JavaOnlyMap.of(
      "width", 1440.0,
      "height", 810.0,
      "vanishingPoint", JavaOnlyMap.of("x", 718.56, "y", 264.93),
      "lanes", JavaOnlyArray(),
      "occlusion", JavaOnlyArray(),
      "color", 0xB8C3D7,
    )
    val defaults = RoadCalibration.fromMap(map)
    assertEquals(1.0, defaults.motionMultiplier, 1e-9)
    assertEquals(3.0, defaults.maxMotionRate, 1e-9)

    map.putDouble("motionMultiplier", 1.75)
    map.putDouble("maxMotionRate", 3.5)
    val bmw = RoadCalibration.fromMap(map)
    assertEquals(1.75, bmw.motionMultiplier, 1e-9)
    assertEquals(3.5, bmw.maxMotionRate, 1e-9)
  }

  @Test fun theRoadUsesTheArtworkCoverScaleAtWideAndNarrowSizes() {
    assertEquals(1280f / 1440f, calibration.coverScale(1280, 720), 0.001f)
    assertEquals(720f / 810f, calibration.coverScale(640, 720), 0.001f)
    assertEquals(1600f / 1440f, calibration.coverScale(1600, 720), 0.001f)
  }
}
