package com.tonsudrive

import android.os.SystemClock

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

  private data class Leg(val start: Double, val seconds: Double, val from: Double, val to: Double, val distance: Double) {
    val end = start + seconds
    val endDistance = distance + seconds * (from + to) / 2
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
