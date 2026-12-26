package com.tonsudrive.playback

import android.graphics.Color
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.widget.FrameLayout
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.uimanager.ThemedReactContext

/**
 * Hardware-accelerated SurfaceView container rendering the single service-owned
 * ExoPlayer in Fit mode without stretching.
 */
class TonsuVideoSurfaceView(
  private val reactContext: ThemedReactContext,
) : FrameLayout(reactContext), SurfaceHolder.Callback, LifecycleEventListener {

  private val ownerId = VideoSurfaceRegistry.allocateOwnerId()
  private val surfaceView = SurfaceView(reactContext)
  private var active = true
  private var hostPaused = false
  private var attachedToWindow = false
  private var disposed = false
  private var videoWidth = 0
  private var videoHeight = 0
  private var pixelRatio = 1f

  init {
    setBackgroundColor(Color.BLACK)
    surfaceView.holder.addCallback(this)
    addView(surfaceView, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    reactContext.addLifecycleEventListener(this)
  }

  fun setActive(enabled: Boolean) {
    if (active == enabled || disposed) return
    active = enabled
    if (active && attachedToWindow && !hostPaused) {
      claimAndAttachIfReady()
    } else if (!active) {
      VideoSurfaceRegistry.releaseOwner(ownerId)
    }
  }

  private fun claimAndAttachIfReady() {
    if (disposed || !active || !attachedToWindow || hostPaused) return
    VideoSurfaceRegistry.claimOwner(ownerId) { width, height, ratio ->
      if (videoWidth != width || videoHeight != height || pixelRatio != ratio) {
        videoWidth = width
        videoHeight = height
        pixelRatio = ratio
        layoutSurfaceChild()
      }
    }
    val surface = surfaceView.holder.surface
    if (surface != null && surface.isValid) {
      VideoSurfaceRegistry.onSurfaceCreated(ownerId, surface)
    }
  }

  private fun layoutSurfaceChild() {
    val containerW = width
    val containerH = height
    if (containerW <= 0 || containerH <= 0) return
    val (fitW, fitH) = computeFitDimensions(
      containerWidth = containerW,
      containerHeight = containerH,
      videoWidth = videoWidth,
      videoHeight = videoHeight,
      pixelWidthHeightRatio = pixelRatio,
    )
    val left = (containerW - fitW) / 2
    val top = (containerH - fitH) / 2
    surfaceView.measure(
      MeasureSpec.makeMeasureSpec(fitW, MeasureSpec.EXACTLY),
      MeasureSpec.makeMeasureSpec(fitH, MeasureSpec.EXACTLY),
    )
    surfaceView.layout(left, top, left + fitW, top + fitH)
  }

  override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
    layoutSurfaceChild()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    attachedToWindow = true
    if (active && !hostPaused) {
      claimAndAttachIfReady()
    }
  }

  override fun onDetachedFromWindow() {
    attachedToWindow = false
    VideoSurfaceRegistry.releaseOwner(ownerId)
    super.onDetachedFromWindow()
  }

  override fun surfaceCreated(holder: SurfaceHolder) {
    if (disposed || !active || hostPaused) return
    claimAndAttachIfReady()
    VideoSurfaceRegistry.onSurfaceCreated(ownerId, holder.surface)
  }

  override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {
    if (disposed || !active || hostPaused) return
    if (holder.surface.isValid) {
      VideoSurfaceRegistry.onSurfaceCreated(ownerId, holder.surface)
    }
  }

  override fun surfaceDestroyed(holder: SurfaceHolder) {
    VideoSurfaceRegistry.onSurfaceDestroyed(ownerId, holder.surface)
  }

  override fun onHostResume() {
    hostPaused = false
    if (active && attachedToWindow) {
      claimAndAttachIfReady()
    }
  }

  override fun onHostPause() {
    hostPaused = true
    VideoSurfaceRegistry.onHostPause(ownerId)
  }

  override fun onHostDestroy() {
    dispose()
  }

  fun dispose() {
    if (disposed) return
    disposed = true
    attachedToWindow = false
    reactContext.removeLifecycleEventListener(this)
    surfaceView.holder.removeCallback(this)
    VideoSurfaceRegistry.releaseOwner(ownerId)
  }
}
