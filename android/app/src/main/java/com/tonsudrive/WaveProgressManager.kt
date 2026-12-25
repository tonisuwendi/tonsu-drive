package com.tonsudrive

import com.facebook.react.bridge.ReadableMap
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp

class WaveProgressManager : SimpleViewManager<WaveProgressView>() {
  override fun getName() = "TonsuWaveProgress"

  override fun createViewInstance(context: ThemedReactContext) = WaveProgressView(context)

  @ReactProp(name = "positionMs")
  fun setPositionMs(view: WaveProgressView, value: Double) = view.setPositionMs(value)

  @ReactProp(name = "durationMs")
  fun setDurationMs(view: WaveProgressView, value: Double) = view.setDurationMs(value)

  @ReactProp(name = "playing")
  fun setPlaying(view: WaveProgressView, value: Boolean) = view.setPlaying(value)

  @ReactProp(name = "buffering")
  fun setBuffering(view: WaveProgressView, value: Boolean) = view.setBuffering(value)

  @ReactProp(name = "seeking")
  fun setSeeking(view: WaveProgressView, value: Boolean) = view.setSeeking(value)

  @ReactProp(name = "seekFraction")
  fun setSeekFraction(view: WaveProgressView, value: Double) = view.setSeekFraction(value)

  @ReactProp(name = "reducedMotion")
  fun setReducedMotion(view: WaveProgressView, value: Boolean) = view.setReducedMotion(value)

  @ReactProp(name = "compact")
  fun setCompact(view: WaveProgressView, value: Boolean) = view.setCompact(value)

  @ReactProp(name = "palette")
  fun setPalette(view: WaveProgressView, palette: ReadableMap?) {
    if (palette == null) return
    view.setPalette(
      palette.getInt("active"),
      palette.getInt("track"),
      palette.getInt("thumb"),
    )
  }
}
