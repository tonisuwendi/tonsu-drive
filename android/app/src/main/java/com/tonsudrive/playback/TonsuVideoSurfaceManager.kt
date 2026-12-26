package com.tonsudrive.playback

import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp

class TonsuVideoSurfaceManager : SimpleViewManager<TonsuVideoSurfaceView>() {
  override fun getName() = "TonsuVideoSurface"

  override fun createViewInstance(context: ThemedReactContext) = TonsuVideoSurfaceView(context)

  @ReactProp(name = "active", defaultBoolean = true)
  fun setActive(view: TonsuVideoSurfaceView, active: Boolean) = view.setActive(active)

  override fun onDropViewInstance(view: TonsuVideoSurfaceView) {
    view.dispose()
    super.onDropViewInstance(view)
  }
}
