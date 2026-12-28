package com.tonsudrive

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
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
  private var barMode = "normal"
  private var darkBarIcons = false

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
    publishVisualVisibility()
  }

  override fun onResume() {
    super.onResume()
    resumed = true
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
    if (hasFocus && resumed) applyBars()
  }

  override fun onPause() {
    resumed = false
    super.onPause()
  }

  override fun onStop() {
    started = false
    publishVisualVisibility()
    super.onStop()
  }

  override fun onDestroy() {
    windows.remove(windowId)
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
  }
}
