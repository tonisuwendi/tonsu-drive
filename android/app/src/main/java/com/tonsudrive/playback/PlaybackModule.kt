package com.tonsudrive.playback

import android.content.ComponentName
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.media3.common.util.UnstableApi
import androidx.media3.session.MediaController
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionResult
import androidx.media3.session.SessionToken
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.tonsudrive.BuildConfig
import com.tonsudrive.MainActivity
import com.tonsudrive.PerformanceDiagnostics
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import java.util.concurrent.Executor

@UnstableApi
class PlaybackModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val main = Handler(Looper.getMainLooper())
  private val mainExecutor = Executor { main.post(it) }
  private var connection: ListenableFuture<MediaController>? = null
  private var listeners = 0
  private var calls = 0
  private var invalidated = false
  private val retireConnection = Runnable {
    if (listeners == 0 && calls == 0) releaseConnection()
  }

  override fun getName() = "TonsuPlayback"

  private val callback = object : MediaController.Listener {
    override fun onCustomCommand(controller: MediaController, command: SessionCommand, args: Bundle):
      ListenableFuture<SessionResult> {
      if (command == playbackSnapshot && listeners > 0 && isCurrent(controller)) emit(args)
      return Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
    }

    override fun onDisconnected(controller: MediaController) {
      if (isCurrent(controller)) {
        connection = null
        emit(Bundle().apply { putBoolean("disconnected", true) })
      }
    }
  }

  private fun isCurrent(controller: MediaController): Boolean {
    val current = connection ?: return false
    return current.isDone && runCatching { current.get() }.getOrNull() === controller
  }

  private fun connect(): ListenableFuture<MediaController> =
    connection ?: MediaController.Builder(context,
      SessionToken(context, ComponentName(context, TonsuPlaybackService::class.java)))
      .setApplicationLooper(Looper.getMainLooper()).setListener(callback).buildAsync().also { connection = it }

  @ReactMethod
  fun addListener(name: String) {
    if (name != EVENT) return
    main.post {
      if (invalidated) return@post
      listeners++
      if (listeners == 1) send(Bundle().apply { putString("action", "subscribe") }, null)
    }
  }

  @ReactMethod
  fun removeListeners(count: Int) {
    main.post {
      listeners = (listeners - count).coerceAtLeast(0)
      releaseIfIdle()
    }
  }

  @ReactMethod
  fun command(action: String, options: ReadableMap, promise: Promise) {
    val args = try {
      readArgs(action, options)
    } catch (_: RuntimeException) {
      promise.reject("invalid_playback_command", "Invalid playback command or queue size.")
      return
    }
    main.post {
      if (action == "state" && listeners > 0) args.putString("action", "subscribe")
      send(args, promise)
    }
  }

  private fun send(args: Bundle, promise: Promise?) {
    if (invalidated) {
      promise?.reject("playback_disconnected", "Playback controller is disconnected.")
      return
    }
    main.removeCallbacks(retireConnection)
    calls++
    val future = connect()
    future.addListener({
      try {
        val result = future.get().sendCustomCommand(playbackCommand, args)
        result.addListener({
          try {
            val response = result.get()
            if (response.resultCode != SessionResult.RESULT_SUCCESS) {
              promise?.reject("playback_command", "Playback command was refused.")
            } else {
              // State requests hydrate their caller. Only the service's broadcasts reach all roots.
              promise?.resolve(Arguments.fromBundle(response.extras))
            }
          } catch (error: Exception) {
            promise?.reject("playback_disconnected", "Unable to contact playback service.", error)
          } finally {
            calls--
            releaseIfIdle()
          }
        }, mainExecutor)
      } catch (error: Exception) {
        if (connection === future) connection = null
        promise?.reject("playback_disconnected", "Unable to connect to playback service.", error)
        calls--
        releaseIfIdle()
      }
    }, mainExecutor)
  }

  private fun emit(state: Bundle) {
    if (!context.hasActiveReactInstance()) return
    if (state.containsKey("progressPosition") &&
      (context.currentActivity as? MainActivity)?.visualsVisible != true) return
    if (BuildConfig.DEBUG) PerformanceDiagnostics.playbackEvent()
    context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit(EVENT, Arguments.fromBundle(state))
  }

  private fun releaseIfIdle() {
    if (listeners > 0 || calls > 0) return
    main.removeCallbacks(retireConnection)
    // Let Media3 consume the prepared player event and promote ongoing playback before unbinding.
    main.postDelayed(retireConnection, 1500)
  }

  private fun releaseConnection() {
    val current = connection
    connection = null
    current?.let(MediaController::releaseFuture)
  }

  override fun invalidate() {
    main.post {
      invalidated = true
      main.removeCallbacks(retireConnection)
      listeners = 0
      releaseConnection()
    }
    super.invalidate()
  }

  private fun readArgs(action: String, options: ReadableMap) = Bundle().apply {
    putString("action", action)
    when (action) {
      "replace", "insert", "append" -> {
        val rows = requireNotNull(options.getArray("entries"))
        require(rows.size() in 1..MAX_QUEUE)
        val ids = ArrayList<String>(rows.size())
        val sources = ArrayList<String>(rows.size())
        var characters = 0
        for (index in 0 until rows.size()) {
          val item = requireNotNull(rows.getMap(index))
          val id = requireNotNull(item.getString("mediaId"))
          val source = requireNotNull(item.getString("sourceId"))
          characters += id.length + source.length
          require(characters <= 220_000)
          ids.add(id)
          sources.add(source)
        }
        putStringArrayList("mediaIds", ids)
        putStringArrayList("sources", sources)
        if (action == "replace") {
          putInt("startIndex", options.getInt("startIndex"))
          if (options.hasKey("mode") && !options.isNull("mode")) {
            putString("mode", options.getString("mode"))
          }
        }
      }
      "setMode" -> putString("mode", requireNotNull(options.getString("mode")))
      "suspendVideo" -> Unit
      "setVideoSpeed" -> {
        putString("entryId", requireNotNull(options.getString("entryId")))
        putFloat("speed", options.getDouble("speed").toFloat())
      }
      "selectVideoTrack" -> {
        putString("entryId", requireNotNull(options.getString("entryId")))
        putInt("version", options.getInt("version"))
        putString("type", requireNotNull(options.getString("type")))
        putString("trackId", options.getString("trackId"))
      }
      "seek" -> putLong("position", options.getDouble("position").toLong())
      "repeat" -> putInt("mode", options.getInt("mode"))
      "shuffle" -> putBoolean("enabled", options.getBoolean("enabled"))
      "playVisibleVideo" -> putString("currentEntryId", requireNotNull(options.getString("currentEntryId")))
      "selectFromDashboard" -> {
        putString("entryId", requireNotNull(options.getString("entryId")))
        putString("mode", requireNotNull(options.getString("mode")))
      }
      "remove", "select" -> putString("entryId", options.getString("entryId"))
      "move" -> {
        putString("entryId", options.getString("entryId"))
        putInt("toIndex", options.getInt("toIndex"))
      }
      "queue" -> {
        putInt("offset", options.getInt("offset"))
        if (options.hasKey("effective") && !options.isNull("effective")) {
          putBoolean("effective", options.getBoolean("effective"))
        }
      }
    }
  }

  private companion object { const val EVENT = "TonsuPlaybackChanged" }
}
