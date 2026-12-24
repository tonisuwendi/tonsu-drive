package com.tonsudrive

import android.os.Handler
import android.os.Looper
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.common.LifecycleState
import com.facebook.react.modules.core.DeviceEventManagerModule

class GpsSpeedModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context), LifecycleEventListener {
  private val handler = Handler(Looper.getMainLooper())
  private var requested = false
  private var resumed = context.lifecycleState == LifecycleState.RESUMED
  private var destroyed = false
  private val observer: (GpsReading) -> Unit = { reading ->
    if (context.hasActiveReactInstance()) {
      val event = Arguments.createMap().apply {
        putString("status", reading.status)
        reading.kmh?.let { putDouble("kmh", it) }
        putBoolean("simulated", reading.simulated)
        putDouble("expiresInMs", if (reading.kmh == null) 0.0 else reading.remainingMs().coerceAtLeast(0.0))
        putDouble("emittedAt", System.currentTimeMillis().toDouble())
      }
      context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit("GpsSpeedChanged", event)
    }
  }

  init { context.addLifecycleEventListener(this) }
  override fun getName() = "GpsSpeed"
  @ReactMethod fun addListener(eventName: String) = Unit
  @ReactMethod fun removeListeners(count: Double) = Unit
  @ReactMethod fun start() { handler.post { requested = true; reconcile() } }
  @ReactMethod fun stop() { handler.post { requested = false; reconcile() } }

  private fun reconcile() {
    val pipeline = GpsPipeline.get(context)
    if (!destroyed && requested && resumed) pipeline.attach(observer)
    else pipeline.detach(observer)
  }

  override fun onHostResume() { resumed = true; reconcile() }
  override fun onHostPause() { resumed = false; reconcile() }
  override fun onHostDestroy() { resumed = false; reconcile() }
  override fun invalidate() {
    context.removeLifecycleEventListener(this)
    handler.post { destroyed = true; reconcile() }
    super.invalidate()
  }
}
