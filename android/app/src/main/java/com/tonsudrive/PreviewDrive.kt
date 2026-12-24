package com.tonsudrive

import android.os.SystemClock
import kotlin.math.sin
import com.tonsudrive.trip.TripRecord

// Run the launch once before entering the repeating cruise and traffic-stop cycle.
internal class PreviewDrive private constructor(private val startedAt: Long, private var uptime: Long) {
  private var pausedAt: Long? = null

  class Sample {
    var kmh = 0f
      private set
    var distance = 0.0
      private set

    fun update(elapsedMs: Long) {
      val elapsed = elapsedMs.coerceAtLeast(0L) / 1000.0
      if (elapsed < launch.end) {
        sampleLeg(launch, elapsed, 0.0)
        return
      }

      val cruising = elapsed - launch.end
      val time = cruising % cycleSeconds
      var index = 0
      while (index < legs.lastIndex && time >= legs[index].end) index++
      val previousDistance = launch.endDistance + (cruising - time) / cycleSeconds * cycleDistance
      sampleLeg(legs[index], time, previousDistance)
    }

    fun drivingFix(): DrivingFix {
      val meters = distance / 3.6
      // Distance-based bends and hills hold still through the traffic stop.
      val course = 350 + 32 * sin(meters / 170) + 16 * sin(meters / 460)
      return DrivingFix(
        horizontalAccuracyM = 6f,
        courseDegrees = if (kmh >= 9) ((course + 360) % 360).toFloat() else null,
        altitudeM = 115 + 14 * sin(meters / 270) + 7 * sin(meters / 95),
        verticalAccuracyM = 5f,
      )
    }

    private fun sampleLeg(leg: Leg, time: Double, previousDistance: Double) {
      val t = ((time - leg.start) / leg.seconds).coerceIn(0.0, 1.0)
      val t2 = t * t
      val delta = leg.to - leg.from
      kmh = (leg.from + delta * t2 * (3 - 2 * t)).toFloat()
      // Integrate the same easing used by the gauge so lane markings move
      // continuously and remain still during the zero-speed hold.
      val withinLeg = leg.seconds * (leg.from * t + delta * t2 * t * (1 - t / 2))
      distance = previousDistance + leg.distance + withinLeg
    }
  }

  fun sample(frameUptime: Long, into: Sample) = into.update((pausedAt ?: frameUptime) - uptime)

  fun setVisible(visible: Boolean) {
    val now = SystemClock.uptimeMillis()
    val pause = pausedAt
    if (visible && pause != null) {
      uptime += now - pause
      pausedAt = null
    } else if (!visible && pause == null) {
      pausedAt = now
    }
  }

  fun drivingFix() = Sample().also { sample(SystemClock.uptimeMillis(), it) }.drivingFix()

  fun trip(): Pair<TripRecord, Boolean> {
    val elapsedMs = ((pausedAt ?: SystemClock.uptimeMillis()) - uptime).coerceAtLeast(0)
    val elapsed = elapsedMs / 1000.0
    val cruising = (elapsed - launch.end).coerceAtLeast(0.0)
    val cycles = (cruising / cycleSeconds).toLong()
    val cycleTime = cruising % cycleSeconds
    val moving = launch.movingTime(elapsed) + cycles * cycleMoving + legs.sumOf { it.movingTime(cycleTime) }
    val maxSpeed = maxOf(launch.peak(elapsed), if (cycles > 0) cyclePeak else legs.maxOf { it.peak(cycleTime) })
    val sample = Sample().apply { update(elapsedMs) }
    val movingMs = (moving * 1_000).toLong().coerceIn(0, elapsedMs)
    return TripRecord(
      "preview", startedAt, elapsedMs = elapsedMs, movingMs = movingMs,
      stoppedMs = elapsedMs - movingMs, distanceMeters = sample.distance / 3.6, maxKmh = maxSpeed,
    ) to (sample.kmh < 3)
  }

  private data class Leg(val start: Double, val seconds: Double, val from: Double, val to: Double, val distance: Double) {
    val end = start + seconds
    val endDistance = distance + seconds * (from + to) / 2

    private fun speed(fraction: Double) = from + (to - from) * fraction * fraction * (3 - 2 * fraction)

    private val movingBoundary = if ((from >= 3) == (to >= 3)) 0.0 else {
      var low = 0.0
      var high = 1.0
      repeat(20) {
        val middle = (low + high) / 2
        if ((speed(middle) >= 3) == (from >= 3)) low = middle else high = middle
      }
      (low + high) * seconds / 2
    }

    fun movingTime(time: Double): Double {
      val duration = (time - start).coerceIn(0.0, seconds)
      return when {
        from >= 3 && to >= 3 -> duration
        from < 3 && to < 3 -> 0.0
        from >= 3 -> minOf(duration, movingBoundary)
        else -> (duration - movingBoundary).coerceAtLeast(0.0)
      }
    }

    fun peak(time: Double): Double =
      if (time < start) 0.0 else maxOf(from, speed(((time - start) / seconds).coerceIn(0.0, 1.0)))
  }

  companion object {
    // Leave 0 visible while the instrument draws itself, then ease onto the road.
    private val launch = Leg(0.8, 5.4, 0.0, 40.0, 0.0)
    private val waypoints = listOf(
      2.0 to 40.0, 5.0 to 53.0, 4.0 to 60.0, 4.0 to 65.0, 3.0 to 65.0,
      5.0 to 53.0, 5.0 to 28.0, 5.0 to 0.0, 3.0 to 0.0,
      7.0 to 40.0, 2.0 to 40.0,
    )
    private val legs = buildList {
      var time = 0.0
      var previous = 40.0
      var distance = 0.0
      for ((seconds, speed) in waypoints) {
        add(Leg(time, seconds, previous, speed, distance))
        time += seconds
        distance += seconds * (previous + speed) / 2
        previous = speed
      }
    }
    private val cycleSeconds = legs.last().end
    private val cycleDistance = legs.last().endDistance
    private val cycleMoving = legs.sumOf { it.movingTime(cycleSeconds) }
    private val cyclePeak = legs.maxOf { maxOf(it.from, it.to) }
    private var current: PreviewDrive? = null

    // Both native views resolve the same anchor on the UI thread. Subsequent
    // frames use the monotonic draw timestamp shared by the Android window.
    fun forStart(startedAt: Long): PreviewDrive =
      current?.takeIf { it.startedAt == startedAt } ?: PreviewDrive(
        startedAt,
        SystemClock.uptimeMillis() - (System.currentTimeMillis() - startedAt),
      ).also { current = it }
  }
}
