package com.tonsudrive

/** Position quality is independent of the quality of the Doppler speed measurement. */
internal data class DrivingFix(
  val horizontalAccuracyM: Float,
  val courseDegrees: Float?,
  val altitudeM: Double?,
  val verticalAccuracyM: Float?,
  val courseAccuracyUnknown: Boolean = false,
) {
  data class Assessment(
    val fix: DrivingFix?,
    val courseReason: String,
    val elevationReason: String,
  ) {
    companion object {
      fun unavailable(reason: String) = Assessment(null, reason, reason)
    }
  }

  companion object {
    private const val MAX_POSITION_ERROR_M = 100f
    private const val MAX_COURSE_ERROR_DEGREES = 15f
    private const val MIN_COURSE_SPEED_MPS = 2.5f
    private const val MAX_VERTICAL_ERROR_M = 20f

    fun assess(
      horizontalAccuracyM: Float?,
      verifiedSpeedMps: Float?,
      speedAccuracyMps: Float?,
      bearingDegrees: Float?,
      bearingAccuracyDegrees: Float?,
      altitudeM: Double?,
      verticalAccuracyM: Float?,
    ): Assessment {
      val accuracy = horizontalAccuracyM?.takeIf { it > 0 && it <= MAX_POSITION_ERROR_M }
        ?: return Assessment.unavailable(if (horizontalAccuracyM == null)
          "Horizontal accuracy not reported" else "Invalid or poor horizontal accuracy")

      // When no speed accuracy is reported, require the same movement margin
      // as a fix at the worst permitted speed accuracy. This is a threshold, not an estimate.
      val speedMargin = speedAccuracyMps ?: GpsSpeedPolicy.MAX_SPEED_ERROR_MPS
      val courseIssue = when {
        bearingDegrees == null -> "Bearing not reported"
        bearingDegrees !in 0f..<360f || !bearingDegrees.isFinite() -> "Invalid bearing"
        bearingAccuracyDegrees != null && bearingAccuracyDegrees !in 0f..MAX_COURSE_ERROR_DEGREES ->
          "Invalid or poor bearing accuracy"
        accuracy > GpsSpeedPolicy.MAX_HORIZONTAL_ERROR_M -> "Horizontal accuracy exceeds course limit"
        verifiedSpeedMps == null || !verifiedSpeedMps.isFinite() -> "Validated GPS speed required"
        speedMargin !in 0f..GpsSpeedPolicy.MAX_SPEED_ERROR_MPS ||
          verifiedSpeedMps - speedMargin < MIN_COURSE_SPEED_MPS -> "Insufficient movement"
        else -> null
      }
      val elevationIssue = when {
        altitudeM == null -> "Altitude not reported"
        !altitudeM.isFinite() -> "Invalid altitude"
        verticalAccuracyM != null && (verticalAccuracyM <= 0f || verticalAccuracyM > MAX_VERTICAL_ERROR_M ||
          !verticalAccuracyM.isFinite()) -> "Invalid or poor vertical accuracy"
        verticalAccuracyM == null && accuracy > GpsSpeedPolicy.MAX_HORIZONTAL_ERROR_M ->
          "Stronger position fix required without vertical accuracy"
        else -> null
      }
      val course = bearingDegrees.takeIf { courseIssue == null }
      val altitude = altitudeM.takeIf { elevationIssue == null }
      return Assessment(
        DrivingFix(accuracy, course, altitude, verticalAccuracyM.takeIf { altitude != null },
          courseAccuracyUnknown = course != null && bearingAccuracyDegrees == null),
        courseIssue ?: if (bearingAccuracyDegrees == null) "Accepted: bearing accuracy unknown"
          else if (speedAccuracyMps == null) "Accepted: speed accuracy unknown" else "Accepted",
        elevationIssue ?: if (verticalAccuracyM == null) "Accepted: vertical accuracy unknown" else "Accepted",
      )
    }
  }
}
