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

  @ReactProp(name = "runId")
  fun setRunId(view: StartupVideoView, runId: Int) { view.runId = runId }

  @ReactProp(name = "syncAtMs")
  fun setSyncAtMs(view: StartupVideoView, syncAtMs: Int) { view.syncAtMs = syncAtMs }

  override fun onAfterUpdateTransaction(view: StartupVideoView) {
    super.onAfterUpdateTransaction(view)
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
  var asset: String? = null
  var runId = 0
  var syncAtMs = 0

  private val texture = TextureView(context).apply {
    surfaceTextureListener = this@StartupVideoView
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
  private var decoderRendered = false
  private var textureUpdated = false
  private var done = false

  private val end = Runnable { complete() }

  init {
    addView(texture, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    addView(still, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }

  fun prepareIfAttached() {
    if (done || player != null || !isAttachedToWindow || windowVisibility != VISIBLE || runId <= 0) return
    val target = texture.surfaceTexture ?: return
    startedRun = runId
    val resource = StartupVideoRegistry.resourceFor(asset)
    if (resource == null) {
      fail("cinematic asset unavailable")
      return
    }

    preparedAt = SystemClock.elapsedRealtime()
    try {
      val exo = dashboardVideoPlayer(context)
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

      exo.setMediaItem(rawVideo(context, resource))
      exo.prepare()
    } catch (failure: Exception) {
      Log.w(TAG, "run=$startedRun asset=$asset preparation failed", failure)
      fail("cinematic preparation failed")
    }
  }

  private fun startAfterFirstFrame() {
    val active = player ?: return
    if (!decoderRendered || !textureUpdated || firstFrameAt != 0L) return
    firstFrameAt = SystemClock.elapsedRealtime()
    if (BuildConfig.DEBUG) Log.d(TAG, "run=$startedRun asset=$asset firstFrameMs=${firstFrameAt - preparedAt}")
    emit("ready")
    // Correct any clock drift before Showroom shading and the HUD entrances begin.
    if (syncAtMs > 0) {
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
    done = true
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
    prepareIfAttached()
  }

  override fun onWindowVisibilityChanged(visibility: Int) {
    super.onWindowVisibilityChanged(visibility)
    if (visibility == VISIBLE) prepareIfAttached()
    else if (player != null) fail("app left foreground")
    else if (done) still.setImageDrawable(null)
  }

  override fun onDetachedFromWindow() {
    if (player != null) fail("cinematic surface detached")
    dispose()
    super.onDetachedFromWindow()
  }

  override fun onSurfaceTextureAvailable(surface: SurfaceTexture, width: Int, height: Int) = prepareIfAttached()

  override fun onSurfaceTextureSizeChanged(surface: SurfaceTexture, width: Int, height: Int) = Unit

  override fun onSurfaceTextureDestroyed(surface: SurfaceTexture): Boolean {
    if (player != null) fail("cinematic surface lost")
    return true
  }

  override fun onSurfaceTextureUpdated(surface: SurfaceTexture) {
    if (textureUpdated) return
    textureUpdated = true
    startAfterFirstFrame()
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
