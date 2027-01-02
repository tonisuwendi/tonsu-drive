package com.tonsudrive

import kotlin.math.abs
import kotlin.math.exp

/**
 * Speed-responsive road phase integrator with frame-rate-independent smoothing.
 *
 * Maps validated vehicle speed to a rate relative to the 2.3 s reference cycle
 * at 40 km/h, with an optional vehicle multiplier and cap.
 * Phase is preserved continuously across speed changes, pauses, and stops.
 */
internal class DrivingRoadMotion {
  var phase: Double = 0.0
    private set
  var currentRate: Double = 0.0
    private set
  var targetRate: Double = 0.0
    private set
  private var lastFrameMs: Long? = null

  fun setTargetSpeedKmh(
    kmh: Double?,
    multiplier: Double = DEFAULT_MOTION_MULTIPLIER,
    maxRate: Double = MAX_ANIMATION_RATE,
  ) {
    targetRate = speedToAnimationRate(kmh, multiplier, maxRate)
  }

  fun needsNextFrame(): Boolean = currentRate > 0.0 || targetRate > 0.0

  fun pause() {
    lastFrameMs = null
    if (targetRate == 0.0) {
      currentRate = 0.0
    }
  }

  fun freeze() {
    lastFrameMs = null
    currentRate = 0.0
  }

  fun resetMotion() {
    lastFrameMs = null
    targetRate = 0.0
    currentRate = 0.0
  }

  fun advance(frameTimeMs: Long): Double {
    val previousTime = lastFrameMs
    lastFrameMs = frameTimeMs
    if (previousTime == null) {
      // First frame after idle or resume establishes the clock without a phase jump.
      return phase
    }
    val dtSeconds = (frameTimeMs - previousTime).coerceIn(0L, MAX_FRAME_DT_MS) / 1000.0
    if (dtSeconds <= 0.0) return phase
    return step(dtSeconds)
  }

  fun step(dtSeconds: Double): Double {
    val dt = dtSeconds.coerceIn(0.0, MAX_FRAME_DT_SECONDS)
    if (dt <= 0.0) return phase
    val previousRate = currentRate
    val tau = if (targetRate == 0.0) DECEL_TO_STOP_TAU_SECONDS else SPEED_SMOOTHING_TAU_SECONDS
    val alpha = 1.0 - exp(-dt / tau)
    var nextRate = previousRate + (targetRate - previousRate) * alpha
    if (targetRate == 0.0 && nextRate < STOP_RATE_EPSILON) {
      nextRate = 0.0
    } else if (abs(targetRate - nextRate) < SETTLE_RATE_EPSILON) {
      nextRate = targetRate
    }
    currentRate = nextRate
    val averageRate = (previousRate + nextRate) * 0.5
    if (averageRate > 0.0) {
      phase = (phase + (averageRate / BASE_CYCLE_SECONDS) * dt) % 1.0
      if (phase < 0.0) phase += 1.0
    }
    if (!needsNextFrame()) {
      lastFrameMs = null
    }
    return phase
  }

  companion object {
    const val REFERENCE_SPEED_KMH = 40.0
    const val BASE_CYCLE_SECONDS = 2.3
    const val DEFAULT_MOTION_MULTIPLIER = 1.0
    const val MAX_ANIMATION_RATE = 3.0
    const val SPEED_SMOOTHING_TAU_SECONDS = 0.55
    const val DECEL_TO_STOP_TAU_SECONDS = 0.38
    const val STOP_RATE_EPSILON = 0.01
    const val SETTLE_RATE_EPSILON = 0.001
    const val MAX_FRAME_DT_MS = 100L
    const val MAX_FRAME_DT_SECONDS = 0.1

    fun speedToAnimationRate(
      kmh: Double?,
      multiplier: Double = DEFAULT_MOTION_MULTIPLIER,
      maxRate: Double = MAX_ANIMATION_RATE,
    ): Double {
      if (kmh == null || !kmh.isFinite() || kmh <= 0.0) return 0.0
      return (kmh / REFERENCE_SPEED_KMH * multiplier).coerceAtMost(maxRate)
    }

    fun isAnimationAllowed(
      forceAnimations: Boolean,
      reducedMotion: Boolean,
      systemAnimatorsEnabled: Boolean,
    ): Boolean = forceAnimations || (!reducedMotion && systemAnimatorsEnabled)
  }
}
