package com.tonsudrive

import com.facebook.react.bridge.ReadableMap
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp

class VinylArtworkManager : SimpleViewManager<VinylArtworkView>() {
  override fun getName() = "TonsuVinylArtwork"

  override fun createViewInstance(context: ThemedReactContext) = VinylArtworkView(context)

  @ReactProp(name = "palette")
  fun setPalette(view: VinylArtworkView, palette: ReadableMap?) {
    if (palette == null) return
    view.setPalette(
      palette.getInt("primary"),
      palette.getInt("secondary"),
    )
  }

  @ReactProp(name = "darkTheme")
  fun setDarkTheme(view: VinylArtworkView, value: Boolean) = view.setDarkTheme(value)

  @ReactProp(name = "hero")
  fun setHero(view: VinylArtworkView, value: Boolean) = view.setHero(value)

  @ReactProp(name = "spinning")
  fun setSpinning(view: VinylArtworkView, value: Boolean) = view.setSpinning(value)

  @ReactProp(name = "reducedMotion")
  fun setReducedMotion(view: VinylArtworkView, value: Boolean) = view.setReducedMotion(value)

  @ReactProp(name = "trackKey")
  fun setTrackKey(view: VinylArtworkView, key: String?) = view.setTrackKey(key)
}
