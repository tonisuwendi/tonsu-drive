package com.tonsudrive

import android.content.Context
import android.graphics.SurfaceTexture
import android.net.Uri
import android.os.SystemClock
import android.util.Log
import android.view.TextureView
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.widget.FrameLayout
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.trackselection.DefaultTrackSelector
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp

class ShowroomLightingManager : SimpleViewManager<ShowroomLightingView>() {
  override fun getName() = "TonsuShowroomLighting"

  override fun createViewInstance(context: ThemedReactContext) = ShowroomLightingView(context)

  override fun onDropViewInstance(view: ShowroomLightingView) {
    view.dispose()
    super.onDropViewInstance(view)
  }

  @ReactProp(name = "artwork")
  fun setArtwork(view: ShowroomLightingView, artwork: String?) = view.setArtwork(artwork)

  @ReactProp(name = "theme")
  fun setTheme(view: ShowroomLightingView, theme: String?) = view.setDaylight(theme == "light")

  @ReactProp(name = "active", defaultBoolean = false)
  fun setActive(view: ShowroomLightingView, active: Boolean) = view.setActive(active)
}

/**
 * Hardware-decoded seamless Showroom lighting view.
 *
 * Plays widget-free 1280x720 H.264 24-second loops inside a TextureView layered
 * directly behind the live interactive dashboard widgets and directly above the
 * static approved Showroom artwork:
 * - Zero CPU per-frame image processing and zero React Native renders per frame.
 * - Starts invisible (alpha = 0f) and fades in smoothly only after the first video
 *   frame is rendered, eliminating black flashes on launch, theme switch, or resume.
 * - Immediately releases ExoPlayer & MediaCodec when paused, hidden, backgrounded,
 *   entering Driving Mode, switching vehicles, or disabling decorative lighting so
 *   zero background frames render and hardware decoder slots stay free for Tonsu Video.
 * - Never requests Android AudioFocus so Tonsu Music and media playback continue
 *   completely uninterrupted.
 * - Falls back gracefully to the underlying static Showroom artwork on any error.
 */
class ShowroomLightingView(context: Context) : FrameLayout(context), TextureView.SurfaceTextureListener {
  private val state = ShowroomPlaybackState()
  private val textureView = TextureView(context).apply {
    layoutParams = LayoutParams(MATCH_PARENT, MATCH_PARENT)
    isOpaque = false
    alpha = 0f
    surfaceTextureListener = this@ShowroomLightingView
  }

  private var player: ExoPlayer? = null
  private var playingKey: ShowroomLoopKey? = null
  private var initStartedAtMs: Long = 0L

  init {
    addView(textureView)
  }

  fun setArtwork(artwork: String?) {
    if (state.setArtwork(artwork)) {
      reconcilePlayback()
    }
  }

  fun setDaylight(day: Boolean) {
    if (state.setDaylight(day)) {
      reconcilePlayback()
    }
  }

  fun setActive(next: Boolean) {
    if (state.setActive(next)) {
      reconcilePlayback()
    }
  }

  fun dispose() {
    state.setActive(false)
    state.setVisible(false)
    releasePlayer(savePosition = false)
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    state.setHasSurface(textureView.isAvailable)
    reconcilePlayback()
  }

  override fun onVisibilityAggregated(isVisible: Boolean) {
    super.onVisibilityAggregated(isVisible)
    if (state.setVisible(isVisible)) {
      reconcilePlayback()
    }
  }

  override fun onDetachedFromWindow() {
    state.setVisible(false)
    state.setHasSurface(false)
    releasePlayer(savePosition = true)
    super.onDetachedFromWindow()
  }

  override fun onSurfaceTextureAvailable(surface: SurfaceTexture, width: Int, height: Int) {
    state.setHasSurface(true)
    reconcilePlayback()
  }

  override fun onSurfaceTextureSizeChanged(surface: SurfaceTexture, width: Int, height: Int) {
    // TextureView scales to MATCH_PARENT; ExoPlayer crop-scales cleanly to match coverArtwork.
  }

  override fun onSurfaceTextureDestroyed(surface: SurfaceTexture): Boolean {
    state.setHasSurface(false)
    releasePlayer(savePosition = true)
    return true
  }

  override fun onSurfaceTextureUpdated(surface: SurfaceTexture) = Unit

  private fun reconcilePlayback() {
    if (!state.shouldPlay()) {
      releasePlayer(savePosition = true)
      return
    }
    val key = state.currentKey() ?: run {
      releasePlayer(savePosition = false)
      return
    }
    if (player != null && playingKey == key) {
      return
    }
    startPlayback(key)
  }

  @OptIn(UnstableApi::class)
  private fun startPlayback(key: ShowroomLoopKey) {
    releasePlayer(savePosition = true)

    val resId = ShowroomLoopRegistry.resourceFor(key.artwork, key.daylight) ?: return
    val uri = Uri.parse("android.resource://${context.packageName}/$resId")
    initStartedAtMs = SystemClock.elapsedRealtime()

    try {
      val trackSelector = DefaultTrackSelector(context).apply {
        parameters = buildUponParameters()
          .setTrackTypeDisabled(C.TRACK_TYPE_AUDIO, true)
          .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true)
          .build()
      }
      // Compact local-APK buffer pool prevents ExoPlayer's default 50s network buffer allocation.
      val loadControl = DefaultLoadControl.Builder()
        .setBufferDurationsMs(
          /* minBufferMs = */ 1_500,
          /* maxBufferMs = */ 3_000,
          /* bufferForPlaybackMs = */ 250,
          /* bufferForPlaybackAfterRebufferMs = */ 500,
        )
        .setTargetBufferBytes(4 * 1024 * 1024)
        .setPrioritizeTimeOverSizeThresholds(false)
        .build()

      val exo = ExoPlayer.Builder(context)
        .setTrackSelector(trackSelector)
        .setLoadControl(loadControl)
        .setAudioAttributes(AudioAttributes.DEFAULT, /* handleAudioFocus = */ false)
        .setHandleAudioBecomingNoisy(false)
        .build()

      exo.volume = 0f
      exo.repeatMode = Player.REPEAT_MODE_ONE
      exo.videoScalingMode = C.VIDEO_SCALING_MODE_SCALE_TO_FIT_WITH_CROPPING
      exo.addListener(object : Player.Listener {
        private var firstFrameHandled = false

        override fun onRenderedFirstFrame() {
          if (player !== exo || playingKey != key || firstFrameHandled) return
          firstFrameHandled = true
          val initMs = SystemClock.elapsedRealtime() - initStartedAtMs
          Log.i(TAG, "First frame rendered for ${key.artwork}/${if (key.daylight) "day" else "night"} in ${initMs}ms")
          textureView.animate().cancel()
          textureView.animate()
            .alpha(1f)
            .setDuration(FADE_IN_MS)
            .start()
        }

        override fun onPlayerError(error: PlaybackException) {
          if (player !== exo) return
          Log.w(TAG, "Showroom lighting playback failed for $key; falling back to static artwork", error)
          state.markFailed(key)
          releasePlayer(savePosition = false)
        }
      })

      textureView.animate().cancel()
      textureView.alpha = 0f
      exo.setVideoTextureView(textureView)
      exo.setMediaItem(MediaItem.fromUri(uri))

      val resumeMs = state.savedPositionFor(key)
      if (resumeMs > 0L) {
        exo.seekTo(resumeMs)
      }
      exo.playWhenReady = true
      exo.prepare()

      player = exo
      playingKey = key
    } catch (t: Throwable) {
      Log.w(TAG, "Failed to initialize Showroom lighting player for $key; using static fallback", t)
      state.markFailed(key)
      releasePlayer(savePosition = false)
    }
  }

  private fun releasePlayer(savePosition: Boolean) {
    textureView.animate().cancel()
    textureView.alpha = 0f
    val activePlayer = player ?: return
    val key = playingKey
    if (savePosition && key != null) {
      try {
        val pos = activePlayer.currentPosition
        if (pos >= 0L) {
          state.recordPosition(key, pos)
        }
      } catch (_: Throwable) {
        // Ignore position read errors during teardown.
      }
    }
    player = null
    playingKey = null
    try {
      activePlayer.clearVideoTextureView(textureView)
      activePlayer.stop()
      activePlayer.release()
    } catch (t: Throwable) {
      Log.w(TAG, "Ignored error releasing Showroom ExoPlayer", t)
    }
  }

  companion object {
    private const val TAG = "ShowroomLighting"
    private const val FADE_IN_MS = 220L
  }
}
