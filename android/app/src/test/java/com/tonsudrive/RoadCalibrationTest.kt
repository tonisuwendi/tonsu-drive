package com.tonsudrive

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

  @Test fun theRoadUsesTheArtworkCoverScaleAtWideAndNarrowSizes() {
    assertEquals(1280f / 1440f, calibration.coverScale(1280, 720), 0.001f)
    assertEquals(720f / 810f, calibration.coverScale(640, 720), 0.001f)
    assertEquals(1600f / 1440f, calibration.coverScale(1600, 720), 0.001f)
  }
}
