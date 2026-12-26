package com.tonsudrive.playback

import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp

class TonsuVideoSurfaceManager : SimpleViewManager<TonsuVideoSurfaceView>() {
  override fun getName() = "TonsuVideoSurface"

  override fun createViewInstance(context: ThemedReactContext) = TonsuVideoSurfaceView(context)

  @ReactProp(name = "active", defaultBoolean = true)
  fun setActive(view: TonsuVideoSurfaceView, active: Boolean) = view.setActive(active)

  @ReactProp(name = "aspect")
  fun setAspect(view: TonsuVideoSurfaceView, aspect: String?) = view.setAspect(aspect)

  @ReactProp(name = "subtitleInset", defaultFloat = 0f)
  fun setSubtitleInset(view: TonsuVideoSurfaceView, inset: Float) = view.setSubtitleInset(inset)

  @ReactProp(name = "interactionEnabled", defaultBoolean = false)
  fun setInteractionEnabled(view: TonsuVideoSurfaceView, enabled: Boolean) = view.setInteractionEnabled(enabled)

  @ReactProp(name = "gesturesEnabled", defaultBoolean = true)
  fun setGesturesEnabled(view: TonsuVideoSurfaceView, enabled: Boolean) = view.setGesturesEnabled(enabled)

  @ReactProp(name = "immersive", defaultBoolean = false)
  fun setImmersive(view: TonsuVideoSurfaceView, enabled: Boolean) = view.setImmersive(enabled)

  override fun getExportedCustomDirectEventTypeConstants(): Map<String, Any> =
    mapOf(VideoGestureEvent.NAME to mapOf("registrationName" to "onVideoGesture"))

  override fun onDropViewInstance(view: TonsuVideoSurfaceView) {
    view.dispose()
    super.onDropViewInstance(view)
  }
}
