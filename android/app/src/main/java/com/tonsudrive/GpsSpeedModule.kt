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
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.common.LifecycleState
import com.facebook.react.modules.core.DeviceEventManagerModule

/** Foreground-only GPS. All mutable state and LocationManager callbacks use the main looper. */
class GpsSpeedModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context), LifecycleEventListener, LocationListener {
  private val handler = Handler(Looper.getMainLooper())
  private val manager = context.getSystemService(LocationManager::class.java)
  private var requested = false
  private var resumed = context.lifecycleState == LifecycleState.RESUMED
  private var listening = false
  private var receiverRegistered = false
  private var lastSampleNanos = 0L
  private var newestSeenNanos = 0L
  private var state = "unavailable"
  private var destroyed = false
  private val providerChange = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) { reconcile() }
  }
  private val watchdog = object : Runnable {
    override fun run() {
      if (!requested || !resumed || destroyed) return
      reconcile()
      if (lastSampleNanos != 0L &&
        (SystemClock.elapsedRealtimeNanos() - lastSampleNanos) / 1e6 >= GpsSpeedPolicy.FRESH_MS
      ) emit("unavailable")
      handler.postDelayed(this, 1000L)
    }
  }

  init { context.addLifecycleEventListener(this) }
  override fun getName() = "GpsSpeed"
  @ReactMethod fun addListener(eventName: String) = Unit
  @ReactMethod fun removeListeners(count: Double) = Unit

  @ReactMethod fun start() { handler.post {
    if (destroyed) return@post
    detach()
    requested = true
    activate()
  } }
  @ReactMethod fun stop() { handler.post { requested = false; detach() } }

  private fun activate() {
    if (!requested || !resumed || destroyed) return
    if (!receiverRegistered) {
      val filter = IntentFilter(LocationManager.PROVIDERS_CHANGED_ACTION).apply {
        addAction(LocationManager.MODE_CHANGED_ACTION)
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        context.registerReceiver(providerChange, filter, Context.RECEIVER_NOT_EXPORTED)
      } else {
        context.registerReceiver(providerChange, filter)
      }
      receiverRegistered = true
    }
    reconcile()
    handler.removeCallbacks(watchdog)
    handler.postDelayed(watchdog, 1000L)
  }

  private fun reconcile() {
    if (!requested || !resumed || destroyed) return
    try {
      when {
        manager == null || !manager.allProviders.contains(LocationManager.GPS_PROVIDER) -> {
          removeUpdates(); emit("unavailable")
        }
        context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED -> {
          removeUpdates(); emit("permissionRequired")
        }
        !manager.isProviderEnabled(LocationManager.GPS_PROVIDER) -> {
          removeUpdates(); emit("disabled")
        }
        !listening -> {
          emit("waiting")
          // Zero distance is intentional: stationary speed must still be reported.
          manager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 0f, this, Looper.getMainLooper())
          listening = true
        }
      }
    } catch (_: SecurityException) {
      removeUpdates(); emit("permissionRequired")
    } catch (_: RuntimeException) {
      removeUpdates(); emit("unavailable")
    }
  }

  override fun onLocationChanged(location: Location) {
    if (!requested || !resumed || !listening || destroyed) return
    reconcile()
    if (!listening) return
    val stamp = location.elapsedRealtimeNanos
    // Ignore out-of-order delivery; it must not overwrite a newer fix.
    if (stamp <= newestSeenNanos) return
    val ageMs = (SystemClock.elapsedRealtimeNanos() - stamp) / 1e6
    // A broken future timestamp must not poison ordering for later valid samples.
    if (ageMs >= 0 && ageMs < GpsSpeedPolicy.FRESH_MS) newestSeenNanos = stamp
    val speedError = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && location.hasSpeedAccuracy()) {
      location.speedAccuracyMetersPerSecond
    } else null
    val valid = location.provider == LocationManager.GPS_PROVIDER && GpsSpeedPolicy.valid(
      ageMs, location.hasSpeed(), location.speed,
      if (location.hasAccuracy()) location.accuracy else null,
      speedError, Build.VERSION.SDK_INT >= Build.VERSION_CODES.O,
    )
    if (!valid) { emit("unavailable"); return }
    @Suppress("DEPRECATION")
    val mock = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) location.isMock else location.isFromMockProvider
    // The emulator's GNSS HAL does not always set Location.isMock.
    val simulated = mock || Build.HARDWARE in listOf("ranchu", "goldfish")
    // Test providers may be used in debug builds, but are never presented as real GPS.
    if (simulated && !BuildConfig.DEBUG) { emit("unavailable"); return }
    lastSampleNanos = stamp
    emit("available", location.speed.toDouble() * 3.6, simulated, GpsSpeedPolicy.FRESH_MS - ageMs)
  }

  private fun emit(next: String, kmh: Double? = null, simulated: Boolean = false, expiresInMs: Double = 0.0) {
    if (next == state && kmh == null) return
    state = next
    if (next != "available") lastSampleNanos = 0L
    val event = Arguments.createMap().apply {
      putString("status", next)
      if (kmh != null) putDouble("kmh", kmh)
      putBoolean("simulated", simulated)
      putDouble("expiresInMs", expiresInMs)
      putDouble("emittedAt", System.currentTimeMillis().toDouble())
    }
    if (context.hasActiveReactInstance()) {
      context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit("GpsSpeedChanged", event)
    }
  }

  private fun removeUpdates() {
    if (listening) {
      try { manager?.removeUpdates(this) } catch (_: RuntimeException) { /* permission revoked */ }
    }
    listening = false
    lastSampleNanos = 0L
    newestSeenNanos = 0L
  }
  private fun detach() {
    removeUpdates()
    handler.removeCallbacks(watchdog)
    if (receiverRegistered) { context.unregisterReceiver(providerChange); receiverRegistered = false }
    state = ""
  }
  override fun onProviderEnabled(provider: String) { reconcile() }
  override fun onProviderDisabled(provider: String) { reconcile() }
  @Suppress("OVERRIDE_DEPRECATION")
  override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit
  override fun onHostResume() { resumed = true; activate() }
  override fun onHostPause() { resumed = false; detach(); emit("unavailable") }
  override fun onHostDestroy() { resumed = false; detach() }
  override fun invalidate() {
    context.removeLifecycleEventListener(this)
    handler.post { destroyed = true; requested = false; detach() }
    super.invalidate()
  }
}
