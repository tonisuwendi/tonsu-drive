package com.tonsudrive

import android.os.Handler
import android.os.Looper
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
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
        putString("positionStatus", reading.positionStatus)
        reading.position?.let { putDrivingFix(it) }
        putDouble("expiresInMs", if (reading.kmh == null && reading.position == null) 0.0 else reading.remainingMs().coerceAtLeast(0.0))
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
  @ReactMethod fun getDiagnostics(promise: Promise) {
    handler.post { promise.resolve(GpsPipeline.get(context).diagnostics()) }
  }
  @ReactMethod fun copyDiagnostics(summary: String) {
    val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
    clipboard.setPrimaryClip(ClipData.newPlainText("Tonsu Drive GPS Diagnostics", summary))
  }

  @ReactMethod fun getPreviewDrivingFix(startedAt: Double, promise: Promise) {
    handler.post {
      if (!BuildConfig.DEBUG || !canObserve() || startedAt <= 0 || !startedAt.isFinite()) {
        promise.resolve(null)
        return@post
      }
      val fix = PreviewDrive.forStart(startedAt.toLong()).drivingFix()
      promise.resolve(Arguments.createMap().apply { putDrivingFix(fix) })
    }
  }

  private fun canObserve(): Boolean {
    val activity = context.currentActivity as? MainActivity
    return resumed || (activity?.isInMultiWindowMode == true && activity.visualsVisible)
  }

  private fun reconcile() {
    val pipeline = GpsPipeline.get(context)
    if (!destroyed && requested && canObserve()) pipeline.attach(observer)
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

private fun WritableMap.putDrivingFix(fix: DrivingFix) {
  putDouble("horizontalAccuracyM", fix.horizontalAccuracyM.toDouble())
  fix.courseDegrees?.let { putDouble("courseDegrees", it.toDouble()) }
  if (fix.courseAccuracyUnknown) putBoolean("courseAccuracyUnknown", true)
  fix.altitudeM?.let { putDouble("altitudeM", it) }
  fix.verticalAccuracyM?.let { putDouble("verticalAccuracyM", it.toDouble()) }
}
