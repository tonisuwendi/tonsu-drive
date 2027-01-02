package com.tonsudrive

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.ReactApplicationContext
import com.tonsudrive.library.MediaLibraryModule
import com.tonsudrive.playback.PlaybackModule
import com.tonsudrive.playback.TonsuVideoSurfaceManager

class DashboardPackage : ReactPackage {
  @Suppress("OVERRIDE_DEPRECATION")
  override fun createNativeModules(reactContext: ReactApplicationContext) =
    listOfNotNull(
      DashboardDeviceModule(reactContext),
      LauncherAppsModule(reactContext),
      ActiveMediaModule(reactContext),
      GpsSpeedModule(reactContext),
      LifecycleDiagnosticsModule(reactContext),
      TripComputerModule(reactContext),
      MediaLibraryModule(reactContext),
      PlaybackModule(reactContext),
      PerformanceDiagnostics.module(reactContext),
    )

  override fun createViewManagers(reactContext: ReactApplicationContext) =
    listOf(
      SpeedometerManager(),
      PreviewRoadManager(),
      ShowroomLightingManager(),
      StartupVideoManager(),
      WakeHudManager(),
      WaveProgressManager(),
      VinylArtworkManager(),
      TonsuVideoSurfaceManager(),
      DialogSystemBarsManager(),
    )
}
