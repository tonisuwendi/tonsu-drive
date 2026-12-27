package com.tonsudrive

import android.content.ClipData
import android.content.ClipboardManager
import android.os.Build
import android.os.Bundle
import android.os.Debug
import android.os.Handler
import android.os.Looper
import android.os.Process
import android.os.SystemClock
import android.view.FrameMetrics
import android.view.View
import android.view.Window
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.views.modal.ReactModalHostView
import com.tonsudrive.library.MediaLibraryModule
import java.util.concurrent.Executors

/** Playback details are read on the player looper. Counters run only during a debug monitoring session. */
internal object PerformanceDiagnostics {
  fun module(context: ReactApplicationContext) = PerformanceModule(context)

  var playback: (() -> Bundle)? = null
  var monitoring = false
  var events = 0

  fun playbackEvent() {
    if (monitoring) events++
  }
}

internal class PerformanceModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {
  private val main = Handler(Looper.getMainLooper())
  private val worker = Executors.newSingleThreadExecutor()
  private var generation: Int? = null
  private var probe: View? = null
  private var window: Window? = null
  private var frameCount = 0
  private var deadlineMisses = 0
  private var callbacksDropped = 0
  private var frameNanos = 0L
  private var lastSample = 0L
  private var lastCpu = 0L
  private var sampling = false
  private var closed = false

  override fun getName() = "TonsuPerformance"

  private val frames = Window.OnFrameMetricsAvailableListener { _, metrics, dropped ->
    if (generation != null && visible()) {
      val duration = metrics.getMetric(FrameMetrics.TOTAL_DURATION)
      if (duration >= 0) {
        frameCount++
        frameNanos += duration
        if (Build.VERSION.SDK_INT >= 31) {
          val deadline = metrics.getMetric(FrameMetrics.DEADLINE)
          if (deadline > 0 && duration > deadline) deadlineMisses++
        }
      }
      callbacksDropped += dropped
    }
  }

  private fun visible() = (context.currentActivity as? MainActivity)?.visualsVisible == true &&
    probe?.isShown == true && probe?.windowVisibility == View.VISIBLE

  @ReactMethod
  fun start(id: Int, tag: Int, promise: Promise) {
    main.post {
      stopMonitoring()
      if (closed) {
        promise.resolve(false)
        return@post
      }
      val manager = UIManagerHelper.getUIManagerForReactTag(context, tag)
      val view = runCatching { manager?.resolveView(tag) }.getOrNull()
      probe = view
      if (!visible()) {
        probe = null
        promise.resolve(false)
        return@post
      }
      val modal = generateSequence(view?.parent) { it.parent }
        .filterIsInstance<ReactModalHostView.DialogRootViewGroup>().firstOrNull()
      val target = if (modal == null) context.currentActivity?.window else runCatching {
        val host = UIManagerHelper.getUIManagerForReactTag(context, modal.id)?.resolveView(modal.id)
        (host as? ReactModalHostView)?.dialog?.window
      }.getOrNull()
      window = target?.takeIf { it.peekDecorView() === view?.rootView }
      window?.addOnFrameMetricsAvailableListener(frames, main)
      generation = id
      lastSample = SystemClock.elapsedRealtime()
      lastCpu = Process.getElapsedCpuTime()
      PerformanceDiagnostics.events = 0
      PerformanceDiagnostics.monitoring = true
      promise.resolve(true)
    }
  }

  @ReactMethod
  fun sample(id: Int, promise: Promise) {
    main.post {
      if (generation != id || sampling || !visible()) {
        if (generation == id && !visible()) stopMonitoring()
        promise.resolve(null)
        return@post
      }
      val now = SystemClock.elapsedRealtime()
      val cpu = Process.getElapsedCpuTime()
      val interval = (now - lastSample).coerceAtLeast(1L)
      val snapshot = PerformanceDiagnostics.playback?.invoke() ?: Bundle().apply {
        putBoolean("service", false)
        putInt("players", 0)
        putBoolean("session", false)
      }
      snapshot.putDouble("uptimeMs", (now - Process.getStartElapsedRealtime()).toDouble())
      snapshot.putDouble("cpuPercent", 100.0 * (cpu - lastCpu) / interval)
      snapshot.putDouble("eventsPerSecond", 1000.0 * PerformanceDiagnostics.events / interval)
      if (window != null) {
        snapshot.putInt("frames", frameCount)
        snapshot.putInt("frameCallbacksDropped", callbacksDropped)
        if (Build.VERSION.SDK_INT >= 31) snapshot.putInt("deadlineMisses", deadlineMisses)
        if (frameCount > 0) snapshot.putDouble("frameMeanMs", frameNanos / frameCount / 1_000_000.0)
      }
      lastSample = now
      lastCpu = cpu
      resetCounters()
      sampling = true
      worker.execute {
        val library = context.getNativeModule(MediaLibraryModule::class.java)
        val metrics = runCatching { library?.performanceSnapshot() }.getOrNull()
        val pss = runCatching {
          Debug.MemoryInfo().also { Debug.getMemoryInfo(it) }.totalPss
        }.getOrNull()
        if (pss != null) snapshot.putInt("pssKiB", pss)
        if (metrics != null) snapshot.putBundle("library", metrics)
        main.post {
          sampling = false
          promise.resolve(if (generation == id && visible()) Arguments.fromBundle(snapshot) else null)
        }
      }
    }
  }

  @ReactMethod
  fun stop(id: Int) {
    main.post { if (generation == id) stopMonitoring() }
  }

  private fun resetCounters() {
    frameCount = 0
    deadlineMisses = 0
    callbacksDropped = 0
    frameNanos = 0
    PerformanceDiagnostics.events = 0
  }

  private fun stopMonitoring() {
    generation = null
    window?.removeOnFrameMetricsAvailableListener(frames)
    window = null
    probe = null
    PerformanceDiagnostics.monitoring = false
    resetCounters()
  }

  @ReactMethod
  fun copySummary(text: String) {
    main.post {
      context.getSystemService(ClipboardManager::class.java)
        ?.setPrimaryClip(ClipData.newPlainText("Tonsu Drive diagnostics", text))
    }
  }

  override fun invalidate() {
    main.post {
      closed = true
      stopMonitoring()
      worker.shutdown()
    }
    super.invalidate()
  }
}
