package com.tonsudrive.trip

import java.util.UUID
import kotlin.math.*

internal data class TripRecord(
  val id: String,
  val startedAt: Long,
  val endedAt: Long? = null,
  val elapsedMs: Long = 0,
  val movingMs: Long = 0,
  val stoppedMs: Long = 0,
  val distanceMeters: Double = 0.0,
  val maxKmh: Double = 0.0,
  val positionGaps: Boolean = false,
  val lastObservedAt: Long? = null,
  val interrupted: Boolean = false,
)

internal data class TripFix(
  val time: Long,
  val latitude: Double,
  val longitude: Double,
  val accuracy: Double,
  val kmh: Double,
) {
  val motion get() = when {
    kmh >= 3.0 -> TripMotion.MOVING
    kmh <= 1.0 -> TripMotion.STOPPED
    else -> TripMotion.UNKNOWN
  }

  fun distanceTo(other: TripFix): Double {
    val lat = Math.toRadians(other.latitude - latitude)
    val lon = Math.toRadians(other.longitude - longitude)
    val a = sin(lat / 2).pow(2) + cos(Math.toRadians(latitude)) *
      cos(Math.toRadians(other.latitude)) * sin(lon / 2).pow(2)
    return 12_742_000 * asin(sqrt(a.coerceIn(0.0, 1.0)))
  }
}

internal enum class TripMotion { UNKNOWN, MOVING, STOPPED }
internal enum class TripPhase { STANDBY, RECORDING, STOPPED, COMPLETED }

/** The GPS clock is monotonic. Wall times are used for display and reboot recovery. */
internal class TripEngine {
  var automatic = true
  var completionMs = 30 * 60_000L
  var active: TripRecord? = null
    private set
  var completed: TripRecord? = null
    private set
  private var elapsedOrigin = 0L
  private var previous: TripFix? = null
  private var anchor: TripFix? = null
  private var expectedMeters = 0.0
  private var stoppedSince: Long? = null
  var lastObservationTime: Long? = null
    private set

  val hasFix get() = previous != null
  val motion get() = previous?.motion ?: TripMotion.UNKNOWN
  val phase get() = when {
    active != null && motion == TripMotion.STOPPED -> TripPhase.STOPPED
    active != null -> TripPhase.RECORDING
    completed != null -> TripPhase.COMPLETED
    else -> TripPhase.STANDBY
  }

  fun isParked(now: Long): Boolean {
    val fix = previous ?: return false
    val since = stoppedSince ?: return false
    return fix.motion == TripMotion.STOPPED && fix.time - since >= 2_000 &&
      now - fix.time in 0 until MAX_GAP_MS
  }

  fun snapshot(now: Long): TripRecord? = active?.let {
    it.copy(elapsedMs = max(now - elapsedOrigin, it.movingMs + it.stoppedMs))
  }

  fun restore(record: TripRecord, elapsed: Long, now: Long, gap: Long = 0) {
    elapsedOrigin = now - max(elapsed, record.elapsedMs)
    active = record.copy(positionGaps = true)
    lastObservationTime = now - gap
    interrupt()
  }

  fun recoverIfExpired(now: Long): TripRecord? {
    val record = active ?: return null
    val observed = lastObservationTime ?: return null
    if (now - observed <= completionMs) return null
    interrupt()
    return finish(
      observed,
      record.lastObservedAt ?: record.startedAt + record.elapsedMs,
      interrupted = true,
    )
  }

  fun interrupt() {
    if (active != null && previous != null) active = active?.copy(positionGaps = true)
    previous = null
    stoppedSince = null
    resetDistance()
  }

  /** Returns a completion once, on the confirming fix. */
  fun accept(fix: TripFix, wallTime: Long): TripRecord? {
    if (!fix.latitude.isFinite() || fix.latitude !in -90.0..90.0 ||
      !fix.longitude.isFinite() || fix.longitude !in -180.0..180.0 ||
      !fix.accuracy.isFinite() || fix.accuracy !in 0.0..25.0 ||
      !fix.kmh.isFinite() || fix.kmh !in 0.0..300.0
    ) {
      interrupt()
      return null
    }
    var prior = previous
    if (prior != null) {
      val delta = fix.time - prior.time
      if (delta <= 0) return null
      if (delta >= MAX_GAP_MS) {
        interrupt()
        prior = null
      } else {
        val speedBudget = max(fix.kmh, prior.kmh) * delta / 3600.0
        val tolerance = (fix.accuracy + prior.accuracy).coerceIn(6.0, 25.0)
        if (prior.distanceTo(fix) > speedBudget * 1.5 + tolerance) {
          interrupt()
          return null
        }
      }
    }
    previous = fix
    if (fix.motion == TripMotion.STOPPED) {
      if (stoppedSince == null) stoppedSince = fix.time
    } else {
      stoppedSince = null
    }

    if (active == null) {
      if (automatic && fix.motion == TripMotion.MOVING) {
        active = TripRecord(UUID.randomUUID().toString(), wallTime, maxKmh = fix.kmh, lastObservedAt = wallTime)
        lastObservationTime = fix.time
        elapsedOrigin = fix.time
        completed = null
        resetDistance(fix)
      }
      return null
    }

    val record = checkNotNull(active)
    val duration = if (prior != null && prior.motion == fix.motion) fix.time - prior.time else 0L
    val segment = if (prior != null && prior.motion == TripMotion.MOVING && fix.motion == TripMotion.MOVING) {
      distance(prior, fix)
    } else {
      resetDistance(fix.takeIf { it.motion == TripMotion.MOVING })
      0.0
    }
    lastObservationTime = fix.time
    active = checkNotNull(active).copy(
      lastObservedAt = wallTime,
      movingMs = record.movingMs + if (fix.motion == TripMotion.MOVING) duration else 0,
      stoppedMs = record.stoppedMs + if (fix.motion == TripMotion.STOPPED) duration else 0,
      distanceMeters = record.distanceMeters + segment,
      maxKmh = max(record.maxKmh, fix.kmh),
    )
    val since = stoppedSince
    if (since == null || fix.time - since < completionMs) return null
    val confirmation = fix.time - since
    active = active?.let { it.copy(stoppedMs = it.stoppedMs - confirmation) }
    return finish(since, wallTime - confirmation)
  }

  private fun resetDistance(fix: TripFix? = null) {
    anchor = fix
    expectedMeters = 0.0
  }

  private fun distance(prior: TripFix, fix: TripFix): Double {
    val origin = anchor ?: prior
    if (origin.time == prior.time) anchor = origin
    expectedMeters += (prior.kmh + fix.kmh) * (fix.time - prior.time) / 7200.0
    val meters = origin.distanceTo(fix)
    val noise = (origin.accuracy + fix.accuracy).times(0.35).coerceIn(2.0, 12.0)
    if (meters < noise) {
      // Avoid spanning a long loop or prolonged wandering within the noise floor.
      if (fix.time - origin.time >= 10_000) resetDistance(fix)
      return 0.0
    }
    val plausible = meters <= expectedMeters * 1.5 + noise
    resetDistance(fix)
    if (!plausible) active = active?.copy(positionGaps = true)
    return if (plausible) meters else 0.0
  }

  fun finishParked(now: Long, wallTime: Long): TripRecord? =
    if (isParked(now)) finish(now, wallTime) else null

  private fun finish(now: Long, wallTime: Long, interrupted: Boolean = false): TripRecord? {
    val result = snapshot(now)?.let { it.copy(endedAt = max(it.startedAt, wallTime), interrupted = interrupted) } ?: return null
    active = null
    lastObservationTime = null
    resetDistance()
    completed = result
    return result
  }

  companion object {
    const val MAX_GAP_MS = 3_000L
  }
}
