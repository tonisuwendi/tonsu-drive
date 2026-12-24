package com.tonsudrive

/** No coordinates or wall-clock timestamps are needed to validate a speed. */
internal object GpsSpeedPolicy {
  const val FRESH_MS = 3000L
  const val MAX_HORIZONTAL_ERROR_M = 25f
  const val MAX_SPEED_ERROR_MPS = 1f

  fun valid(
    ageMs: Double,
    hasSpeed: Boolean,
    speedMps: Float,
    horizontalErrorM: Float?,
    speedErrorMps: Float?,
    requiresSpeedAccuracy: Boolean,
  ): Boolean = ageMs.isFinite() && ageMs >= 0 && ageMs < FRESH_MS &&
    hasSpeed && speedMps.isFinite() && speedMps >= 0 &&
    horizontalErrorM != null && horizontalErrorM.isFinite() &&
    horizontalErrorM >= 0 && horizontalErrorM <= MAX_HORIZONTAL_ERROR_M &&
    (!requiresSpeedAccuracy || (speedErrorMps != null && speedErrorMps.isFinite() &&
      speedErrorMps >= 0 && speedErrorMps <= MAX_SPEED_ERROR_MPS))
}
