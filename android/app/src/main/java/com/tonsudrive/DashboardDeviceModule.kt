package com.tonsudrive

import android.Manifest
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.location.LocationManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.provider.Settings
import android.util.Base64
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.ByteArrayOutputStream

class DashboardDeviceModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {

  private val preferences = context.getSharedPreferences("launcher", Context.MODE_PRIVATE)

  override fun getName() = "DashboardDevice"

  @ReactMethod
  fun setWindowBarMode(windowId: Int, mode: String) {
    com.facebook.react.bridge.UiThreadUtil.runOnUiThread {
      MainActivity.findWindow(windowId)?.setBarMode(mode)
    }
  }

  @ReactMethod
  fun setWindowBarAppearance(windowId: Int, darkIcons: Boolean) {
    com.facebook.react.bridge.UiThreadUtil.runOnUiThread {
      MainActivity.findWindow(windowId)?.setDarkBarIcons(darkIcons)
    }
  }

  @ReactMethod
  fun getVisualVisibility(windowId: Int, promise: Promise) {
    com.facebook.react.bridge.UiThreadUtil.runOnUiThread {
      promise.resolve(MainActivity.findWindow(windowId)?.visualsVisible == true)
    }
  }

  @ReactMethod
  fun openMediaTask(
    kind: String,
    initialTab: String?,
    player: Boolean,
    autoSwitch: Boolean,
    currentEntryId: String?,
    selectedEntryId: String?,
    promise: Promise,
  ) {
    val target = when (kind) {
      "music" -> MusicActivity::class.java
      "video" -> VideoActivity::class.java
      else -> { promise.resolve(false); return }
    }
    val options = android.os.Bundle().apply {
      putString("initialTab", initialTab)
      putBoolean("player", player)
      putBoolean("autoSwitch", autoSwitch)
      putString("currentEntryId", currentEntryId)
      putString("selectedEntryId", selectedEntryId)
    }
    val intent = MediaActivity.requestIntent(
      Intent(context, target).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), options)
    launchFirst(promise, intent)
  }

  @ReactMethod
  fun closeMediaTask() {
    com.facebook.react.bridge.UiThreadUtil.runOnUiThread {
      (reactApplicationContext.currentActivity as? MediaActivity)?.finish()
    }
  }

  @ReactMethod
  fun readLauncherPreferences(promise: Promise) {
    promise.resolve(preferences.all["preferences.v1"] as? String)
  }

  @ReactMethod
  fun writeLauncherPreferences(value: String, promise: Promise) {
    // Native module calls are serialized. Commit before confirming the save to JS.
    if (preferences.edit().putString("preferences.v1", value).commit()) promise.resolve(null)
    else promise.reject("SAVE_FAILED", "Unable to save launcher preferences")
  }

  @ReactMethod
  fun getLauncherStatus(promise: Promise) {
    val status = Arguments.createMap()
    status.putString("version", BuildConfig.VERSION_NAME)
    val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
    val manager = context.packageManager
    val resolved = manager.resolveActivity(home, PackageManager.MATCH_DEFAULT_ONLY)
    val defaultHome = when {
      resolved?.activityInfo?.packageName == context.packageName -> "selected"
      resolved == null -> "unknown"
      manager.queryIntentActivities(home, PackageManager.MATCH_DEFAULT_ONLY).any {
        it.activityInfo.packageName == resolved.activityInfo.packageName &&
          it.activityInfo.name == resolved.activityInfo.name
      } -> "other"
      else -> "unknown"
    }
    status.putString("defaultHome", defaultHome)
    val location = when {
      context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) ==
        PackageManager.PERMISSION_GRANTED -> "precise"
      context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) ==
        PackageManager.PERMISSION_GRANTED -> "approximate"
      else -> "denied"
    }
    status.putString("location", location)
    promise.resolve(status)
  }

  @ReactMethod
  fun getShortcut(packageName: String?, promise: Promise) {
    val manager = context.packageManager
    val target = packageName ?: musicPackage(manager)
    if (target == null || manager.getLaunchIntentForPackage(target) == null) {
      promise.resolve(null)
      return
    }
    val shortcut = Arguments.createMap()
    shortcut.putString("packageName", target)
    try {
      shortcut.putString("iconUri", iconUri(manager, target))
    } catch (_: PackageManager.NameNotFoundException) {
      // The package can disappear between resolution and icon lookup.
    } catch (_: RuntimeException) {
      // A resource supplied by an external package may fail to load or draw.
    }
    promise.resolve(shortcut)
  }

  @ReactMethod
  fun launchShortcut(packageName: String, promise: Promise) {
    val intent = context.packageManager.getLaunchIntentForPackage(packageName)
    if (intent == null) promise.resolve(false) else launchFirst(promise, intent)
  }

  @ReactMethod
  fun openDeviceSettings(section: String, promise: Promise) {
    when (section) {
      "wifi" -> {
        val settings = Intent(Settings.ACTION_WIFI_SETTINGS)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          launchFirst(promise, Intent(Settings.Panel.ACTION_WIFI), settings)
        } else {
          launchFirst(promise, settings)
        }
      }
      "bluetooth" -> launchFirst(promise, Intent(Settings.ACTION_BLUETOOTH_SETTINGS))
      "location" -> launchFirst(promise, Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS))
      "home" -> launchFirst(
        promise,
        Intent(Settings.ACTION_HOME_SETTINGS),
        Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS),
        Intent(Settings.ACTION_SETTINGS),
      )
      "android" -> launchFirst(promise, Intent(Settings.ACTION_SETTINGS))
      else -> promise.resolve(false)
    }
  }

  private fun launchFirst(promise: Promise, vararg intents: Intent) {
    val activity = reactApplicationContext.currentActivity
    if (activity == null) {
      promise.resolve(false)
      return
    }
    activity.runOnUiThread {
      val launched = intents.any { intent ->
        try {
          activity.startActivity(intent)
          true
        } catch (_: ActivityNotFoundException) {
          false
        } catch (_: SecurityException) {
          false
        }
      }
      promise.resolve(launched)
    }
  }

  @ReactMethod
  fun getDeviceStatus(promise: Promise) {
    val status = Arguments.createMap()
    status.putString("wifi", wifiStatus())
    status.putString("bluetooth", bluetoothStatus())
    status.putString("location", locationStatus())
    promise.resolve(status)
  }

  private fun musicPackage(manager: PackageManager): String? {
    val intent = Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_MUSIC)
    val candidates = manager.queryIntentActivities(intent, PackageManager.MATCH_DEFAULT_ONLY)
      .map { it.activityInfo.packageName }
      .distinct()
    val preferred = manager.resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY)
      ?.activityInfo?.packageName
    return preferred?.takeIf { it in candidates } ?: candidates.singleOrNull()
  }

  private fun iconUri(manager: PackageManager, packageName: String): String? {
    val icon = manager.getApplicationIcon(packageName)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && manager.isDefaultApplicationIcon(icon)) return null
    val bitmap = Bitmap.createBitmap(128, 128, Bitmap.Config.ARGB_8888)
    try {
      val scale = bitmap.width.toFloat() / maxOf(icon.intrinsicWidth, icon.intrinsicHeight, 1)
      val width = (icon.intrinsicWidth * scale).toInt().coerceIn(1, bitmap.width)
      val height = (icon.intrinsicHeight * scale).toInt().coerceIn(1, bitmap.height)
      val left = (bitmap.width - width) / 2
      val top = (bitmap.height - height) / 2
      icon.setBounds(left, top, left + width, top + height)
      icon.draw(Canvas(bitmap))
      return ByteArrayOutputStream().use { bytes ->
        if (!bitmap.compress(Bitmap.CompressFormat.PNG, 100, bytes)) return null
        "data:image/png;base64," + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP)
      }
    } finally {
      bitmap.recycle()
    }
  }

  private fun wifiStatus(): String {
    val manager = context.getSystemService(ConnectivityManager::class.java) ?: return "Unavailable"
    val network = manager.activeNetwork ?: return "Not in use"
    val capabilities = manager.getNetworkCapabilities(network) ?: return "Unavailable"
    return if (capabilities.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) "In use" else "Not in use"
  }

  private fun bluetoothStatus(): String {
    val adapter = context.getSystemService(BluetoothManager::class.java)?.adapter ?: return "Unavailable"
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
      context.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED
    ) return "Permission required"
    return try {
      when {
        !adapter.isEnabled -> "Off"
        adapter.getProfileConnectionState(BluetoothProfile.A2DP) == BluetoothProfile.STATE_CONNECTED ||
          adapter.getProfileConnectionState(BluetoothProfile.HEADSET) == BluetoothProfile.STATE_CONNECTED ->
          "Connected"
        else -> "On"
      }
    } catch (_: SecurityException) {
      "Permission required"
    }
  }

  private fun locationStatus(): String {
    val manager = context.getSystemService(LocationManager::class.java) ?: return "Unavailable"
    val enabled = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      manager.isLocationEnabled
    } else {
      @Suppress("DEPRECATION")
      manager.isProviderEnabled(LocationManager.GPS_PROVIDER) ||
        manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)
    }
    return if (enabled) "Enabled" else "Off"
  }
}
