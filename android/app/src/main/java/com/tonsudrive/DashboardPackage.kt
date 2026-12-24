package com.tonsudrive

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.ReactApplicationContext

class DashboardPackage : ReactPackage {
  @Suppress("OVERRIDE_DEPRECATION")
  override fun createNativeModules(reactContext: ReactApplicationContext) =
    listOf(
      DashboardDeviceModule(reactContext),
      LauncherAppsModule(reactContext),
      ActiveMediaModule(reactContext),
      GpsSpeedModule(reactContext),
      TripComputerModule(reactContext),
    )

  override fun createViewManagers(reactContext: ReactApplicationContext) =
    listOf(SpeedometerManager(), PreviewRoadManager())
}
