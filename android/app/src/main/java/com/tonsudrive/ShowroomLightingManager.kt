package com.tonsudrive

import android.graphics.SurfaceTexture
import android.os.SystemClock
import android.util.Log
import android.view.Surface
import android.view.TextureView
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.widget.FrameLayout
import androidx.annotation.OptIn
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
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
  fun setArtwork(view: ShowroomLightingView, artwork: String?) { view.state.setArtwork(artwork) }

  @ReactProp(name = "theme")
  fun setTheme(view: ShowroomLightingView, theme: String?) { view.state.setDaylight(theme == "light") }

  @ReactProp(name = "active", defaultBoolean = false)
  fun setActive(view: ShowroomLightingView, active: Boolean) { view.state.setActive(active) }

  @ReactProp(name = "handoffRunId", defaultInt = 0)
  fun setHandoffRunId(view: ShowroomLightingView, runId: Int) { view.state.setHandoffRun(runId) }

  override fun onAfterUpdateTransaction(view: ShowroomLightingView) {
    super.onAfterUpdateTransaction(view)
    view.reconcilePlayback()
  }

  override fun getExportedCustomDirectEventTypeConstants() = StartupPlaybackEvent.registration
}

/** Renders the local Showroom loop over approved static artwork and below the live widgets. */
@OptIn(UnstableApi::class)
class ShowroomLightingView(private val reactContext: ThemedReactContext) :
  FrameLayout(reactContext), TextureView.SurfaceTextureListener {
  internal val state = ShowroomPlaybackState()

  private val textureView = TextureView(context).apply {
    layoutParams = LayoutParams(MATCH_PARENT, MATCH_PARENT)
    isOpaque = false
    alpha = 0f
    surfaceTextureListener = this@ShowroomLightingView
  }

  private var player: ExoPlayer? = null
  private var videoSurface: Surface? = null
  private var listener: Player.Listener? = null
  private var playingKey: ShowroomLoopKey? = null
  private var preparedForRun = 0
  private var decoderRendered = false
  private var textureUpdated = false
  private var reportedHandoff = false

  init {
    addView(textureView)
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
    if (state.setVisible(isVisible)) reconcilePlayback()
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

  override fun onSurfaceTextureSizeChanged(surface: SurfaceTexture, width: Int, height: Int) = Unit

  override fun onSurfaceTextureDestroyed(surface: SurfaceTexture): Boolean {
    state.setHasSurface(false)
    releasePlayer(savePosition = true)
    return true
  }

  override fun onSurfaceTextureUpdated(surface: SurfaceTexture) {
    if (textureUpdated) return
    textureUpdated = true
    reportHandoff()
  }

  internal fun reconcilePlayback() {
    val key = state.currentKey()
    if (key == null || !state.shouldPrepare()) {
      releasePlayer(savePosition = true)
      return
    }
    val active = player
    val incomingRun = state.handoffRunId
    if (active == null || playingKey != key || (incomingRun != 0 && incomingRun != preparedForRun)) {
      startPlayback(key)
    } else {
      active.playWhenReady = state.shouldAdvance()
      if (incomingRun == 0) preparedForRun = 0
    }
  }

  private fun startPlayback(key: ShowroomLoopKey) {
    releasePlayer(savePosition = true)
    val target = textureView.surfaceTexture ?: return
    val resource = ShowroomLoopRegistry.resourceFor(key.artwork, key.daylight) ?: return
    val startedAt = SystemClock.elapsedRealtime()
    preparedForRun = state.handoffRunId

    try {
      val exo = dashboardVideoPlayer(context)
      player = exo
      playingKey = key
      videoSurface = Surface(target)
      exo.setVideoSurface(videoSurface)
      exo.repeatMode = Player.REPEAT_MODE_ONE
      listener = object : Player.Listener {
        override fun onRenderedFirstFrame() {
          if (player !== exo || decoderRendered) return
          decoderRendered = true
          val initMs = SystemClock.elapsedRealtime() - startedAt
          Log.i(TAG, "First frame rendered for $key in ${initMs}ms (handoff=$preparedForRun)")
          if (state.handoffRunId != 0) {
            textureView.alpha = 1f
            reportHandoff()
          } else {
            textureView.animate().alpha(1f).setDuration(FADE_IN_MS).start()
          }
        }

        override fun onPlayerError(error: PlaybackException) {
          if (player === exo) playbackFailed(key, error)
        }
      }.also(exo::addListener)
      exo.setMediaItem(rawVideo(context, resource))
      val resumeMs = state.savedPositionFor(key)
      if (resumeMs > 0L) exo.seekTo(resumeMs)
      exo.playWhenReady = state.shouldAdvance()
      exo.prepare()
    } catch (failure: Exception) {
      playbackFailed(key, failure)
    }
  }

  private fun reportHandoff() {
    val run = state.handoffRunId
    if (run == 0 || preparedForRun != run || !decoderRendered || !textureUpdated || reportedHandoff) return
    reportedHandoff = true
    if (BuildConfig.DEBUG) Log.d(TAG, "handoff=$run frame 0 latched")
    emitStartupPlayback(reactContext, this, run, "showroom-ready")
  }

  private fun playbackFailed(key: ShowroomLoopKey, failure: Exception) {
    Log.w(TAG, "Showroom lighting playback failed for $key; using static artwork", failure)
    state.markFailed(key)
    releasePlayer(savePosition = false)
    val run = state.handoffRunId
    if (run != 0) emitStartupPlayback(reactContext, this, run, "showroom-error")
  }

  private fun releasePlayer(savePosition: Boolean) {
    textureView.animate().cancel()
    textureView.alpha = 0f
    val active = player
    val key = playingKey
    if (active != null && key != null && savePosition && preparedForRun == 0) {
      state.recordPosition(key, active.currentPosition)
    }
    player = null
    playingKey = null
    preparedForRun = 0
    decoderRendered = false
    textureUpdated = false
    reportedHandoff = false
    if (active != null) {
      listener?.let(active::removeListener)
      try {
        active.release()
      } catch (failure: Exception) {
        Log.w(TAG, "Showroom player release failed for $key", failure)
      }
    }
    listener = null
    videoSurface?.release()
    videoSurface = null
  }

  companion object {
    private const val TAG = "ShowroomLighting"
    private const val FADE_IN_MS = 220L
  }
}
