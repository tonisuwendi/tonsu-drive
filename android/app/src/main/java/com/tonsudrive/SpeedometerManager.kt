package com.tonsudrive

import com.facebook.react.bridge.ReadableMap
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp

class SpeedometerManager : SimpleViewManager<SpeedometerView>() {
  override fun getName() = "TonsuSpeedometer"

  override fun createViewInstance(context: ThemedReactContext) = SpeedometerView(context)

  @ReactProp(name = "instrumentStyle")
  fun setInstrumentStyle(view: SpeedometerView, style: String?) = view.setInstrumentStyle(style)

  @ReactProp(name = "illustration")
  fun setIllustration(view: SpeedometerView, illustration: Boolean) = view.setIllustration(illustration)

  @ReactProp(name = "reading")
  fun setReading(view: SpeedometerView, reading: ReadableMap?) {
    view.setReading(
      reading?.getDouble("kmh"),
      reading?.getString("kind") == "simulation",
    )
  }

  @ReactProp(name = "previewStart")
  fun setPreviewStart(view: SpeedometerView, start: Double) = view.setPreviewStart(start)

  @ReactProp(name = "palette")
  fun setPalette(view: SpeedometerView, palette: ReadableMap?) {
    if (palette == null) return
    view.setPalette(
      palette.getInt("foreground"),
      palette.getInt("secondary"),
      palette.getInt("accent"),
      palette.getInt("track"),
      palette.getInt("glow"),
      palette.getInt("halo"),
      palette.getInt("glint"),
    )
  }
}
