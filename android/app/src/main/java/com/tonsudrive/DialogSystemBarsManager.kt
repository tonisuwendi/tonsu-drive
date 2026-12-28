package com.tonsudrive

import android.view.View
import android.view.Window
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.views.modal.ReactModalHostView

/** A policy attached to the dialog's content, applied only to its own focused window. */
class DialogSystemBarsView(private val reactContext: ThemedReactContext) : View(reactContext) {
  var mode = "normal"
  var darkIcons = false
  private var immersiveWindow: Window? = null

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    applyPolicy()
  }

  override fun onWindowFocusChanged(hasWindowFocus: Boolean) {
    super.onWindowFocusChanged(hasWindowFocus)
    if (hasWindowFocus) applyPolicy() else restoreBars()
  }

  override fun onDetachedFromWindow() {
    restoreBars()
    super.onDetachedFromWindow()
  }

  fun applyPolicy() {
    if (!isAttachedToWindow || !hasWindowFocus()) return
    val modal = generateSequence(parent) { it.parent }
      .filterIsInstance<ReactModalHostView.DialogRootViewGroup>().firstOrNull() ?: return
    val host = runCatching {
      UIManagerHelper.getUIManagerForReactTag(reactContext, modal.id)?.resolveView(modal.id)
    }.getOrNull() as? ReactModalHostView
    val window = host?.dialog?.window?.takeIf { it.peekDecorView() === rootView } ?: return

    val controller = WindowCompat.getInsetsController(window, window.decorView)
    val status = WindowInsetsCompat.Type.statusBars()
    val navigation = WindowInsetsCompat.Type.navigationBars()
    val fullscreen = mode != "normal"
    immersiveWindow = if (fullscreen) window else null
    controller.isAppearanceLightStatusBars = darkIcons
    controller.systemBarsBehavior = if (fullscreen)
      WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    else WindowInsetsControllerCompat.BEHAVIOR_DEFAULT
    if (fullscreen) controller.hide(status) else controller.show(status)
    if (mode == "immersive") controller.hide(navigation) else controller.show(navigation)
  }

  private fun restoreBars() {
    val window = immersiveWindow ?: return
    immersiveWindow = null
    val controller = WindowCompat.getInsetsController(window, window.decorView)
    controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_DEFAULT
    controller.show(WindowInsetsCompat.Type.systemBars())
  }
}

class DialogSystemBarsManager : SimpleViewManager<DialogSystemBarsView>() {
  override fun getName() = "TonsuDialogSystemBars"
  override fun createViewInstance(context: ThemedReactContext) = DialogSystemBarsView(context)

  @ReactProp(name = "mode")
  fun setMode(view: DialogSystemBarsView, mode: String?) {
    view.mode = mode ?: "normal"
  }

  @ReactProp(name = "darkIcons")
  fun setDarkIcons(view: DialogSystemBarsView, darkIcons: Boolean) {
    view.darkIcons = darkIcons
  }

  override fun onAfterUpdateTransaction(view: DialogSystemBarsView) {
    super.onAfterUpdateTransaction(view)
    view.applyPolicy()
  }
}
