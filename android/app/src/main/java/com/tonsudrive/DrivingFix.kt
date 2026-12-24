package com.tonsudrive

/** Position quality is independent of the quality of the Doppler speed measurement. */
internal data class DrivingFix(
  val horizontalAccuracyM: Float,
  val courseDegrees: Float?,
  val altitudeM: Double?,
  val verticalAccuracyM: Float?,
) {
  companion object {
    private const val MAX_POSITION_ERROR_M = 100f
    private const val MAX_COURSE_ERROR_DEGREES = 15f
    private const val MIN_COURSE_SPEED_MPS = 2.5f
    private const val MAX_VERTICAL_ERROR_M = 20f

    fun from(
      horizontalAccuracyM: Float?,
      verifiedSpeedMps: Float?,
      speedAccuracyMps: Float?,
      bearingDegrees: Float?,
      bearingAccuracyDegrees: Float?,
      altitudeM: Double?,
      verticalAccuracyM: Float?,
    ): DrivingFix? {
      val accuracy = horizontalAccuracyM?.takeIf { it > 0 && it <= MAX_POSITION_ERROR_M } ?: return null
      val course = bearingDegrees?.takeIf {
        it >= 0 && it < 360 &&
          bearingAccuracyDegrees != null && bearingAccuracyDegrees in 0f..MAX_COURSE_ERROR_DEGREES &&
          accuracy <= GpsSpeedPolicy.MAX_HORIZONTAL_ERROR_M &&
          verifiedSpeedMps != null && speedAccuracyMps != null &&
          verifiedSpeedMps - speedAccuracyMps >= MIN_COURSE_SPEED_MPS
      }
      val vertical = verticalAccuracyM?.takeIf { it > 0 && it <= MAX_VERTICAL_ERROR_M && altitudeM?.isFinite() == true }
      return DrivingFix(accuracy, course, altitudeM.takeIf { vertical != null }, vertical)
    }
  }
}
