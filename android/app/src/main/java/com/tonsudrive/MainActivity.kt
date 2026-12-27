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
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultReactActivityDelegate

class MainActivity : ReactActivity() {
  private var started = false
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
    publishVisualVisibility()
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (!hasFocus) return
    // StatusBar's React update can run before the Activity window is attached.
    // React Native dialogs inherit the Activity's insets when they are shown.
    WindowCompat.getInsetsController(window, window.decorView).apply {
      systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
      hide(WindowInsetsCompat.Type.statusBars())
    }
  }

  override fun onStop() {
    started = false
    publishVisualVisibility()
    super.onStop()
  }

  override fun onDestroy() {
    unregisterReceiver(screenEvents)
    super.onDestroy()
  }

  private fun publishVisualVisibility() {
    val visible = visualsVisible
    visualObservers.toList().forEach { it(visible) }
    reactHost?.currentReactContext?.emitDeviceEvent("TonsuVisualVisibility", visible)
  }


  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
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
      DefaultReactActivityDelegate(this, mainComponentName)
}
