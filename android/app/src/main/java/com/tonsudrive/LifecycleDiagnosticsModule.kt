package com.tonsudrive

import android.content.ClipData
import android.content.ClipboardManager
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

internal class LifecycleDiagnosticsModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {
  private val diagnostics = (context.applicationContext as MainApplication).lifecycleDiagnostics
  private val listener: () -> Unit = {
    if (context.hasActiveReactInstance()) context.emitDeviceEvent("TonsuLifecycleChanged", null)
  }

  private val dashboardWakeListener: (DashboardWake, String?) -> Unit = { wake, reason ->
    if (context.hasActiveReactInstance()) {
      context.emitDeviceEvent("TonsuDashboardWake", Arguments.createMap().apply {
        putInt("windowId", wake.windowId)
        putDouble("id", wake.id.toDouble())
        putString("cancelReason", reason)
      })
    }
  }

  private val recoveryListener: (StartupRecoveryEvent, Long?) -> Unit = { event, position ->
    if (context.hasActiveReactInstance()) {
      context.emitDeviceEvent("TonsuStartupRecovery", Arguments.createMap().apply {
        putInt("windowId", event.run.windowId)
        putInt("id", event.run.id)
        putString("kind", event.kind)
        putString("reason", event.reason)
        if (position != null) putDouble("positionMs", position.toDouble())
        event.timelineLimitMs?.let { putDouble("timelineLimitMs", it.toDouble()) }
      })
    }
  }

  override fun getName() = "LifecycleDiagnostics"

  override fun initialize() {
    super.initialize()
    diagnostics.addListener(listener)
    diagnostics.onMain {
      diagnostics.onDashboardWake = dashboardWakeListener
      diagnostics.onStartupRecovery = recoveryListener
    }
  }

  override fun invalidate() {
    diagnostics.removeListener(listener)
    diagnostics.onMain {
      if (diagnostics.onDashboardWake === dashboardWakeListener) diagnostics.onDashboardWake = null
      if (diagnostics.onStartupRecovery === recoveryListener) diagnostics.onStartupRecovery = null
    }
    super.invalidate()
  }

  @ReactMethod fun getSnapshot(promise: Promise) = diagnostics.snapshot { promise.resolve(it) }

  @ReactMethod fun clearHistory(promise: Promise) = diagnostics.clear { saved ->
    if (saved) promise.resolve(null) else promise.reject("E_LIFECYCLE_STORAGE", "Unable to save cleared history.")
  }

  @ReactMethod fun recordAnimation(windowId: Int, phase: String, trigger: String, detail: String?) {
    if (phase !in animationPhases || trigger !in animationTriggers) return
    val source = if (windowId > 0) " · window $windowId" else ""
    val summary = "$trigger$source${detail?.let { " · $it" }.orEmpty()}"
    if (trigger == "wake" || phase.startsWith("recovery")) diagnostics.recordWakeStartup("Animation $phase", summary)
    else diagnostics.record("Animation $phase", summary)
  }

  @ReactMethod fun setWakeDashboard(windowId: Int, uncovered: Boolean, allowEarly: Boolean, recoveryUncovered: Boolean) =
    diagnostics.setWakeDashboard(windowId, uncovered, allowEarly, recoveryUncovered)

  @ReactMethod fun armStartupRecovery(windowId: Int, id: Int, video: Boolean) =
    diagnostics.armStartupRecovery(windowId, id, video)

  @ReactMethod fun finishStartupRecovery(windowId: Int, id: Int) =
    diagnostics.finishStartupRecovery(windowId, id)

  @ReactMethod fun startupRecoveryPending(windowId: Int, id: Int, promise: Promise) =
    diagnostics.startupRecoveryPending(windowId, id) { promise.resolve(it) }

  @ReactMethod fun claimStartupRecovery(windowId: Int, id: Int, promise: Promise) =
    diagnostics.claimStartupRecovery(windowId, id) { promise.resolve(it) }

  @ReactMethod fun claimDashboardWake(windowId: Int, id: Double, promise: Promise) =
    diagnostics.claimDashboardWake(windowId, id.toLong()) { promise.resolve(it) }

  @ReactMethod fun finishDashboardWake(windowId: Int, id: Double) =
    diagnostics.finishDashboardWake(windowId, id.toLong())

  @ReactMethod fun copySummary(summary: String, promise: Promise) {
    diagnostics.onMain {
      try {
        val clipboard = checkNotNull(context.getSystemService(ClipboardManager::class.java))
        clipboard.setPrimaryClip(ClipData.newPlainText("Tonsu Drive Lifecycle Diagnostics", summary))
        promise.resolve(null)
      } catch (error: RuntimeException) {
        promise.reject("E_LIFECYCLE_CLIPBOARD", error)
      }
    }
  }

  private companion object {
    val animationPhases = setOf("requested", "playing", "result", "rejected", "recovery saved", "recovery resumed", "recovery completed")
    val animationTriggers = setOf("startup", "replay", "wake")
  }
}
