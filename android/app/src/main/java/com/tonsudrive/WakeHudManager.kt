package com.tonsudrive

import android.content.Context
import android.graphics.Canvas
import android.view.View
import com.facebook.react.uimanager.PointerEvents
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.views.view.ReactViewGroup
import com.facebook.react.views.view.ReactViewManager

internal class WakeHudManager : ReactViewManager() {
  override fun getName() = "TonsuWakeHud"

  override fun createViewInstance(context: ThemedReactContext): ReactViewGroup = WakeHudView(context)

  @ReactProp(name = "windowId")
  fun setWindowId(view: ReactViewGroup, id: Int) { (view as WakeHudView).windowId = id }

  @ReactProp(name = "artworkReady")
  fun setArtworkReady(view: ReactViewGroup, ready: Boolean) { (view as WakeHudView).artworkReady = ready }

  @ReactProp(name = "wakePresenting")
  fun setWakePresenting(view: ReactViewGroup, presenting: Boolean) { (view as WakeHudView).presenting = presenting }

  override fun onAfterUpdateTransaction(view: ReactViewGroup) {
    super.onAfterUpdateTransaction(view)
    (view as WakeHudView).presentationCommitted()
  }
}

internal class WakeHudView(context: Context) : ReactViewGroup(context) {
  private val diagnostics get() = (context.applicationContext as MainApplication).lifecycleDiagnostics
  private var stagedFrameLogged = false
  private var presentationFrameLogged = false
  private var requestedAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_AUTO

  var staged = false
    private set

  var windowId = 0
    set(value) {
      if (field == value) return
      if (isAttachedToWindow) diagnostics.wakeHudDetached(field, this)
      field = value
      if (isAttachedToWindow) diagnostics.wakeHudAttached(value, this)
    }

  var artworkReady = false
    set(value) {
      if (field == value) return
      field = value
      if (isAttachedToWindow) diagnostics.wakeHudReadinessChanged(windowId)
    }

  var presenting = false
    set(value) {
      if (field != value) {
        field = value
        presentationFrameLogged = false
        invalidate()
      }
    }

  override var pointerEvents: PointerEvents
    get() = if (staged) PointerEvents.NONE else super.pointerEvents
    set(value) { super.pointerEvents = value }

  override fun setImportantForAccessibility(mode: Int) {
    requestedAccessibility = mode
    super.setImportantForAccessibility(if (staged) View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS else mode)
  }

  fun setStaged(value: Boolean) {
    if (staged == value) return
    staged = value
    stagedFrameLogged = false
    super.setImportantForAccessibility(
      if (value) View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS else requestedAccessibility,
    )
    invalidate()
  }

  fun presentationCommitted() {
    if (presenting) diagnostics.wakePresentationMounted(windowId)
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    diagnostics.wakeHudAttached(windowId, this)
    presentationCommitted()
  }

  override fun onDetachedFromWindow() {
    diagnostics.wakeHudDetached(windowId, this)
    super.onDetachedFromWindow()
  }

  override fun dispatchDraw(canvas: Canvas) {
    if (staged) {
      if (!stagedFrameLogged && displayCanDraw()) {
        stagedFrameLogged = true
        diagnostics.record("Wake staged artwork drawn", "Window $windowId · Dashboard controls hidden")
      }
      return
    }
    if (presenting && !presentationFrameLogged && displayCanDraw()) {
      presentationFrameLogged = true
      diagnostics.record("Wake presentation drawn", "Window $windowId · Startup layout")
    }
    super.dispatchDraw(canvas)
  }

  private fun displayCanDraw(): Boolean {
    val activity = MainActivity.findWindow(windowId) ?: return false
    return activity.wakeDisplayOn && activity.visualsVisible
  }
}
