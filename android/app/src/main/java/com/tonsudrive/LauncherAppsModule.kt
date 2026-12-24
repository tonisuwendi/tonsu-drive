package com.tonsudrive

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.Uri
import android.os.Build
import android.util.Base64
import com.facebook.react.bridge.*
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executors

/** Current Android user only. No broad package visibility or storage permissions. */
class LauncherAppsModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val worker = Executors.newSingleThreadExecutor()
  private val preferences = context.getSharedPreferences("dock", Context.MODE_PRIVATE)
  override fun getName() = "LauncherApps"
  override fun invalidate() { worker.shutdown(); super.invalidate() }

  private fun category(app: ApplicationInfo) = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) app.category else -1
  private fun launcherIntent() = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
  private fun mediaPackages(type: String) = context.packageManager.queryIntentActivities(
    Intent(Intent.ACTION_VIEW).setDataAndType(Uri.parse("content://com.tonsudrive/probe"), type), 0
  ).map { it.activityInfo.packageName }.toSet()

  @ReactMethod
  fun discover(promise: Promise) {
    worker.execute {
      try {
        val pm = context.packageManager
        val videoPackages = mediaPackages("video/*")
        val musicPackages = pm.queryIntentActivities(
          Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_MUSIC), 0
        ).map { it.activityInfo.packageName }.toSet()
        val result = Arguments.createArray()
        pm.queryIntentActivities(launcherIntent(), 0)
          .filter { it.activityInfo.exported && it.activityInfo.enabled && it.activityInfo.applicationInfo.enabled && it.activityInfo.packageName != context.packageName }
          .distinctBy { ComponentName(it.activityInfo.packageName, it.activityInfo.name).flattenToString() }
          .forEach { resolved ->
            val info = resolved.activityInfo
            val app = info.applicationInfo
            val item = Arguments.createMap()
            item.putString("kind", "app")
            item.putString("packageName", info.packageName)
            item.putString("componentName", ComponentName(info.packageName, info.name).flattenToString())
            item.putString("label", resolved.loadLabel(pm).toString())
            val system = app.flags and (ApplicationInfo.FLAG_SYSTEM or ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) != 0
            item.putBoolean("oemVideo", system && category(app) == ApplicationInfo.CATEGORY_VIDEO && info.packageName in videoPackages && !info.packageName.startsWith("com.google."))
            item.putBoolean("oemMusic", system && category(app) == ApplicationInfo.CATEGORY_AUDIO && info.packageName in musicPackages && !info.packageName.startsWith("com.google."))
            item.putBoolean("videoRestricted", category(app) == ApplicationInfo.CATEGORY_VIDEO || info.packageName in videoPackages || info.packageName == "com.google.android.youtube")
            try {
              val icon = resolved.loadIcon(pm)
              val bitmap = Bitmap.createBitmap(96, 96, Bitmap.Config.ARGB_8888)
              try {
                icon.setBounds(0, 0, 96, 96)
                icon.draw(Canvas(bitmap))
                ByteArrayOutputStream().use { bytes ->
                  bitmap.compress(Bitmap.CompressFormat.PNG, 100, bytes)
                  item.putString("iconUri", "data:image/png;base64," + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP))
                }
              } finally { bitmap.recycle() }
            } catch (_: RuntimeException) { /* Broken OEM icon: use a neutral placeholder. */ }
            result.pushMap(item)
          }
        promise.resolve(result)
      } catch (error: Exception) { promise.reject("DISCOVERY_FAILED", "Unable to read installed applications", error) }
    }
  }

  @ReactMethod
  fun launch(componentName: String, promise: Promise) {
    // Revalidate against launchable activities, including disabled/uninstalled targets.
    val component = ComponentName.unflattenFromString(componentName)
    val resolved = context.packageManager.queryIntentActivities(launcherIntent(), 0)
      .firstOrNull { ComponentName(it.activityInfo.packageName, it.activityInfo.name) == component && it.activityInfo.exported && it.activityInfo.enabled && it.activityInfo.applicationInfo.enabled }
    if (resolved == null || component == null) { promise.resolve("unavailable"); return }
    // There is no trusted parked-state provider yet. Fail closed for video-capable apps.
    val info = resolved.activityInfo
    if (category(info.applicationInfo) == ApplicationInfo.CATEGORY_VIDEO || info.packageName in mediaPackages("video/*") || info.packageName == "com.google.android.youtube") {
      promise.resolve("video-blocked"); return
    }
    val activity = reactApplicationContext.currentActivity
    if (activity == null) { promise.resolve("unavailable"); return }
    activity.runOnUiThread {
      try {
        activity.startActivity(Intent.makeMainActivity(component))
        promise.resolve("launched")
      } catch (_: RuntimeException) { promise.resolve("unavailable") }
    }
  }

  @ReactMethod
  fun readPreferences(promise: Promise) { promise.resolve(preferences.getString("configuration.v1", null)) }

  @ReactMethod
  fun writePreferences(value: String, promise: Promise) {
    worker.execute {
      if (preferences.edit().putString("configuration.v1", value).commit()) promise.resolve(null)
      else promise.reject("SAVE_FAILED", "Unable to save dock preferences")
    }
  }
}
