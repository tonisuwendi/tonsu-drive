package com.tonsudrive

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.Uri
import android.os.Build
import android.util.AtomicFile
import android.util.Base64
import android.util.Log
import com.facebook.react.bridge.*
import com.facebook.react.common.LifecycleState
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileNotFoundException
import java.util.concurrent.Executors

/** Current Android user only. No broad package visibility or storage permissions. */
class LauncherAppsModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val worker = Executors.newSingleThreadExecutor()
  private val preferences = context.getSharedPreferences("dock", Context.MODE_PRIVATE)
  private val appPairs = AtomicFile(File(context.filesDir, "app-pairs.json"))
  override fun getName() = "LauncherApps"
  override fun invalidate() { worker.shutdown(); super.invalidate() }

  private fun category(app: ApplicationInfo) = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) app.category else -1
  private fun launcherIntent() = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
  private fun mediaPackages(type: String) = context.packageManager.queryIntentActivities(
    Intent(Intent.ACTION_VIEW).setDataAndType(Uri.parse("content://com.tonsudrive/probe"), type), 0
  ).map { it.activityInfo.packageName }.toSet()

  private fun launchableActivity(component: ComponentName?) =
    context.packageManager.queryIntentActivities(launcherIntent(), 0)
      .map { it.activityInfo }
      .firstOrNull {
        ComponentName(it.packageName, it.name) == component &&
          it.exported && it.enabled && it.applicationInfo.enabled
      }

  private fun isVideoRestricted(info: ActivityInfo) =
    category(info.applicationInfo) == ApplicationInfo.CATEGORY_VIDEO ||
      info.packageName in mediaPackages("video/*") ||
      info.packageName == "com.google.android.youtube"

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
    // Standard third-party app launching is delegated to Android and any platform/OEM
    // safety policies; unknown parking or GPS state must not blanket-block app launches.
    val component = ComponentName.unflattenFromString(componentName)
    val info = launchableActivity(component)
    if (info == null || component == null) { promise.resolve("unavailable"); return }
    val activity = reactApplicationContext.currentActivity
    if (activity == null) { promise.resolve("unavailable"); return }
    activity.runOnUiThread {
      try {
        activity.startActivity(Intent.makeMainActivity(component))
        promise.resolve("launched")
      } catch (_: RuntimeException) { promise.resolve("unavailable") }
    }
  }

  private fun pairComponent(target: Map<String, Any?>): ComponentName? = when (target["kind"]) {
    "builtin" -> if (target["id"] == "tonsu-music") ComponentName(context, MusicActivity::class.java) else null
    "app" -> (target["componentName"] as? String)?.let(ComponentName::unflattenFromString)
      ?.takeIf { it.packageName == target["packageName"] && it.packageName != context.packageName }
    else -> null
  }

  private fun pairActivity(component: ComponentName): ActivityInfo? {
    val info = if (component.packageName == context.packageName) {
      // The only accepted internal component is MusicActivity, which is private to Tonsu Drive.
      context.packageManager.resolveActivity(Intent().setComponent(component), 0)?.activityInfo
    } else {
      launchableActivity(component)
    }
    return info?.takeIf {
      it.enabled && it.applicationInfo.enabled &&
        it.applicationInfo.flags and ApplicationInfo.FLAG_SUSPENDED == 0 &&
        (it.permission == null || context.checkSelfPermission(it.permission) == PackageManager.PERMISSION_GRANTED)
    }
  }

  @ReactMethod
  fun launchAppPair(firstTarget: ReadableMap?, secondTarget: ReadableMap?, promise: Promise) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S_V2) {
      promise.resolve("requires-12l"); return
    }
    val source = reactApplicationContext.currentActivity
    if (source == null || firstTarget == null || secondTarget == null) {
      promise.resolve("unavailable"); return
    }
    worker.execute {
      try {
        val targets = listOf(firstTarget.toHashMap(), secondTarget.toHashMap())
        if (targets.any { it["kind"] == "builtin" && it["id"] == "tonsu-video" }) {
          promise.resolve("video-blocked"); return@execute
        }
        val components = targets.mapNotNull(::pairComponent)
        if (components.size != 2) {
          promise.resolve("unavailable"); return@execute
        }
        val (first, second) = components
        if (first.packageName == second.packageName) {
          promise.resolve("duplicate"); return@execute
        }
        val infos = components.mapNotNull(::pairActivity)
        if (infos.size != 2) {
          promise.resolve("unavailable"); return@execute
        }
        if (infos.any { it.packageName != context.packageName && isVideoRestricted(it) }) {
          promise.resolve("video-blocked"); return@execute
        }
        val intents = components.map {
          if (it.packageName == context.packageName) Intent().setComponent(it).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          else Intent.makeMainActivity(it).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        intents[1].addFlags(Intent.FLAG_ACTIVITY_LAUNCH_ADJACENT)
        source.runOnUiThread {
          if (reactApplicationContext.currentActivity !== source || source.isFinishing || source.isDestroyed ||
            !source.hasWindowFocus() || reactApplicationContext.lifecycleState != LifecycleState.RESUMED) {
            promise.resolve("unavailable"); return@runOnUiThread
          }
          // Keep both requests in one foreground callback. Android chooses the split stages and can
          // ignore adjacency. A returned startActivity call only confirms that the request was sent.
          var firstRequested = false
          try {
            if (BuildConfig.DEBUG) Log.i("TonsuAppPair", "Request first=$first adjacent=$second")
            source.startActivity(intents[0])
            firstRequested = true
            source.startActivity(intents[1])
            promise.resolve("requested")
          } catch (error: RuntimeException) {
            Log.w("TonsuAppPair", "Activity launch failed", error)
            // Leave the first task alone when the second request fails.
            promise.resolve(if (firstRequested) "first-requested" else "unavailable")
          }
        }
      } catch (error: RuntimeException) {
        Log.w("TonsuAppPair", "Unable to validate launch targets", error)
        promise.resolve("unavailable")
      }
    }
  }

  @ReactMethod
  fun readAppPairs(promise: Promise) {
    worker.execute {
      try {
        promise.resolve(appPairs.readFully().toString(Charsets.UTF_8))
      } catch (error: FileNotFoundException) {
        if (appPairs.baseFile.exists()) promise.reject("APP_PAIRS_READ_FAILED", error)
        else promise.resolve(null)
      } catch (error: Exception) {
        promise.reject("APP_PAIRS_READ_FAILED", error)
      }
    }
  }

  @ReactMethod
  fun writeAppPairs(value: String, promise: Promise) {
    worker.execute {
      try {
        val stream = appPairs.startWrite()
        try {
          stream.write(value.toByteArray(Charsets.UTF_8))
          appPairs.finishWrite(stream)
        } catch (error: Exception) {
          appPairs.failWrite(stream)
          throw error
        }
        promise.resolve(null)
      } catch (error: Exception) {
        promise.reject("APP_PAIRS_SAVE_FAILED", error)
      }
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
