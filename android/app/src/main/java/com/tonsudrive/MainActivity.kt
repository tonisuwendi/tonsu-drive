package com.tonsudrive

import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.view.Display
import android.view.MotionEvent
import androidx.annotation.RequiresApi
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.facebook.react.bridge.Arguments
import java.util.concurrent.atomic.AtomicInteger
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultReactActivityDelegate

open class MainActivity : ReactActivity() {
  private var started = false
  private val windowId = nextWindowId.incrementAndGet()
  private var resumed = false
  private var focused = false
  private var topResumed = Build.VERSION.SDK_INT < 29
  internal var wakeDashboardUncovered = false
  internal var wakeEarlyConfirmationEnabled = false
  internal var wakeHud: WakeHudView? = null
  internal var startupVideo: StartupVideoView? = null
  internal var startupRecoveryUncovered = false
  internal val wakeDisplayOn: Boolean
    get() = window.decorView.display?.state == Display.STATE_ON
  private val lifecycleDiagnostics get() = (application as MainApplication).lifecycleDiagnostics

  private val dashboardOwnsWindow: Boolean
    get() = javaClass == MainActivity::class.java && started &&
      resumed && topResumed && focused && hasWindowFocus() && !isInMultiWindowMode && window.decorView.isShown &&
      getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == false
  private val wakeDashboardFocused: Boolean
    get() = wakeDashboardUncovered && dashboardOwnsWindow
  private val recoveryDashboardFocused: Boolean
    get() = startupRecoveryUncovered && dashboardOwnsWindow
  internal val canConfirmWakeEarly: Boolean
    get() = wakeEarlyConfirmationEnabled && wakeDisplayOn
  internal val canStageWake: Boolean
    get() = wakeEarlyConfirmationEnabled && wakeDashboardUncovered &&
      wakeHud?.artworkReady == true && !isInMultiWindowMode &&
      getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == false

  private var barMode = "normal"
  private var darkBarIcons = false

  private fun recordLifecycle(
    event: String,
    flush: Boolean = false,
    signal: WakeSignal = WakeSignal.LIFECYCLE,
  ) {
    lifecycleDiagnostics.record(
      event, "${javaClass.simpleName} · window $windowId", flush, signal,
    )
  }

  protected fun windowLaunchOptions() = Bundle().apply { putInt("windowId", windowId) }

  private val visualObservers = mutableSetOf<(Boolean) -> Unit>()

  internal fun observeVisualVisibility(observer: (Boolean) -> Unit): () -> Unit {
    visualObservers.add(observer)
    return { visualObservers.remove(observer) }
  }
  internal val visualsVisible: Boolean
    get() = started && getSystemService(PowerManager::class.java).isInteractive
  private val screenEvents = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = publishVisualVisibility()
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    recordLifecycle("Activity created")
    windows[windowId] = this
    super.onCreate(savedInstanceState)
    val filter = IntentFilter().apply {
      addAction(Intent.ACTION_SCREEN_ON)
      addAction(Intent.ACTION_SCREEN_OFF)
    }
    if (Build.VERSION.SDK_INT >= 33) registerReceiver(screenEvents, filter, Context.RECEIVER_NOT_EXPORTED)
    else registerReceiver(screenEvents, filter)
  }

  override fun onStart() {
    super.onStart()
    started = true
    recordLifecycle("Activity started")
    publishVisualVisibility()
  }

  override fun onResume() {
    super.onResume()
    resumed = true
    recordLifecycle("Activity resumed", signal = WakeSignal.RESUME)
    applyBars()
    publishVisualVisibility()
  }

  internal fun setBarMode(mode: String) {
    barMode = mode
    if (resumed) applyBars()
  }

  internal fun setDarkBarIcons(enabled: Boolean) {
    darkBarIcons = enabled
    if (resumed) applyBarAppearance()
  }

  private fun applyBarAppearance() {
    WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightStatusBars = darkBarIcons
  }

  private fun applyBars() {
    applyBarAppearance()
    val controller = WindowCompat.getInsetsController(window, window.decorView)
    val status = WindowInsetsCompat.Type.statusBars()
    val navigation = WindowInsetsCompat.Type.navigationBars()
    controller.systemBarsBehavior = if (barMode == "startup")
      WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    else WindowInsetsControllerCompat.BEHAVIOR_DEFAULT
    if (barMode == "normal") controller.show(status) else controller.hide(status)
    if (barMode == "startup") controller.hide(navigation) else controller.show(navigation)
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    focused = hasFocus
    recordLifecycle(if (hasFocus) "Window focus gained" else "Window focus lost")
    if (hasFocus && resumed) applyBars()
  }

  @RequiresApi(29)
  override fun onTopResumedActivityChanged(isTopResumedActivity: Boolean) {
    super.onTopResumedActivityChanged(isTopResumedActivity)
    topResumed = isTopResumedActivity
    recordLifecycle(if (isTopResumedActivity) "Top-resumed gained" else "Top-resumed lost")
  }

  @Suppress("DEPRECATION", "OVERRIDE_DEPRECATION")
  override fun onMultiWindowModeChanged(isInMultiWindowMode: Boolean) {
    super.onMultiWindowModeChanged(isInMultiWindowMode)
    if (isInMultiWindowMode) {
      lifecycleDiagnostics.dismissWakeStage(windowId, "Dashboard entered multi-window")
      lifecycleDiagnostics.rejectStartupRecovery("Dashboard entered multi-window", windowId)
    }
    recordLifecycle(if (isInMultiWindowMode) "Entered multi-window" else "Left multi-window")
  }

  override fun dispatchTouchEvent(event: MotionEvent): Boolean {
    if (event.actionMasked == MotionEvent.ACTION_DOWN && wakeHud?.staged == true) {
      lifecycleDiagnostics.dismissWakeStage(windowId, "Dashboard touched before wake presentation")
    }
    return super.dispatchTouchEvent(event)
  }

  override fun onPause() {
    resumed = false
    if (getSystemService(PowerManager::class.java).isInteractive) {
      lifecycleDiagnostics.rejectStartupRecovery("Dashboard paused while interactive", windowId)
      if (wakeHud?.staged == true) {
        lifecycleDiagnostics.dismissWakeStage(windowId, "Dashboard paused while interactive")
      }
    }
    recordLifecycle("Activity paused")
    super.onPause()
  }

  override fun onStop() {
    started = false
    recordLifecycle("Activity stopped", flush = true)
    publishVisualVisibility()
    super.onStop()
  }

  override fun onDestroy() {
    lifecycleDiagnostics.rejectStartupRecovery("Dashboard window destroyed", windowId)
    lifecycleDiagnostics.dismissWakeStage(windowId, "Dashboard window destroyed")
    windows.remove(windowId)
    recordLifecycle("Activity destroyed")
    unregisterReceiver(screenEvents)
    super.onDestroy()
  }

  private fun publishVisualVisibility() {
    val visible = visualsVisible
    visualObservers.toList().forEach { it(visible) }
    reactHost?.currentReactContext?.emitDeviceEvent("TonsuVisualVisibility", Arguments.createMap().apply {
      putInt("windowId", windowId)
      putBoolean("visible", visible)
    })
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    if (resumed) applyBars()
    if (intent.action == Intent.ACTION_MAIN && intent.hasCategory(Intent.CATEGORY_HOME)) {
      lifecycleDiagnostics.dashboardHome()
      reactHost?.currentReactContext?.emitDeviceEvent("TonsuLauncherHome", null)
    }
  }

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "TonsuDrive"

  /**
   * Returns the instance of the [ReactActivityDelegate].
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
    object : DefaultReactActivityDelegate(this, mainComponentName) {
      override fun getLaunchOptions(): Bundle = windowLaunchOptions()
    }

  companion object {
    private val nextWindowId = AtomicInteger()
    private val windows = mutableMapOf<Int, MainActivity>()

    // Accessed on the UI thread, where the Activity also registers and unregisters.
    internal fun findWindow(id: Int): MainActivity? = windows[id]
    internal fun recoveryDashboardWindow(): Int? =
      windows.values.singleOrNull { it.recoveryDashboardFocused }?.windowId

    internal fun focusedDashboardWindow(): Int? =
      windows.values.singleOrNull { it.wakeDashboardFocused }?.windowId
  }
}
