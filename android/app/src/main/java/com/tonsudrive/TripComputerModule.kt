package com.tonsudrive

import android.os.Handler
import android.os.Looper
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.common.LifecycleState
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.tonsudrive.trip.toJson

class TripComputerModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context), LifecycleEventListener {
  private val handler = Handler(Looper.getMainLooper())
  private var resumed = context.lifecycleState == LifecycleState.RESUMED
  private var listenerCount = 0
  private val observer: () -> Unit = {
    if (resumed && context.hasActiveReactInstance()) {
      context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit("TripComputerChanged", GpsPipeline.get(context).snapshot())
    }
  }

  init { context.addLifecycleEventListener(this) }
  override fun getName() = "TripComputer"
  @ReactMethod fun addListener(event: String) { handler.post {
    listenerCount++
    GpsPipeline.get(context).tripObserver = observer
  } }
  @ReactMethod fun removeListeners(count: Double) { handler.post {
    listenerCount = (listenerCount - count.toInt()).coerceAtLeast(0)
    if (listenerCount == 0) detach()
  } }
  @ReactMethod fun configure(automatic: Boolean, delay: Int) { handler.post {
    GpsPipeline.get(context).configure(automatic, delay)
  } }
  @ReactMethod fun getSnapshot(promise: Promise) { handler.post { promise.resolve(GpsPipeline.get(context).snapshot()) } }
  @ReactMethod fun getPreview(startedAt: Double, promise: Promise) { handler.post {
    if (!BuildConfig.DEBUG || startedAt <= 0 || !startedAt.isFinite()) promise.resolve(null)
    else {
      val (record, stopped) = PreviewDrive.forStart(startedAt.toLong()).trip()
      promise.resolve(record.toJson().put("previewStopped", stopped).toString())
    }
  } }
  @ReactMethod fun getHistory(promise: Promise) { handler.post { promise.resolve(GpsPipeline.get(context).history()) } }
  @ReactMethod fun finish(promise: Promise) { handler.post { promise.resolve(GpsPipeline.get(context).finish()) } }
  @ReactMethod fun deleteTrip(id: String, promise: Promise) { handler.post {
    GpsPipeline.get(context).delete(id)
    promise.resolve(null)
  } }
  @ReactMethod fun clearHistory(promise: Promise) { handler.post {
    GpsPipeline.get(context).clear()
    promise.resolve(null)
  } }
  private fun detach() {
    val pipeline = GpsPipeline.get(context)
    if (pipeline.tripObserver === observer) pipeline.tripObserver = null
  }
  override fun onHostResume() { resumed = true; if (listenerCount > 0) observer() }
  override fun onHostPause() { resumed = false }
  override fun onHostDestroy() { resumed = false }
  override fun invalidate() {
    context.removeLifecycleEventListener(this)
    handler.post { resumed = false; detach() }
    super.invalidate()
  }
}
