package com.tonsudrive

import android.graphics.SurfaceTexture
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.Surface
import android.view.TextureView
import android.view.View
import android.widget.FrameLayout
import android.widget.ImageView
import androidx.annotation.OptIn
import androidx.annotation.RawRes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.PlayerMessage
import androidx.media3.exoplayer.analytics.AnalyticsListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.uimanager.events.Event

internal object StartupVideoRegistry {
  @RawRes
  fun resourceFor(asset: String?): Int? = when (asset) {
    "bmw_startup_night_on" -> R.raw.bmw_startup_night_on
    "bmw_startup_night_off" -> R.raw.bmw_startup_night_off
    "bmw_startup_day_on" -> R.raw.bmw_startup_day_on
    "bmw_startup_day_off" -> R.raw.bmw_startup_day_off
    else -> null
  }
}

internal class StartupVideoManager : SimpleViewManager<StartupVideoView>() {
  override fun getName() = "TonsuStartupVideo"

  override fun createViewInstance(context: ThemedReactContext) = StartupVideoView(context)

  @ReactProp(name = "asset")
  fun setAsset(view: StartupVideoView, asset: String?) { view.asset = asset }

  @ReactProp(name = "windowId")
  fun setWindowId(view: StartupVideoView, id: Int) { view.windowId = id }

  @ReactProp(name = "runId")
  fun setRunId(view: StartupVideoView, runId: Int) { view.runId = runId }

  @ReactProp(name = "syncAtMs")
  fun setSyncAtMs(view: StartupVideoView, syncAtMs: Int) { view.syncAtMs = syncAtMs }

  @ReactProp(name = "wakeStartup")
  fun setWakeStartup(view: StartupVideoView, wakeStartup: Boolean) { view.wakeStartup = wakeStartup }

  override fun onAfterUpdateTransaction(view: StartupVideoView) {
    super.onAfterUpdateTransaction(view)
    view.registerWindow()
    view.prepareIfAttached()
  }

  override fun getExportedCustomDirectEventTypeConstants() = StartupPlaybackEvent.registration

  override fun onDropViewInstance(view: StartupVideoView) {
    view.dispose()
    super.onDropViewInstance(view)
  }
}

@OptIn(UnstableApi::class)
internal class StartupVideoView(private val reactContext: ThemedReactContext) :
  FrameLayout(reactContext), TextureView.SurfaceTextureListener {
  var windowId = 0
  var asset: String? = null
  var runId = 0
  var syncAtMs = 0

  private val texture = TextureView(context).apply {
    surfaceTextureListener = this@StartupVideoView
  }
  var wakeStartup = false
    set(value) {
      field = value
      // Leave the existing Showroom artwork visible until the wake texture has a frame.
      texture.isOpaque = !value
    }

  private val still = ImageView(context).apply {
    scaleType = ImageView.ScaleType.FIT_XY
    visibility = INVISIBLE
  }
  private var player: ExoPlayer? = null
  private var videoSurface: Surface? = null
  private var listener: Player.Listener? = null
  private var anchor: PlayerMessage? = null
  private var startedRun = 0
  private var preparedAt = 0L
  private var firstFrameAt = 0L
  private var wakePlaybackLogged = false
  private var decoderRendered = false
  private var textureUpdated = false
  private var done = false
  private var powerPosition: Long? = null
  private var resumePosition = 0L
  private val diagnostics get() = (context.applicationContext as MainApplication).lifecycleDiagnostics

  private val end = Runnable { complete() }

  init {
    addView(texture, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    addView(still, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }

  fun prepareIfAttached() {
    if (done || powerPosition != null || player != null || !isAttachedToWindow || windowVisibility != VISIBLE || runId <= 0) return
    if ((wakeStartup || resumePosition > 0) && !hasWindowFocus()) {
      startedRun = runId
      fail("dashboard lost window focus")
      return
    }
    val target = texture.surfaceTexture ?: return
    startedRun = runId
    val resource = StartupVideoRegistry.resourceFor(asset)
    if (resource == null) {
      fail("cinematic asset unavailable")
      return
    }

    preparedAt = SystemClock.elapsedRealtime()
    try {
      val exo = dashboardVideoPlayer(context, wakeStartup)
      player = exo
      videoSurface = Surface(target)
      exo.setVideoSurface(videoSurface)
      listener = object : Player.Listener {
        override fun onRenderedFirstFrame() {
          if (player !== exo) return
          decoderRendered = true
          startAfterFirstFrame()
        }

        override fun onIsPlayingChanged(isPlaying: Boolean) {
          if (player === exo && firstFrameAt != 0L && exo.playbackState != Player.STATE_ENDED) {
            if (wakeStartup && isPlaying && !wakePlaybackLogged) {
              wakePlaybackLogged = true
              val now = SystemClock.elapsedRealtime()
              recordWakeTiming(
                "Wake video playback started",
                "Prepare to playback ${now - preparedAt} ms · First frame to playback ${now - firstFrameAt} ms",
              )
            }
            emitClock(exo)
          }
        }

        override fun onPlaybackStateChanged(playbackState: Int) {
          if (player === exo && playbackState == Player.STATE_ENDED) {
            // Let the final buffer latch to the TextureView before copying it.
            postOnAnimation(end)
          }
        }

        override fun onPlayerError(error: PlaybackException) {
          if (player !== exo) return
          Log.w(TAG, "run=$startedRun asset=$asset playback failed", error)
          fail("cinematic playback failed (${error.errorCodeName})")
        }
      }.also(exo::addListener)
      if (BuildConfig.DEBUG) {
        exo.addAnalyticsListener(object : AnalyticsListener {
          override fun onVideoDecoderInitialized(
            eventTime: AnalyticsListener.EventTime,
            decoderName: String,
            initializedTimestampMs: Long,
            initializationDurationMs: Long,
          ) {
            Log.d(TAG, "run=$startedRun asset=$asset decoder=$decoderName initMs=$initializationDurationMs")
          }
        })
      }

      exo.setMediaItem(rawVideo(context, resource), resumePosition)
      exo.prepare()
    } catch (failure: Exception) {
      Log.w(TAG, "run=$startedRun asset=$asset preparation failed", failure)
      fail("cinematic preparation failed")
    }
  }

  private fun startAfterFirstFrame() {
    val active = player ?: return
    if (!decoderRendered || !textureUpdated || firstFrameAt != 0L) return
    if ((wakeStartup || resumePosition > 0) && !hasWindowFocus()) {
      fail("dashboard lost window focus")
      return
    }
    firstFrameAt = SystemClock.elapsedRealtime()
    if (wakeStartup) {
      recordWakeTiming("Wake video first frame", "Prepare to first frame ${firstFrameAt - preparedAt} ms")
    }
    if (BuildConfig.DEBUG) Log.d(TAG, "run=$startedRun asset=$asset firstFrameMs=${firstFrameAt - preparedAt}")
    if (resumePosition > 0) {
      diagnostics.recordWakeStartup(
        "Startup recovery video frame", "Window $windowId · Position ${active.currentPosition} ms",
      )
      still.visibility = INVISIBLE
      still.setImageDrawable(null)
    }
    emit("ready")
    // Correct any clock drift before Showroom shading and the HUD entrances begin.
    if (syncAtMs > resumePosition) {
      anchor = active.createMessage { _, _ -> if (player === active) emitClock(active) }
        .setLooper(Looper.getMainLooper())
        .setPosition(syncAtMs.toLong())
        .send()
    }
    active.play()
  }

  private fun emitClock(active: ExoPlayer) {
    emit("clock") {
      putDouble("positionMs", active.currentPosition.toDouble())
      putDouble("sampledAtMs", System.currentTimeMillis().toDouble())
      putBoolean("advancing", active.isPlaying)
    }
  }

  fun registerWindow() {
    if (isAttachedToWindow) MainActivity.findWindow(windowId)?.startupVideo = this
  }

  fun pauseForPower(id: Int): Long? {
    if (id != startedRun || done || firstFrameAt == 0L) return null
    val active = player ?: return null
    val position = active.currentPosition
    if (position <= 0 || position >= active.duration || active.playbackState == Player.STATE_ENDED) return null

    powerPosition = position
    active.pause()
    if (texture.isAvailable) {
      runCatching { texture.getBitmap(1280, 720) }.getOrNull()?.let {
        still.setImageBitmap(it)
        still.visibility = VISIBLE
      }
    }
    texture.isOpaque = false
    releasePlayer("non-interactive interruption")
    return position
  }

  fun resumeAfterPower(id: Int): Boolean {
    val saved = powerPosition ?: return false
    if (id != startedRun || done || !isAttachedToWindow || !hasWindowFocus()) return false
    resumePosition = saved
    powerPosition = null
    decoderRendered = false
    textureUpdated = false
    firstFrameAt = 0L
    prepareIfAttached()
    return !done
  }

  private fun preserveForPower(): Boolean {
    if (powerPosition != null) return true
    diagnostics.witnessStartupPower()
    return powerPosition != null
  }

  private fun complete() {
    if (done || player == null) return
    // Keep one frame while RN removes the overlay or the Showroom decoder opens.
    val captureAt = SystemClock.elapsedRealtime()
    val finalFrame = runCatching { texture.getBitmap(1280, 720) }.getOrNull()
    if (finalFrame == null) {
      fail("cinematic final frame unavailable")
      return
    }
    still.setImageBitmap(finalFrame)
    still.visibility = VISIBLE
    if (BuildConfig.DEBUG) Log.d(TAG, "run=$startedRun finalFrameCopyMs=${SystemClock.elapsedRealtime() - captureAt}")
    done = true
    releasePlayer("ended")
    removeView(texture)
    emit("ended")
  }

  private fun fail(reason: String) {
    if (done) return
    done = true
    releasePlayer(reason)
    still.setImageDrawable(null)
    emit("error") { putString("reason", reason) }
  }

  fun dispose() {
    MainActivity.findWindow(windowId)?.let {
      if (it.startupVideo === this) it.startupVideo = null
    }
    done = true
    powerPosition = null
    releasePlayer("removed")
    texture.surfaceTextureListener = null
    still.setImageDrawable(null)
  }

  private fun releasePlayer(reason: String) {
    removeCallbacks(end)
    anchor?.cancel()
    anchor = null
    val active = player
    player = null
    if (active != null) {
      listener?.let(active::removeListener)
      val counters = if (BuildConfig.DEBUG) active.videoDecoderCounters else null
      val releaseAt = SystemClock.elapsedRealtime()
      try {
        active.release()
      } catch (failure: Exception) {
        Log.w(TAG, "run=$startedRun player release failed", failure)
      }
      if (BuildConfig.DEBUG) {
        counters?.ensureUpdated()
        Log.d(TAG, "run=$startedRun asset=$asset released=$reason elapsedMs=${SystemClock.elapsedRealtime() - preparedAt} " +
          "releaseMs=${SystemClock.elapsedRealtime() - releaseAt} rendered=${counters?.renderedOutputBufferCount} " +
          "dropped=${counters?.droppedBufferCount} maxDropped=${counters?.maxConsecutiveDroppedBufferCount}")
      }
    }
    listener = null
    videoSurface?.release()
    videoSurface = null
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    registerWindow()
    prepareIfAttached()
  }

  override fun onWindowFocusChanged(hasWindowFocus: Boolean) {
    super.onWindowFocusChanged(hasWindowFocus)
    if (!hasWindowFocus && runId > 0 && !done && !preserveForPower() &&
      (wakeStartup || resumePosition > 0)
    ) {
      startedRun = runId
      fail("dashboard lost window focus")
    }
  }

  override fun onWindowVisibilityChanged(visibility: Int) {
    super.onWindowVisibilityChanged(visibility)
    if (visibility == VISIBLE) prepareIfAttached()
    else if (player != null && !preserveForPower()) fail("app left foreground")
    else if (done) still.setImageDrawable(null)
  }

  override fun onDetachedFromWindow() {
    if (powerPosition != null) diagnostics.rejectStartupRecovery("Cinematic view detached", windowId)
    if (player != null) fail("cinematic surface detached")
    dispose()
    super.onDetachedFromWindow()
  }

  override fun onSurfaceTextureAvailable(surface: SurfaceTexture, width: Int, height: Int) = prepareIfAttached()

  override fun onSurfaceTextureSizeChanged(surface: SurfaceTexture, width: Int, height: Int) = Unit

  override fun onSurfaceTextureDestroyed(surface: SurfaceTexture): Boolean {
    if (player != null && !preserveForPower()) fail("cinematic surface lost")
    return true
  }

  override fun onSurfaceTextureUpdated(surface: SurfaceTexture) {
    if (player == null || textureUpdated) return
    textureUpdated = true
    startAfterFirstFrame()
  }

  private fun recordWakeTiming(name: String, detail: String) {
    (context.applicationContext as? MainApplication)?.lifecycleDiagnostics?.record(name, detail)
  }

  private fun emit(kind: String, details: WritableMap.() -> Unit = {}) {
    emitStartupPlayback(reactContext, this, startedRun, kind, details)
  }

  companion object {
    private const val TAG = "StartupVideo"
  }
}

internal fun emitStartupPlayback(
  context: ThemedReactContext,
  view: View,
  runId: Int,
  kind: String,
  details: WritableMap.() -> Unit = {},
) {
  val dispatcher = UIManagerHelper.getEventDispatcher(context) ?: return
  val payload = Arguments.createMap().apply {
    putInt("runId", runId)
    putString("kind", kind)
    details()
  }
  dispatcher.dispatchEvent(StartupPlaybackEvent(UIManagerHelper.getSurfaceId(view), view.id, payload))
}

internal class StartupPlaybackEvent(surface: Int, tag: Int, private val payload: WritableMap) :
  Event<StartupPlaybackEvent>(surface, tag) {
  override fun getEventName() = NAME
  override fun canCoalesce() = false
  override fun getEventData() = payload

  companion object {
    private const val NAME = "topStartupPlayback"
    val registration = mapOf(NAME to mapOf("registrationName" to "onStartupPlayback"))
  }
}
