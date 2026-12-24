package com.tonsudrive

import android.content.ComponentName
import android.content.Intent
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.graphics.Bitmap
import android.net.Uri
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.File
import java.util.UUID
import java.util.concurrent.Executors

class ActiveMediaModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val handler = Handler(Looper.getMainLooper())
  private val manager = context.getSystemService(MediaSessionManager::class.java)
  private val component = ComponentName(context, MediaAccessService::class.java)
  private val worker = Executors.newSingleThreadExecutor()
  private val controllers = linkedMapOf<android.media.session.MediaSession.Token, Pair<MediaController, MediaController.Callback>>()
  private val identities = mutableMapOf<android.media.session.MediaSession.Token, String>()
  private val relevance = mutableMapOf<android.media.session.MediaSession.Token, Long>()
  private val lastStates = mutableMapOf<android.media.session.MediaSession.Token, Int>()
  private var selected: MediaController? = null
  private var observing = false
  private var registered = false
  @Volatile private var revision = 0
  private val serviceChange: () -> Unit = { handler.post { if (observing) refresh() } }
  private val sessionsChanged = MediaSessionManager.OnActiveSessionsChangedListener { if (observing) refresh() }
  private val cache by lazy { File(context.cacheDir, "media-art").apply { mkdirs() } }
  override fun getName() = "ActiveMedia"
  private fun authorized() = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners")
    ?.split(':')?.any { ComponentName.unflattenFromString(it) == component } == true
  @ReactMethod fun addListener(name: String) {}
  @ReactMethod fun removeListeners(count: Int) {}
  @ReactMethod fun start() { handler.post { observing = true; MediaAccessService.changes.add(serviceChange); refresh() } }
  @ReactMethod fun stop() { handler.post { observing = false; detach(); MediaAccessService.changes.remove(serviceChange); revision++ } }
  @ReactMethod fun refreshSessions() { handler.post { if (observing) refresh() } }
  @ReactMethod fun hasNotificationAccess(promise: Promise) { promise.resolve(authorized()) }
  @ReactMethod fun openAccessSettings(promise: Promise) {
    handler.post {
      try { context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); promise.resolve(true) }
      catch (_: RuntimeException) { promise.resolve(false) }
    }
  }
  private fun detach() {
    if (registered) manager.removeOnActiveSessionsChangedListener(sessionsChanged)
    registered = false
    controllers.values.forEach { (controller, callback) -> controller.unregisterCallback(callback) }
    controllers.clear(); selected = null
  }
  private fun refresh() {
    if (!authorized()) { detach(); publish("permission-required"); return }
    if (!MediaAccessService.connected) { detach(); publish("unavailable"); return }
    try {
      if (!registered) { manager.addOnActiveSessionsChangedListener(sessionsChanged, component, handler); registered = true }
      val active = manager.getActiveSessions(component)
      controllers.keys.filter { token -> active.none { it.sessionToken == token } }.toList().forEach { token ->
        controllers.remove(token)?.let { it.first.unregisterCallback(it.second) }; identities.remove(token)
      }
      active.forEach { controller ->
        val token = controller.sessionToken
        if (!controllers.containsKey(token)) {
          identities.getOrPut(token) { UUID.randomUUID().toString() }
          val callback = object : MediaController.Callback() {
            override fun onMetadataChanged(metadata: MediaMetadata?) { choose() }
            override fun onPlaybackStateChanged(state: PlaybackState?) { choose() }
            override fun onSessionDestroyed() { controllers.remove(token)?.let { it.first.unregisterCallback(it.second) }; identities.remove(token); choose() }
          }
          controllers[token] = controller to callback; controller.registerCallback(callback, handler)
        }
      }
      choose()
    } catch (_: RuntimeException) { detach(); publish(if (authorized()) "unavailable" else "permission-required") }
  }
  private fun choose() {
    if (!observing) return
    if (!authorized()) { refresh(); return }
    val suitable = controllers.values.map { it.first }.filter { it.playbackState?.state in listOf(PlaybackState.STATE_PLAYING, PlaybackState.STATE_PAUSED) }
    controllers.values.forEach { (controller, _) ->
      val state = controller.playbackState
      val token = controller.sessionToken
      if (state != null && lastStates[token] != state.state) {
        relevance[token] = state.lastPositionUpdateTime
        lastStates[token] = state.state
      }
    }
    relevance.keys.retainAll(controllers.keys); lastStates.keys.retainAll(controllers.keys)
    val chosenId = selectMedia(suitable.map { MediaCandidate(identities[it.sessionToken]!!, it.playbackState?.state == PlaybackState.STATE_PLAYING, relevance[it.sessionToken] ?: 0) }, selected?.let { identities[it.sessionToken] })
    selected = suitable.find { identities[it.sessionToken] == chosenId }
    publish(if (selected == null) "empty" else "ready")
  }
  private fun publish(status: String) {
    val id = ++revision
    val controller = selected
    val metadata = controller?.metadata
    val state = controller?.playbackState
    val sessionId = controller?.let { identities[it.sessionToken] }
    val now = SystemClock.elapsedRealtime()
    worker.execute {
      if (id != revision) return@execute
      val result = Arguments.createMap(); result.putString("status", status)
      if (status == "ready" && controller != null && state != null) {
        val item = Arguments.createMap()
        item.putString("id", sessionId); item.putString("packageName", controller.packageName)
        try { item.putString("sourceLabel", context.packageManager.getApplicationLabel(context.packageManager.getApplicationInfo(controller.packageName, 0)).toString()) } catch (_: RuntimeException) {} catch (_: android.content.pm.PackageManager.NameNotFoundException) {}
        item.putString("title", metadata?.getString(MediaMetadata.METADATA_KEY_TITLE)?.take(512))
        item.putString("artist", metadata?.getString(MediaMetadata.METADATA_KEY_ARTIST)?.take(512))
        item.putString("album", metadata?.getString(MediaMetadata.METADATA_KEY_ALBUM)?.take(512))
        item.putDouble("duration", (metadata?.getLong(MediaMetadata.METADATA_KEY_DURATION) ?: 0).coerceAtLeast(0).toDouble())
        val playing = state.state == PlaybackState.STATE_PLAYING
        item.putString("playback", if (playing) "playing" else "paused")
        val position = if (state.position < 0) null else state.position + if (playing && state.lastPositionUpdateTime > 0) ((now - state.lastPositionUpdateTime).coerceAtLeast(0) * state.playbackSpeed).toLong() else 0
        if (position != null) item.putDouble("position", position.coerceAtLeast(0).toDouble())
        item.putDouble("speed", state.playbackSpeed.toDouble()); item.putDouble("updatedAt", System.currentTimeMillis().toDouble())
        val actions = Arguments.createArray()
        listOf("play" to PlaybackState.ACTION_PLAY, "pause" to PlaybackState.ACTION_PAUSE, "previous" to PlaybackState.ACTION_SKIP_TO_PREVIOUS, "next" to PlaybackState.ACTION_SKIP_TO_NEXT).forEach { (name, flag) ->
          if (state.actions and flag != 0L || (name in listOf("play", "pause") && state.actions and PlaybackState.ACTION_PLAY_PAUSE != 0L)) actions.pushString(name)
        }
        item.putArray("actions", actions)
        try { artwork(metadata, sessionId ?: "unknown")?.let { item.putString("artworkUri", it) } } catch (_: Exception) {}
        result.putMap("session", item)
      }
      handler.post { if (observing && id == revision && context.hasActiveReactInstance()) context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit("ActiveMediaChanged", result) }
    }
  }
  private fun artwork(metadata: MediaMetadata?, identity: String): String? {
    if (metadata == null) return null
    val bitmap = metadata.getBitmap(MediaMetadata.METADATA_KEY_ART) ?: metadata.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART) ?: metadata.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON)
    if (bitmap != null && !bitmap.isRecycled) {
      val file = File(cache, "${identity}-${bitmap.generationId}-${bitmap.width}-${bitmap.height}.png")
      if (!file.exists()) {
        val ratio = minOf(1.0, 256.0 / maxOf(bitmap.width, bitmap.height))
        val scaled = Bitmap.createScaledBitmap(bitmap, maxOf(1, (bitmap.width * ratio).toInt()), maxOf(1, (bitmap.height * ratio).toInt()), true)
        try { file.outputStream().use { scaled.compress(Bitmap.CompressFormat.PNG, 100, it) } } finally { if (scaled !== bitmap) scaled.recycle() }
        cache.listFiles()?.sortedByDescending { it.lastModified() }?.drop(8)?.forEach { it.delete() }
      }
      return Uri.fromFile(file).toString()
    }
    return listOf(MediaMetadata.METADATA_KEY_ART_URI, MediaMetadata.METADATA_KEY_ALBUM_ART_URI, MediaMetadata.METADATA_KEY_DISPLAY_ICON_URI)
      .mapNotNull { metadata.getString(it) }.firstOrNull { Uri.parse(it).scheme in listOf("content", "file", "https", "http") }
  }
  @ReactMethod fun transport(id: String, action: String, promise: Promise) {
    handler.post {
      val controller = selected
      if (!observing || !authorized() || controller == null || identities[controller.sessionToken] != id) { promise.resolve(false); return@post }
      try {
        val flag = when(action) { "play" -> PlaybackState.ACTION_PLAY; "pause" -> PlaybackState.ACTION_PAUSE; "previous" -> PlaybackState.ACTION_SKIP_TO_PREVIOUS; "next" -> PlaybackState.ACTION_SKIP_TO_NEXT; else -> 0L }
        val supported = controller.playbackState?.actions ?: 0L
        if (flag == 0L || (supported and flag == 0L && !(action in listOf("play", "pause") && supported and PlaybackState.ACTION_PLAY_PAUSE != 0L))) { promise.resolve(false); return@post }
        when(action) { "play" -> controller.transportControls.play(); "pause" -> controller.transportControls.pause(); "previous" -> controller.transportControls.skipToPrevious(); "next" -> controller.transportControls.skipToNext() }
        promise.resolve(true)
      } catch (_: RuntimeException) { promise.resolve(false); refresh() }
    }
  }
  override fun invalidate() { handler.post { observing = false; detach(); MediaAccessService.changes.remove(serviceChange); revision++; worker.shutdown() }; super.invalidate() }
}
