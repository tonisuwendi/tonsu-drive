package com.tonsudrive

import android.os.Bundle
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.NativeModule

internal object PerformanceDiagnostics {
  @Suppress("UNUSED_PARAMETER")
  fun module(context: ReactApplicationContext): NativeModule? = null

  var playback: (() -> Bundle)? = null
  fun playbackEvent() = Unit
}
