package com.tonsudrive

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost

class MainApplication : Application(), ReactApplication {

  internal lateinit var lifecycleDiagnostics: LifecycleDiagnostics
    private set

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          add(DashboardPackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    lifecycleDiagnostics = LifecycleDiagnostics(this)
    loadReactNative(this)
  }
}
