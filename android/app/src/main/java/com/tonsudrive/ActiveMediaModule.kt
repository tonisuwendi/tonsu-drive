package com.tonsudrive

import android.app.PendingIntent
import android.content.ComponentName
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.media.AudioAttributes
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSession
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.File
import java.util.UUID
import java.util.concurrent.Executors

/**
 * Observes external Android MediaSessions only.
 * Tonsu Drive's own internal Media3 session is intentionally excluded here so
 * internal playback remains authoritative through PlaybackModule with zero duplication.
 *
 * Lightweight session-state observation stays registered across foreground/background
 * transitions (without decoding bitmaps or emitting JS events while stopped) so external
 * PLAYING -> STOPPED/PAUSED transitions are accurately tracked while external apps run.
 */
class ActiveMediaModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val handler = Handler(Looper.getMainLooper())
  private val manager = context.getSystemService(MediaSessionManager::class.java)
  private val component = ComponentName(context, MediaAccessService::class.java)
  private val worker = Executors.newSingleThreadExecutor()
  private val controllers = linkedMapOf<MediaSession.Token, Pair<MediaController, MediaController.Callback>>()
  private val identities = mutableMapOf<MediaSession.Token, String>()
  private var selected: MediaController? = null
  private var observing = false
  private var registered = false
  private var serviceListenerAttached = false
  @Volatile private var revision = 0
  private val serviceChange: () -> Unit = {
    handler.post {
      if (!authorized() || !MediaAccessService.connected) {
        val wasAuthorized = authorized()
        detach(clearHistory = !wasAuthorized)
        if (observing) publish(if (wasAuthorized) "unavailable" else "permission-required")
      } else {
        refresh(reconcileAfterGap = true)
      }
    }
  }
  private val sessionsChanged = MediaSessionManager.OnActiveSessionsChangedListener {
    refresh(reconcileAfterGap = false)
  }
  private val cache by lazy { File(context.cacheDir, "media-art").apply { mkdirs() } }
  private val iconCache by lazy { File(context.cacheDir, "media-app-icons").apply { mkdirs() } }

  override fun getName() = "ActiveMedia"

  private fun authorized() = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners")
    ?.split(':')?.any { ComponentName.unflattenFromString(it) == component } == true

  private fun isExternalController(controller: MediaController): Boolean =
    controller.packageName != context.packageName

  private fun mapPlaybackPhase(state: Int?): SessionPhase = when (state) {
    PlaybackState.STATE_PLAYING -> SessionPhase.PLAYING
    PlaybackState.STATE_BUFFERING,
    PlaybackState.STATE_CONNECTING,
    PlaybackState.STATE_FAST_FORWARDING,
    PlaybackState.STATE_REWINDING,
    PlaybackState.STATE_SKIPPING_TO_NEXT,
    PlaybackState.STATE_SKIPPING_TO_PREVIOUS,
    PlaybackState.STATE_SKIPPING_TO_QUEUE_ITEM -> SessionPhase.BUFFERING
    PlaybackState.STATE_PAUSED -> SessionPhase.PAUSED
    PlaybackState.STATE_STOPPED -> SessionPhase.STOPPED
    else -> SessionPhase.OTHER
  }

  private fun isNonMediaAudioUsage(controller: MediaController): Boolean {
    val usage = runCatching { controller.playbackInfo.audioAttributes?.usage }.getOrNull() ?: return false
    if (usage == AudioAttributes.USAGE_VOICE_COMMUNICATION ||
      usage == AudioAttributes.USAGE_VOICE_COMMUNICATION_SIGNALLING ||
      usage == AudioAttributes.USAGE_ALARM ||
      usage == AudioAttributes.USAGE_NOTIFICATION ||
      usage == AudioAttributes.USAGE_NOTIFICATION_RINGTONE ||
      usage == AudioAttributes.USAGE_NOTIFICATION_EVENT
    ) {
      return true
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && usage == AudioAttributes.USAGE_ASSISTANT) {
      return true
    }
    return false
  }

  private fun MediaMetadata.firstNonBlank(vararg keys: String): String? =
    keys.asSequence()
      .mapNotNull { getString(it)?.trim() }
      .firstOrNull { it.isNotEmpty() }

  private fun hasMetadataArtwork(metadata: MediaMetadata?): Boolean {
    if (metadata == null) return false
    val bitmap = metadata.getBitmap(MediaMetadata.METADATA_KEY_ART)
      ?: metadata.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART)
      ?: metadata.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON)
    if (bitmap != null && !bitmap.isRecycled) return true
    return listOf(
      MediaMetadata.METADATA_KEY_ART_URI,
      MediaMetadata.METADATA_KEY_ALBUM_ART_URI,
      MediaMetadata.METADATA_KEY_DISPLAY_ICON_URI,
    ).any { !metadata.getString(it).isNullOrBlank() }
  }

  private fun hasMeaningfulMetadata(metadata: MediaMetadata?): Boolean {
    if (metadata == null) return false
    val hasText = metadata.firstNonBlank(
      MediaMetadata.METADATA_KEY_TITLE,
      MediaMetadata.METADATA_KEY_DISPLAY_TITLE,
      MediaMetadata.METADATA_KEY_ARTIST,
      MediaMetadata.METADATA_KEY_ALBUM_ARTIST,
      MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE,
      MediaMetadata.METADATA_KEY_ALBUM,
    ) != null
    if (hasText) return true
    if (metadata.getLong(MediaMetadata.METADATA_KEY_DURATION) > 0L) return true
    return hasMetadataArtwork(metadata)
  }

  private fun hasTransportActions(actions: Long): Boolean =
    (actions and SUPPORTED_TRANSPORT_MASK) != 0L

  @ReactMethod fun addListener(name: String) {}
  @ReactMethod fun removeListeners(count: Int) {}

  @ReactMethod fun start() {
    handler.post {
      observing = true
      if (!serviceListenerAttached) {
        MediaAccessService.changes.add(serviceChange)
        serviceListenerAttached = true
      }
      refresh(reconcileAfterGap = !registered)
    }
  }

  @ReactMethod fun stop() {
    handler.post {
      observing = false
      // Cancel any in-flight bitmap publish so no event emits after stop(), while keeping
      // lightweight native session callbacks attached for accurate background recency tracking.
      revision++
    }
  }

  @ReactMethod fun refreshSessions() {
    handler.post {
      if (observing) refresh(reconcileAfterGap = false)
    }
  }

  @ReactMethod fun hasNotificationAccess(promise: Promise) {
    promise.resolve(authorized())
  }

  @ReactMethod fun openAccessSettings(promise: Promise) {
    handler.post {
      try {
        context.startActivity(
          Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
        promise.resolve(true)
      } catch (_: RuntimeException) {
        promise.resolve(false)
      }
    }
  }

  private fun detach(clearHistory: Boolean) {
    if (registered) {
      runCatching { manager.removeOnActiveSessionsChangedListener(sessionsChanged) }
    }
    registered = false
    controllers.values.forEach { (controller, callback) ->
      runCatching { controller.unregisterCallback(callback) }
    }
    controllers.clear()
    identities.clear()
    selected = null
    if (clearHistory) {
      synchronized(activityHistory) { activityHistory.clear() }
    }
  }

  private fun refresh(reconcileAfterGap: Boolean) {
    if (!authorized()) {
      detach(clearHistory = true)
      if (observing) publish("permission-required")
      return
    }
    if (!MediaAccessService.connected) {
      detach(clearHistory = false)
      if (observing) publish("unavailable")
      return
    }
    try {
      val wasRegistered = registered
      if (!registered) {
        manager.addOnActiveSessionsChangedListener(sessionsChanged, component, handler)
        registered = true
      }
      // Exclude Tonsu Drive's own internal Media3 session to prevent duplicate state or feedback loops.
      val active = manager.getActiveSessions(component).filter(::isExternalController)
      val activeTokens = active.mapTo(mutableSetOf()) { it.sessionToken }
      controllers.keys.filter { it !in activeTokens }.toList().forEach { token ->
        controllers.remove(token)?.let { runCatching { it.first.unregisterCallback(it.second) } }
        identities.remove(token)
      }
      synchronized(activityHistory) {
        activityHistory.keys.retainAll(activeTokens)
      }
      active.forEach { controller ->
        val token = controller.sessionToken
        if (!controllers.containsKey(token)) {
          identities.getOrPut(token) { UUID.randomUUID().toString() }
          val callback = object : MediaController.Callback() {
            override fun onMetadataChanged(metadata: MediaMetadata?) {
              if (controllers[token]?.second !== this) return
              choose(reconcileAfterGap = false)
            }

            override fun onPlaybackStateChanged(state: PlaybackState?) {
              if (controllers[token]?.second !== this) return
              choose(reconcileAfterGap = false)
            }

            override fun onSessionDestroyed() {
              if (controllers[token]?.second !== this) return
              controllers.remove(token)?.let { runCatching { it.first.unregisterCallback(it.second) } }
              identities.remove(token)
              synchronized(activityHistory) { activityHistory.remove(token) }
              choose(reconcileAfterGap = false)
            }
          }
          controllers[token] = controller to callback
          controller.registerCallback(callback, handler)
        }
      }
      choose(reconcileAfterGap = reconcileAfterGap || !wasRegistered)
    } catch (_: RuntimeException) {
      val stillAuthorized = authorized()
      detach(clearHistory = !stillAuthorized)
      if (observing) publish(if (stillAuthorized) "unavailable" else "permission-required")
    }
  }

  private fun choose(reconcileAfterGap: Boolean) {
    if (!authorized()) {
      refresh(reconcileAfterGap = false)
      return
    }
    val now = SystemClock.elapsedRealtime()
    val eligibleControllers = mutableListOf<Pair<MediaController, MediaCandidate>>()

    controllers.values.forEach { (controller, _) ->
      val token = controller.sessionToken
      val state = controller.playbackState
      val phase = mapPlaybackPhase(state?.state)
      val rawStateTime = state?.lastPositionUpdateTime ?: 0L

      val record = synchronized(activityHistory) {
        val next = updateSessionActivity(
          previous = activityHistory[token],
          phase = phase,
          rawStateUpdateTimeMs = rawStateTime,
          nowElapsedMs = now,
          reconcileAfterGap = reconcileAfterGap,
        )
        activityHistory[token] = next
        if (activityHistory.size > MAX_HISTORY_ENTRIES) {
          val activeTokens = controllers.keys
          activityHistory.keys.retainAll(activeTokens)
        }
        next
      }

      if (state == null) return@forEach
      val metadata = controller.metadata
      val durationMs = (metadata?.getLong(MediaMetadata.METADATA_KEY_DURATION) ?: 0L).coerceAtLeast(0L)
      val eligible = isSessionEligible(
        SessionEligibilityInput(
          packageName = controller.packageName.orEmpty(),
          ownPackageName = context.packageName,
          phase = phase,
          isNonMediaAudioUsage = isNonMediaAudioUsage(controller),
          hasMeaningfulMetadata = hasMeaningfulMetadata(metadata),
          hasTransportActions = hasTransportActions(state.actions),
          positionMs = state.position,
          durationMs = durationMs,
          lastPositionUpdateTimeMs = rawStateTime.takeIf { it in 1L..now } ?: 0L,
          hasObservedPlayback = record.hasObservedPlayback,
        )
      )
      if (eligible) {
        val id = identities[token] ?: return@forEach
        eligibleControllers.add(
          controller to MediaCandidate(
            id = id,
            phase = phase,
            lastActivityElapsedMs = record.lastActivityElapsedMs,
            hasObservedPlayback = record.hasObservedPlayback,
          )
        )
      }
    }

    val chosenId = selectMedia(
      eligibleControllers.map { it.second },
      selected?.let { identities[it.sessionToken] },
    )
    selected = eligibleControllers.find { it.second.id == chosenId }?.first
    if (observing) {
      publish(if (selected == null) "empty" else "ready")
    }
  }

  private fun publish(status: String) {
    val id = ++revision
    val controller = selected
    val metadata = controller?.metadata
    val state = controller?.playbackState
    val sessionId = controller?.let { identities[it.sessionToken] }
    val record = controller?.let { synchronized(activityHistory) { activityHistory[it.sessionToken] } }
    val now = SystemClock.elapsedRealtime()
    worker.execute {
      if (id != revision) return@execute
      val result = Arguments.createMap()
      result.putString("status", status)
      if (status == "ready" && controller != null && state != null) {
        val item = Arguments.createMap()
        item.putString("id", sessionId)
        item.putString("packageName", controller.packageName)
        try {
          val appInfo = context.packageManager.getApplicationInfo(controller.packageName, 0)
          item.putString("sourceLabel", context.packageManager.getApplicationLabel(appInfo).toString())
          appIconUri(controller.packageName, appInfo)?.let { item.putString("sourceIconUri", it) }
        } catch (_: RuntimeException) {
        } catch (_: android.content.pm.PackageManager.NameNotFoundException) {
        }
        item.putString(
          "title",
          metadata?.firstNonBlank(
            MediaMetadata.METADATA_KEY_TITLE,
            MediaMetadata.METADATA_KEY_DISPLAY_TITLE,
          )?.take(512),
        )
        item.putString(
          "artist",
          metadata?.firstNonBlank(
            MediaMetadata.METADATA_KEY_ARTIST,
            MediaMetadata.METADATA_KEY_ALBUM_ARTIST,
            MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE,
          )?.take(512),
        )
        item.putString("album", metadata?.firstNonBlank(MediaMetadata.METADATA_KEY_ALBUM)?.take(512))
        item.putDouble("duration", (metadata?.getLong(MediaMetadata.METADATA_KEY_DURATION) ?: 0).coerceAtLeast(0).toDouble())
        val phase = mapPlaybackPhase(state.state)
        val playbackLabel = when (phase) {
          SessionPhase.PLAYING -> "playing"
          SessionPhase.BUFFERING -> "buffering"
          SessionPhase.STOPPED -> "stopped"
          else -> "paused"
        }
        val playing = playbackLabel == "playing"
        item.putString("playback", playbackLabel)
        val position = if (state.position < 0) null else state.position + if (playing && state.lastPositionUpdateTime > 0) ((now - state.lastPositionUpdateTime).coerceAtLeast(0) * state.playbackSpeed).toLong() else 0
        if (position != null) item.putDouble("position", position.coerceAtLeast(0).toDouble())
        item.putDouble("speed", state.playbackSpeed.toDouble())
        item.putDouble("updatedAt", System.currentTimeMillis().toDouble())
        item.putDouble("lastActivityElapsedMs", (record?.lastActivityElapsedMs ?: 0L).toDouble())
        item.putBoolean("hasObservedPlayback", record?.hasObservedPlayback == true)
        val actions = Arguments.createArray()
        listOf(
          "play" to PlaybackState.ACTION_PLAY,
          "pause" to PlaybackState.ACTION_PAUSE,
          "previous" to PlaybackState.ACTION_SKIP_TO_PREVIOUS,
          "next" to PlaybackState.ACTION_SKIP_TO_NEXT,
          "seek" to PlaybackState.ACTION_SEEK_TO,
        ).forEach { (name, flag) ->
          if (state.actions and flag != 0L || (name in listOf("play", "pause") && state.actions and PlaybackState.ACTION_PLAY_PAUSE != 0L)) {
            actions.pushString(name)
          }
        }
        item.putArray("actions", actions)
        try { artwork(metadata, sessionId ?: "unknown")?.let { item.putString("artworkUri", it) } } catch (_: Exception) {}
        result.putMap("session", item)
      }
      handler.post {
        if (observing && id == revision && context.hasActiveReactInstance()) {
          context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("ActiveMediaChanged", result)
        }
      }
    }
  }

  private fun appIconUri(packageName: String, appInfo: android.content.pm.ApplicationInfo): String? {
    val safeName = packageName.replace(Regex("[^A-Za-z0-9._-]"), "_")
    val file = File(iconCache, "icon-$safeName.png")
    if (!file.exists()) {
      val drawable = runCatching { context.packageManager.getApplicationIcon(appInfo) }.getOrNull() ?: return null
      val bitmap = Bitmap.createBitmap(48, 48, Bitmap.Config.ARGB_8888)
      try {
        drawable.setBounds(0, 0, 48, 48)
        drawable.draw(Canvas(bitmap))
        file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
        iconCache.listFiles()?.sortedByDescending { it.lastModified() }?.drop(12)?.forEach { it.delete() }
      } catch (_: RuntimeException) {
        return null
      } finally {
        bitmap.recycle()
      }
    }
    return Uri.fromFile(file).toString()
  }

  private fun artwork(metadata: MediaMetadata?, identity: String): String? {
    if (metadata == null) return null
    val bitmap = metadata.getBitmap(MediaMetadata.METADATA_KEY_ART)
      ?: metadata.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART)
      ?: metadata.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON)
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
      .mapNotNull { metadata.getString(it) }
      .firstOrNull { Uri.parse(it).scheme in listOf("content", "file", "https", "http") }
  }

  @ReactMethod fun transport(id: String, action: String, promise: Promise) {
    handler.post {
      val controller = selected
      if (!observing || !authorized() || controller == null || identities[controller.sessionToken] != id) {
        promise.resolve(false); return@post
      }
      try {
        val flag = when (action) {
          "play" -> PlaybackState.ACTION_PLAY
          "pause" -> PlaybackState.ACTION_PAUSE
          "previous" -> PlaybackState.ACTION_SKIP_TO_PREVIOUS
          "next" -> PlaybackState.ACTION_SKIP_TO_NEXT
          else -> 0L
        }
        val supported = controller.playbackState?.actions ?: 0L
        if (flag == 0L || (supported and flag == 0L && !(action in listOf("play", "pause") && supported and PlaybackState.ACTION_PLAY_PAUSE != 0L))) {
          promise.resolve(false); return@post
        }
        when (action) {
          "play" -> controller.transportControls.play()
          "pause" -> controller.transportControls.pause()
          "previous" -> controller.transportControls.skipToPrevious()
          "next" -> controller.transportControls.skipToNext()
        }
        promise.resolve(true)
      } catch (_: RuntimeException) {
        promise.resolve(false); refresh(reconcileAfterGap = false)
      }
    }
  }

  @ReactMethod fun seekTo(id: String, positionMs: Double, promise: Promise) {
    handler.post {
      val controller = selected
      if (!observing || !authorized() || controller == null || identities[controller.sessionToken] != id || !positionMs.isFinite() || positionMs < 0) {
        promise.resolve(false); return@post
      }
      val supported = controller.playbackState?.actions ?: 0L
      if (supported and PlaybackState.ACTION_SEEK_TO == 0L) {
        promise.resolve(false); return@post
      }
      try {
        controller.transportControls.seekTo(positionMs.toLong())
        promise.resolve(true)
      } catch (_: RuntimeException) {
        promise.resolve(false); refresh(reconcileAfterGap = false)
      }
    }
  }

  @ReactMethod fun openSession(id: String, promise: Promise) {
    handler.post {
      val controller = selected
      if (!observing || !authorized() || controller == null || identities[controller.sessionToken] != id) {
        promise.resolve(false); return@post
      }
      try {
        val sessionIntent = controller.sessionActivity
        if (sessionIntent != null) {
          sessionIntent.send()
          promise.resolve(true)
          return@post
        }
      } catch (_: PendingIntent.CanceledException) {
      } catch (_: RuntimeException) {
      }
      try {
        val launch = context.packageManager.getLaunchIntentForPackage(controller.packageName)
        if (launch != null) {
          launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          context.startActivity(launch)
          promise.resolve(true)
          return@post
        }
      } catch (_: RuntimeException) {
      }
      promise.resolve(false)
    }
  }

  override fun invalidate() {
    handler.post {
      observing = false
      detach(clearHistory = false)
      if (serviceListenerAttached) {
        MediaAccessService.changes.remove(serviceChange)
        serviceListenerAttached = false
      }
      revision++
      worker.shutdown()
    }
    super.invalidate()
  }

  companion object {
    private const val MAX_HISTORY_ENTRIES = 32
    private const val SUPPORTED_TRANSPORT_MASK =
      PlaybackState.ACTION_PLAY or
        PlaybackState.ACTION_PAUSE or
        PlaybackState.ACTION_PLAY_PAUSE or
        PlaybackState.ACTION_SKIP_TO_NEXT or
        PlaybackState.ACTION_SKIP_TO_PREVIOUS or
        PlaybackState.ACTION_SEEK_TO

    // Bounded process-scoped monotonic recency history pruned to active session tokens on every refresh.
    private val activityHistory = mutableMapOf<MediaSession.Token, SessionActivityRecord>()
  }
}
