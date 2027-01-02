package com.tonsudrive

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import com.tonsudrive.trip.TripEngine
import com.tonsudrive.trip.TripFix
import com.tonsudrive.trip.TripRecord
import com.tonsudrive.trip.TripStore
import com.tonsudrive.trip.toJson
import org.json.JSONArray
import org.json.JSONObject

internal data class GpsReading(
  val status: String,
  val kmh: Double? = null,
  val simulated: Boolean = false,
  val stamp: Long = 0,
  val position: DrivingFix? = null,
  val positionStatus: String = status,
) {
  fun remainingMs() = GpsSpeedPolicy.FRESH_MS - (SystemClock.elapsedRealtimeNanos() - stamp) / 1e6
}

/** The activity and foreground service both use this main-thread location owner. */
internal class GpsPipeline private constructor(private val context: Context) : LocationListener {
  private val handler = Handler(Looper.getMainLooper())
  private val manager = context.getSystemService(LocationManager::class.java)
  private val store = TripStore(context)
  private val trip = TripEngine()
  private var observer: ((GpsReading) -> Unit)? = null
  var tripObserver: (() -> Unit)? = null
  private var listening = false
  private var watching = false
  private var acquisitionEndsAt = 0L
  private var newestSeenNanos = 0L
  private var reading = GpsReading("unavailable")
  private var updateCount = 0L
  private var lastUpdateAtNanos = 0L
  private var lastFixNanos = 0L
  private var lastHorizontalAccuracy: Float? = null
  private var lastHasSpeed = false
  private var lastRawSpeed: Float? = null
  private var lastSpeedAccuracy: Float? = null
  private var lastRejection: String? = null
  private var lastHasBearing = false
  private var lastHasAltitude = false
  private var lastBearingAccuracy: Float? = null
  private var lastVerticalAccuracy: Float? = null
  private var lastPosition = DrivingFix.Assessment.unavailable("No fix received")
  private var service: TripTrackingService? = null
  private var servicePending = false
  private var retryServiceAt = 0L
  private var checkpointAt = 0L
  private var lastCheckpoint: TripRecord? = null
  private var historyRevision = 0
  private var tripConfigured = false
  private val providerChange = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) { reconcile() }
  }
  private val watchdog = object : Runnable {
    override fun run() {
      if (!watching) return
      reconcile()
      if ((reading.kmh != null || reading.position != null) && reading.remainingMs() <= 0) {
        lastRejection = "Fix expired"
        unavailable("unavailable")
      } else if (reading.positionStatus == "waiting" && now() >= acquisitionEndsAt) {
        reading = reading.copy(positionStatus = "unavailable")
        observer?.invoke(reading)
      }
      recoverExpired(now())
      if (now() - checkpointAt >= CHECKPOINT_INTERVAL_MS) checkpoint()
      if (trip.active != null) tripObserver?.invoke()
      if (watching) handler.postDelayed(this, 1000)
    }
  }

  init {
    store.restore(now(), System.currentTimeMillis())?.let { (record, gap) ->
      trip.restore(record, record.elapsedMs + gap, now(), gap)
    }
  }

  fun attach(next: (GpsReading) -> Unit) {
    val entering = observer == null
    observer = next
    if (entering) {
      retryServiceAt = 0
      recoverExpired(now())
    }
    reconcile()
    next(reading.takeUnless { (it.kmh != null || it.position != null) && it.remainingMs() <= 0 } ?: GpsReading("unavailable"))
  }

  fun detach(current: (GpsReading) -> Unit) {
    if (observer !== current) return
    observer = null
    checkpoint()
    reconcile()
  }

  fun configure(automatic: Boolean, minutes: Int) {
    tripConfigured = true
    trip.automatic = automatic
    trip.completionMs = (if (minutes in listOf(15, 30, 60)) minutes else 30) * 60_000L
    recoverExpired(now())
    reconcile()
    tripObserver?.invoke()
  }

  private fun recoverExpired(time: Long) {
    if (tripConfigured) trip.recoverIfExpired(time)?.let(::saveCompletion)
  }

  fun snapshot(): String {
    val now = now()
    val usableFix = trip.hasFix && !reading.simulated && reading.remainingMs() > 0
    val gpsStatus = if (reading.status == "available" && !usableFix) "unavailable" else reading.status
    return JSONObject().apply {
      put("phase", trip.phase.name.lowercase())
      put("motion", trip.motion.name.lowercase())
      put("parked", trip.isParked(now))
      put("gps", gpsStatus)
      put("active", trip.snapshot(now)?.toJson())
      put("historyRevision", historyRevision)
    }.toString()
  }

  /** Read-only diagnostics from the same listener; no coordinates or history. */
  fun diagnostics(): String {
    val providerExists = try { manager?.allProviders?.contains(LocationManager.GPS_PROVIDER) == true }
      catch (_: RuntimeException) { false }
    val providerEnabled = try { providerExists && manager?.isProviderEnabled(LocationManager.GPS_PROVIDER) == true }
      catch (_: RuntimeException) { false }
    val ageMs = if (lastFixNanos > 0) (SystemClock.elapsedRealtimeNanos() - lastFixNanos) / 1e6 else null
    return JSONObject().apply {
      put("permission", if (precise()) "Precise granted" else "Precise required")
      put("provider", if (providerExists) LocationManager.GPS_PROVIDER else "Unavailable")
      put("providerEnabled", providerEnabled)
      put("receivingUpdates", listening && lastUpdateAtNanos > 0 &&
        (SystemClock.elapsedRealtimeNanos() - lastUpdateAtNanos) / 1e6 < GpsSpeedPolicy.FRESH_MS)
      put("updateCount", updateCount)
      put("lastFixAgeMs", ageMs ?: JSONObject.NULL)
      put("horizontalAccuracyM", lastHorizontalAccuracy?.takeIf { it.isFinite() } ?: JSONObject.NULL)
      put("hasSpeed", lastHasSpeed)
      put("rawSpeedMps", lastRawSpeed?.takeIf { it.isFinite() } ?: JSONObject.NULL)
      put("speedAccuracyMps", lastSpeedAccuracy?.takeIf { it.isFinite() } ?: JSONObject.NULL)
      put("validatedKmh", reading.kmh?.takeIf { reading.remainingMs() > 0 } ?: JSONObject.NULL)
      put("validationStatus", reading.status)
      put("rejectionReason", lastRejection ?: JSONObject.NULL)
      put("hasBearing", lastHasBearing)
      put("hasAltitude", lastHasAltitude)
      put("bearingAccuracy", accuracyAvailability(lastBearingAccuracy))
      put("verticalAccuracy", accuracyAvailability(lastVerticalAccuracy))
      val assessment = if (!listening && updateCount > 0) {
        DrivingFix.Assessment.unavailable("GPS stream unavailable")
      } else if (lastPosition.fix != null && (ageMs == null || ageMs >= GpsSpeedPolicy.FRESH_MS)) {
        DrivingFix.Assessment.unavailable("Fix expired")
      } else lastPosition
      put("courseValidation", assessment.courseReason)
      put("elevationValidation", assessment.elevationReason)
    }.toString()
  }

  private fun accuracyAvailability(value: Float?) = when {
    value == null -> "Not reported"
    !value.isFinite() -> "Invalid"
    else -> "Reported"
  }

  fun history() = JSONArray(store.history().map { it.toJson() }).toString()

  fun finish(): Boolean {
    if (!canUseLocation() || observer == null) return false
    val finished = trip.finishParked(now(), System.currentTimeMillis()) ?: return false
    saveCompletion(finished)
    return true
  }

  fun delete(id: String) {
    store.delete(id)
    historyChanged()
  }

  fun clear() {
    store.clear()
    historyChanged()
  }

  private fun historyChanged() {
    historyRevision++
    tripObserver?.invoke()
  }

  private fun saveCompletion(record: TripRecord) {
    store.complete(record)
    lastCheckpoint = null
    reconcile()
    historyChanged()
  }

  fun onServiceStarted(current: TripTrackingService) {
    servicePending = false
    service = current
    reconcile()
  }

  fun onServiceFailed() {
    servicePending = false
    retryServiceAt = now() + SERVICE_RETRY_MS
    reconcile()
  }

  fun onServiceDestroyed(current: TripTrackingService) {
    if (service !== current) return
    service = null
    checkpoint()
    retryServiceAt = now() + SERVICE_RETRY_MS
    reconcile()
  }

  private fun canUseLocation() = try {
    precise() && manager?.isProviderEnabled(LocationManager.GPS_PROVIDER) == true
  } catch (_: RuntimeException) { false }

  private fun precise() =
    context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED

  private fun reconcile() {
    val allowed = trip.active != null && canUseLocation()
    if (!allowed && service != null) {
      val current = service
      service = null
      checkpoint()
      current?.stopSelf()
    }
    if (observer != null && allowed && service == null && !servicePending && now() >= retryServiceAt) {
      val intent = Intent(context, TripTrackingService::class.java)
      try {
        servicePending = true
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent)
        else context.startService(intent)
      } catch (_: RuntimeException) {
        servicePending = false
        retryServiceAt = now() + SERVICE_RETRY_MS
      }
    }

    if (observer == null && service == null) {
      if (watching) {
        watching = false
        context.unregisterReceiver(providerChange)
        handler.removeCallbacks(watchdog)
      }
      removeUpdates()
      unavailable("unavailable")
      return
    }
    if (!watching) {
      val filter = IntentFilter(LocationManager.PROVIDERS_CHANGED_ACTION).apply {
        addAction(LocationManager.MODE_CHANGED_ACTION)
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        context.registerReceiver(providerChange, filter, Context.RECEIVER_NOT_EXPORTED)
      } else {
        context.registerReceiver(providerChange, filter)
      }
      watching = true
      handler.postDelayed(watchdog, 1000)
    }
    try {
      when {
        manager == null || !manager.allProviders.contains(LocationManager.GPS_PROVIDER) -> {
          removeUpdates(); unavailable("unavailable")
        }
        !precise() -> { removeUpdates(); unavailable("permissionRequired") }
        !manager.isProviderEnabled(LocationManager.GPS_PROVIDER) -> { removeUpdates(); unavailable("disabled") }
        !listening -> {
          acquisitionEndsAt = now() + ACQUISITION_TIMEOUT_MS
          unavailable("waiting")
          // Keep zero minimum distance so the receiver also reports stationary fixes.
          manager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 0f, this, Looper.getMainLooper())
          listening = true
        }
      }
    } catch (_: SecurityException) {
      removeUpdates(); unavailable("permissionRequired")
    } catch (_: RuntimeException) {
      removeUpdates(); unavailable("unavailable")
    }
  }

  override fun onLocationChanged(location: Location) {
    if (!listening) return
    if (!canUseLocation()) { reconcile(); return }
    val stamp = location.elapsedRealtimeNanos
    val ageMs = (SystemClock.elapsedRealtimeNanos() - stamp) / 1e6
    updateCount++
    lastUpdateAtNanos = SystemClock.elapsedRealtimeNanos()
    lastFixNanos = stamp
    lastHorizontalAccuracy = if (location.hasAccuracy()) location.accuracy else null
    lastHasSpeed = location.hasSpeed()
    lastRawSpeed = location.speed.takeIf { lastHasSpeed }
    lastSpeedAccuracy = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && location.hasSpeedAccuracy())
      location.speedAccuracyMetersPerSecond else null
    lastHasBearing = location.hasBearing()
    lastHasAltitude = location.hasAltitude()
    lastBearingAccuracy = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && location.hasBearingAccuracy())
      location.bearingAccuracyDegrees else null
    lastVerticalAccuracy = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && location.hasVerticalAccuracy())
      location.verticalAccuracyMeters else null
    if (stamp <= newestSeenNanos) {
      lastPosition = DrivingFix.Assessment.unavailable("Out-of-order fix")
      lastRejection = "Out-of-order fix"
      // A cached fix cannot replace newer speed data or confirm continued motion.
      if (ageMs >= GpsSpeedPolicy.FRESH_MS && trip.hasFix) {
        trip.interrupt()
        tripObserver?.invoke()
      }
      return
    }
    if (ageMs in 0.0..<GpsSpeedPolicy.FRESH_MS.toDouble()) newestSeenNanos = stamp
    val speedError = lastSpeedAccuracy
    val rejection = if (location.provider != LocationManager.GPS_PROVIDER) "Unexpected provider" else GpsSpeedPolicy.rejection(
      ageMs, location.hasSpeed(), location.speed,
      lastHorizontalAccuracy, speedError,
    )
    if (rejection != null) lastRejection = rejection
    val valid = rejection == null
    @Suppress("DEPRECATION")
    val mock = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) location.isMock else location.isFromMockProvider
    val simulated = mock || Build.HARDWARE in listOf("ranchu", "goldfish")
    val positionRejection = when {
      simulated -> "Simulated fix"
      location.provider != LocationManager.GPS_PROVIDER -> "Unexpected provider"
      ageMs !in 0.0..<GpsSpeedPolicy.FRESH_MS.toDouble() || !ageMs.isFinite() -> "Stale or invalid fix time"
      location.latitude !in -90.0..90.0 || location.longitude !in -180.0..180.0 -> "Invalid position"
      else -> null
    }
    lastPosition = if (positionRejection != null) DrivingFix.Assessment.unavailable(positionRejection)
    else DrivingFix.assess(
      lastHorizontalAccuracy,
      location.speed.takeIf { valid },
      speedError,
      location.bearing.takeIf { lastHasBearing },
      lastBearingAccuracy,
      location.altitude.takeIf { lastHasAltitude },
      lastVerticalAccuracy,
      speedRejection = rejection,
    )
    if (simulated && !BuildConfig.DEBUG) { lastRejection = "Simulated fix"; unavailable("unavailable"); return }
    val position = lastPosition.fix
    if (!valid) {
      unavailable("unavailable", position, stamp)
      return
    }
    val kmh = location.speed.toDouble() * 3.6
    if (!simulated) recoverExpired(stamp / 1_000_000)
    val wasActive = trip.active != null
    val previousMotion = trip.motion
    val hadFix = trip.hasFix
    val wasParked = trip.isParked(now())
    val gpsChanged = reading.status != "available" || reading.simulated != simulated
    val wallTime = System.currentTimeMillis()
    reading = GpsReading(
      "available", kmh, simulated, stamp, position,
      positionStatus = if (position == null) "unavailable" else "available",
    )
    observer?.invoke(reading)

    if (simulated) trip.interrupt()
    else if (tripConfigured) {
      val fix = TripFix(stamp / 1_000_000, location.latitude, location.longitude, location.accuracy.toDouble(), kmh)
      val complete = trip.accept(fix, wallTime - ageMs.toLong())
      if (complete != null) { saveCompletion(complete); return }
    }
    if (!wasActive && trip.active != null) {
      checkpoint()
      reconcile()
    }
    if (trip.active != null && previousMotion != trip.motion) checkpoint()
    if (wasActive != (trip.active != null) || previousMotion != trip.motion || hadFix != trip.hasFix ||
      wasParked != trip.isParked(now()) || gpsChanged
    ) tripObserver?.invoke()
  }

  private fun unavailable(status: String, position: DrivingFix? = null, stamp: Long = 0) {
    val changed = reading.status != status
    trip.interrupt()
    val next = GpsReading(
      status, stamp = if (position == null) 0 else stamp, position = position,
      positionStatus = if (position == null) status else "available",
    )
    if (reading != next) {
      reading = next
      observer?.invoke(reading)
    }
    if (changed) tripObserver?.invoke()
  }

  private fun removeUpdates() {
    if (!listening) return
    try { manager?.removeUpdates(this) } catch (_: RuntimeException) { /* permission revoked */ }
    listening = false
    // Keep the last seen timestamp across subscriptions to reject cached duplicates.
  }

  private fun checkpoint() {
    val record = trip.active ?: return
    if (record == lastCheckpoint) return
    val now = now()
    val observed = trip.lastObservationTime ?: return
    val active = trip.snapshot(observed) ?: return
    store.checkpoint(active, observed)
    lastCheckpoint = record
    checkpointAt = now
  }

  private fun now() = SystemClock.elapsedRealtime()
  override fun onProviderEnabled(provider: String) { reconcile() }
  override fun onProviderDisabled(provider: String) { reconcile() }
  @Suppress("OVERRIDE_DEPRECATION")
  override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit

  companion object {
    private const val ACQUISITION_TIMEOUT_MS = 20_000L
    private const val CHECKPOINT_INTERVAL_MS = 15_000L
    private const val SERVICE_RETRY_MS = 15_000L
    private var instance: GpsPipeline? = null
    // Diagnostics only. Reading this snapshot does not request a location fix.
    fun wakeGpsDetails(): String {
      val pipeline = instance
      val fix = pipeline?.reading
      val speed = fix?.kmh?.takeIf { fix.status == "available" && !fix.simulated && fix.remainingMs() > 0 }
      val stamp = fix?.stamp?.takeIf { speed != null } ?: pipeline?.lastFixNanos
      val age = stamp?.takeIf { it > 0 }?.let { (SystemClock.elapsedRealtimeNanos() - it) / 1_000_000 }
      return "GPS speed ${speed?.let { "$it km/h" } ?: "unavailable"} · Sample age ${age?.let { "$it ms" } ?: "unavailable"}"
    }

    fun get(context: Context) = instance ?: GpsPipeline(context.applicationContext).also { instance = it }
  }
}
