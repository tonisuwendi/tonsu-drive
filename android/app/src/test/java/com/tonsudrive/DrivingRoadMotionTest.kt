package com.tonsudrive

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DrivingRoadMotionTest {
  @Test fun mapsRepresentativeSpeedsAndCapsHighSpeeds() {
    assertEquals(0.0, DrivingRoadMotion.speedToAnimationRate(null), 1e-6)
    assertEquals(0.0, DrivingRoadMotion.speedToAnimationRate(Double.NaN), 1e-6)
    assertEquals(0.0, DrivingRoadMotion.speedToAnimationRate(-10.0), 1e-6)
    assertEquals(0.0, DrivingRoadMotion.speedToAnimationRate(0.0), 1e-6)
    assertEquals(0.25, DrivingRoadMotion.speedToAnimationRate(10.0), 1e-6)
    assertEquals(0.5, DrivingRoadMotion.speedToAnimationRate(20.0), 1e-6)
    assertEquals(1.0, DrivingRoadMotion.speedToAnimationRate(40.0), 1e-6)
    assertEquals(2.0, DrivingRoadMotion.speedToAnimationRate(80.0), 1e-6)
    assertEquals(3.0, DrivingRoadMotion.speedToAnimationRate(120.0), 1e-6)
    assertEquals(3.0, DrivingRoadMotion.speedToAnimationRate(160.0), 1e-6)
  }

  @Test fun steadyTravelMatchesMappedRatesAcrossRepresentativeSpeeds() {
    fun measureTravelPerSecond(kmh: Double): Double {
      val motion = DrivingRoadMotion()
      motion.setTargetSpeedKmh(kmh)
      // Settle smoothing filter first.
      repeat(300) { motion.step(1.0 / 60.0) }
      var total = 0.0
      var previous = motion.phase
      repeat(60) {
        motion.step(1.0 / 60.0)
        var delta = motion.phase - previous
        if (delta < 0.0) delta += 1.0
        total += delta
        previous = motion.phase
      }
      return total
    }

    assertEquals(0.0, measureTravelPerSecond(0.0), 1e-6)
    assertEquals(0.25 / DrivingRoadMotion.BASE_CYCLE_SECONDS, measureTravelPerSecond(10.0), 0.005)
    assertEquals(0.50 / DrivingRoadMotion.BASE_CYCLE_SECONDS, measureTravelPerSecond(20.0), 0.005)
    assertEquals(1.00 / DrivingRoadMotion.BASE_CYCLE_SECONDS, measureTravelPerSecond(40.0), 0.005)
    assertEquals(2.00 / DrivingRoadMotion.BASE_CYCLE_SECONDS, measureTravelPerSecond(80.0), 0.005)
    assertEquals(3.00 / DrivingRoadMotion.BASE_CYCLE_SECONDS, measureTravelPerSecond(120.0), 0.005)
    assertEquals(3.00 / DrivingRoadMotion.BASE_CYCLE_SECONDS, measureTravelPerSecond(150.0), 0.005)
  }

  @Test fun bmwCalibrationReachesItsCapAndSettlesAtZeroWithoutChangingPhaseOnRetarget() {
    val motion = DrivingRoadMotion()
    motion.setTargetSpeedKmh(40.0, multiplier = 1.75, maxRate = 3.5)
    assertEquals(1.75, motion.targetRate, 1e-9)
    repeat(360) { motion.step(1.0 / 60.0) }
    assertEquals(1.75, motion.currentRate, 1e-9)

    val phaseBeforeAcceleration = motion.phase
    motion.setTargetSpeedKmh(80.0, multiplier = 1.75, maxRate = 3.5)
    assertEquals(3.5, motion.targetRate, 1e-9)
    assertEquals(phaseBeforeAcceleration, motion.phase, 1e-9)
    motion.step(1.0 / 60.0)
    assertTrue(motion.currentRate > 1.75 && motion.currentRate < 3.5)
    repeat(360) { motion.step(1.0 / 60.0) }
    assertEquals(3.5, motion.currentRate, 1e-9)
    motion.setTargetSpeedKmh(100.0, multiplier = 1.75, maxRate = 3.5)
    assertEquals(3.5, motion.targetRate, 1e-9)

    motion.setTargetSpeedKmh(0.0, multiplier = 1.75, maxRate = 3.5)
    assertEquals(0.0, motion.targetRate, 1e-9)
    motion.step(1.0 / 60.0)
    assertTrue(motion.currentRate > 0.0 && motion.currentRate < 3.5)
    repeat(180) { motion.step(1.0 / 60.0) }
    assertEquals(0.0, motion.currentRate, 1e-9)
    assertFalse(motion.needsNextFrame())
    val stoppedPhase = motion.phase
    motion.step(1.0 / 60.0)
    assertEquals(stoppedPhase, motion.phase, 1e-9)
  }

  @Test fun preservesContinuousPhaseAcrossSpeedChangesAndSmoothsAbruptJumps() {
    val motion = DrivingRoadMotion()
    motion.setTargetSpeedKmh(20.0)
    repeat(120) { motion.step(1.0 / 60.0) }
    val phaseBeforeJump = motion.phase
    val rateBeforeJump = motion.currentRate
    assertTrue(phaseBeforeJump > 0.0)
    assertEquals(0.5, rateBeforeJump, 0.02)

    // Abrupt jump to 120 km/h does not reset phase or snap rate immediately.
    motion.setTargetSpeedKmh(120.0)
    assertEquals(phaseBeforeJump, motion.phase, 1e-9)
    assertEquals(rateBeforeJump, motion.currentRate, 1e-9)

    motion.step(1.0 / 60.0)
    assertTrue(motion.currentRate > rateBeforeJump)
    assertTrue(motion.currentRate < 0.7)
    var stepDelta = motion.phase - phaseBeforeJump
    if (stepDelta < 0.0) stepDelta += 1.0
    assertTrue(stepDelta > 0.0 && stepDelta < 0.02)
  }

  @Test fun smoothlyStopsOnZeroOrStaleGpsAndStopsRequestingFrames() {
    val motion = DrivingRoadMotion()
    motion.setTargetSpeedKmh(80.0)
    repeat(180) { motion.step(1.0 / 60.0) }
    assertEquals(2.0, motion.currentRate, 0.02)

    // Stale / unavailable GPS sets target to null.
    motion.setTargetSpeedKmh(null)
    assertTrue(motion.needsNextFrame())

    // Decelerates monotonically without instant snap.
    var previousRate = motion.currentRate
    repeat(20) {
      motion.step(1.0 / 60.0)
      assertTrue(motion.currentRate < previousRate)
      previousRate = motion.currentRate
    }
    assertTrue(motion.currentRate > 0.0)

    // Within ~2.5 seconds it settles to zero and stops requesting frames.
    repeat(180) { motion.step(1.0 / 60.0) }
    assertEquals(0.0, motion.currentRate, 1e-9)
    assertFalse(motion.needsNextFrame())

    // Phase stays frozen while stopped and resumes seamlessly on new movement.
    val stoppedPhase = motion.phase
    motion.step(1.0 / 60.0)
    assertEquals(stoppedPhase, motion.phase, 1e-9)

    motion.setTargetSpeedKmh(10.0)
    assertTrue(motion.needsNextFrame())
    motion.step(1.0 / 60.0)
    assertTrue(motion.currentRate > 0.0)
  }

  @Test fun clampsLongFrameGapsAndPreservesPhaseAcrossVisibilityPause() {
    val motion = DrivingRoadMotion()
    motion.setTargetSpeedKmh(40.0)
    motion.advance(1_000L)
    repeat(60) { index -> motion.advance(1_000L + (index + 1) * 16L) }
    val phaseBeforePause = motion.phase

    // Hide dashboard for 10 seconds, then resume.
    motion.pause()
    motion.advance(12_000L)
    assertEquals(phaseBeforePause, motion.phase, 1e-9)

    // Even an unpaused huge frame gap is clamped to MAX_FRAME_DT_MS.
    motion.advance(20_000L)
    var jump = motion.phase - phaseBeforePause
    if (jump < 0.0) jump += 1.0
    assertTrue(jump <= (DrivingRoadMotion.MAX_ANIMATION_RATE / DrivingRoadMotion.BASE_CYCLE_SECONDS) * 0.1 + 1e-6)
  }

  @Test fun freezeAndPauseStopImmediatelyWhenIdleOrReducedMotion() {
    val motion = DrivingRoadMotion()
    motion.setTargetSpeedKmh(60.0)
    repeat(120) { motion.step(1.0 / 60.0) }
    val frozenPhase = motion.phase

    motion.freeze()
    assertEquals(0.0, motion.currentRate, 1e-9)
    assertEquals(frozenPhase, motion.phase, 1e-9)

    // If GPS became unavailable while hidden, pause snaps rate to zero cleanly.
    motion.setTargetSpeedKmh(null)
    motion.pause()
    assertEquals(0.0, motion.currentRate, 1e-9)
    assertFalse(motion.needsNextFrame())
  }

  @Test fun dashboardOverrideControlsNativeAnimatorGate() {
    // Reduce Motion OFF, override OFF -> allowed
    assertTrue(DrivingRoadMotion.isAnimationAllowed(forceAnimations = false, reducedMotion = false, systemAnimatorsEnabled = true))
    // Reduce Motion ON (via AccessibilityInfo or animator scale 0), override OFF -> blocked
    assertFalse(DrivingRoadMotion.isAnimationAllowed(forceAnimations = false, reducedMotion = true, systemAnimatorsEnabled = true))
    assertFalse(DrivingRoadMotion.isAnimationAllowed(forceAnimations = false, reducedMotion = false, systemAnimatorsEnabled = false))
    assertFalse(DrivingRoadMotion.isAnimationAllowed(forceAnimations = false, reducedMotion = true, systemAnimatorsEnabled = false))
    // Reduce Motion ON (both gates), override ON -> allowed
    assertTrue(DrivingRoadMotion.isAnimationAllowed(forceAnimations = true, reducedMotion = true, systemAnimatorsEnabled = false))
    assertTrue(DrivingRoadMotion.isAnimationAllowed(forceAnimations = true, reducedMotion = true, systemAnimatorsEnabled = true))
    assertTrue(DrivingRoadMotion.isAnimationAllowed(forceAnimations = true, reducedMotion = false, systemAnimatorsEnabled = false))
  }
}
