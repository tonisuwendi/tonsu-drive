package com.tonsudrive.playback

import android.graphics.Color
import android.provider.Settings
import android.util.TypedValue
import android.view.MotionEvent
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.Window
import android.widget.FrameLayout
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.media3.common.text.Cue
import androidx.media3.common.util.UnstableApi
import androidx.media3.ui.SubtitleView
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.events.Event
import com.facebook.react.views.modal.ReactModalHostView
import com.tonsudrive.MainActivity
import kotlin.math.roundToInt

/** Keeps one hardware video surface, with dimming and Media3 captions in the window above it. */
@UnstableApi
class TonsuVideoSurfaceView(
  private val reactContext: ThemedReactContext,
) : FrameLayout(reactContext), SurfaceHolder.Callback, LifecycleEventListener {

  private val ownerId = VideoSurfaceRegistry.allocateOwnerId()
  private val surfaceView = SurfaceView(reactContext)
  private val frameCover = android.view.View(reactContext).apply {
    setBackgroundColor(Color.BLACK)
    visibility = INVISIBLE
  }
  private val dimOverlay = android.view.View(reactContext)
  private val subtitles = SubtitleView(reactContext)
  private var active = true
  private var hostPaused = false
  private var stopVisibilityObservation: (() -> Unit)? = null
  private val canRender: Boolean
    get() = attached && !disposed && active && windowVisibility == VISIBLE &&
      hasWindowFocus() &&
      ((reactContext.currentActivity as? MainActivity)?.visualsVisible ?: !hostPaused)
  private var attached = false
  private var disposed = false
  private var videoWidth = 0
  private var videoHeight = 0
  private var pixelRatio = 1f
  private var aspect = VideoAspect.FIT
  private var subtitleInset = 0
  private var interactionEnabled = false
  private var gesturesEnabled = true
  private var immersive = false
  private data class NavigationBars(val window: Window, val behavior: Int, val visible: Boolean)
  private var previousNavigationBars: NavigationBars? = null
  private var entryId: String? = null
  private var itemGeneration = 0L
  private var brightness: VideoBrightness? = null
  private val gestures = VideoGestureController(
    view = this,
    seekAnchor = { VideoSurfaceRegistry.seekAnchor(ownerId) },
    seek = { anchor, target -> VideoSurfaceRegistry.commitSeek(ownerId, anchor, target) },
    readBrightness = ::currentBrightness,
    writeBrightness = ::applyBrightness,
    feedback = ::emit,
  )

  init {
    setBackgroundColor(Color.BLACK)
    clipChildren = true
    surfaceView.holder.addCallback(this)
    addView(surfaceView)
    addView(frameCover)
    addView(dimOverlay)
    addView(subtitles)
    subtitles.setUserDefaultStyle()
    subtitles.setUserDefaultTextSize()
    reactContext.addLifecycleEventListener(this)
  }

  fun setActive(enabled: Boolean) {
    if (active == enabled || disposed) return
    active = enabled
    if (active) claimAndAttachIfReady() else {
      closePresentation()
      VideoSurfaceRegistry.releaseOwner(ownerId)
    }
  }

  fun setAspect(value: String?) {
    val next = when (value) {
      "fill" -> VideoAspect.FILL
      "original" -> VideoAspect.ORIGINAL
      else -> VideoAspect.FIT
    }
    if (aspect == next) return
    aspect = next
    layoutSurfaceChild()
  }

  fun setSubtitleInset(dp: Float) {
    val inset = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, dp, resources.displayMetrics).roundToInt()
    if (subtitleInset != inset) {
      subtitleInset = inset
      layoutCaptions()
    }
  }

  fun setInteractionEnabled(enabled: Boolean) {
    if (interactionEnabled == enabled) return
    interactionEnabled = enabled
    isClickable = enabled
    if (!enabled) gestures.cancel()
  }

  fun setGesturesEnabled(enabled: Boolean) {
    if (gesturesEnabled == enabled) return
    gesturesEnabled = enabled
    gestures.cancel()
    if (!enabled) restoreBrightness()
  }

  fun setImmersive(enabled: Boolean) {
    immersive = enabled
    updateNavigationBars()
  }

  private fun updateNavigationBars() {
    if (!immersive || !active || hostPaused || disposed || !attached) {
      restoreNavigationBars()
      return
    }
    if (!hasWindowFocus() || !VideoSurfaceRegistry.ownsSurface(ownerId)) return
    val window = videoWindow() ?: return
    if (previousNavigationBars?.window === window) return
    restoreNavigationBars()
    val nav = WindowInsetsCompat.Type.navigationBars()
    val insets = ViewCompat.getRootWindowInsets(this) ?: return
    val controller = WindowCompat.getInsetsController(window, window.decorView)
    previousNavigationBars = NavigationBars(window, controller.systemBarsBehavior, insets.isVisible(nav))
    controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    controller.hide(nav)
  }

  private fun restoreNavigationBars() {
    val previous = previousNavigationBars ?: return
    previousNavigationBars = null
    val controller = WindowCompat.getInsetsController(previous.window, previous.window.decorView)
    controller.systemBarsBehavior = previous.behavior
    val nav = WindowInsetsCompat.Type.navigationBars()
    if (previous.visible) controller.show(nav) else controller.hide(nav)
  }

  override fun onTouchEvent(event: MotionEvent): Boolean =
    interactionEnabled && !disposed && !hostPaused &&
      gestures.onTouch(event, gesturesEnabled && entryId != null)

  override fun performClick(): Boolean {
    if (!interactionEnabled || hostPaused || disposed) return false
    super.performClick()
    emit(VideoGestureFeedback("tap"))
    return true
  }

  private fun emit(feedback: VideoGestureFeedback) {
    if (!interactionEnabled && feedback.kind != "hide") return
    val dispatcher = UIManagerHelper.getEventDispatcher(reactContext) ?: return
    val payload = Arguments.createMap().apply {
      putString("kind", feedback.kind)
      feedback.percent?.let { putInt("percent", it) }
      feedback.targetMs?.let { putDouble("targetMs", it.toDouble()) }
      feedback.deltaMs?.let { putDouble("deltaMs", it.toDouble()) }
      feedback.durationMs?.let { putDouble("durationMs", it.toDouble()) }
    }
    dispatcher.dispatchEvent(VideoGestureEvent(UIManagerHelper.getSurfaceId(this), id, payload))
  }

  private fun videoWindow(): Window? {
    val modal = generateSequence(parent) { it.parent }
      .filterIsInstance<ReactModalHostView.DialogRootViewGroup>().firstOrNull()
    val window = if (modal == null) reactContext.currentActivity?.window else runCatching {
      val host = UIManagerHelper.getUIManagerForReactTag(reactContext, modal.id)?.resolveView(modal.id)
      (host as? ReactModalHostView)?.dialog?.window
    }.getOrNull()
    return window?.takeIf { it.peekDecorView() === rootView }
  }

  private fun currentBrightness(): VideoBrightness? {
    brightness?.let { return it }
    val window = videoWindow() ?: return null
    val explicit = window.attributes.screenBrightness
    val level = if (explicit in 0f..1f) explicit else runCatching {
      Settings.System.getInt(context.contentResolver, Settings.System.SCREEN_BRIGHTNESS) / 255f
    }.getOrNull() ?: return null
    return VideoBrightness(level.coerceIn(MIN_VIDEO_BRIGHTNESS, 1f))
  }

  private fun applyBrightness(next: VideoBrightness): Boolean {
    if (next == brightness) return true
    val window = videoWindow() ?: return false
    if (!VideoWindowBrightness.apply(ownerId, window, next.windowLevel)) return false
    if (next.overlayAlpha != brightness?.overlayAlpha) {
      dimOverlay.setBackgroundColor(Color.argb((next.overlayAlpha * 255).roundToInt(), 0, 0, 0))
    }
    brightness = next
    return true
  }

  private fun restoreBrightness() {
    VideoWindowBrightness.restore(ownerId)
    if (brightness != null) dimOverlay.setBackgroundColor(Color.TRANSPARENT)
    brightness = null
  }

  private fun closePresentation() {
    entryId = null
    restoreNavigationBars()
    gestures.cancel()
    restoreBrightness()
    subtitles.setCues(emptyList())
  }

  private fun onPresentation(entry: String?, generation: Long) {
    if (entry == entryId && itemGeneration == generation) return
    gestures.cancel()
    if (entry == null) restoreBrightness()
    entryId = entry
    itemGeneration = generation
  }

  private fun onVideoSize(width: Int, height: Int, ratio: Float) {
    if (videoWidth == width && videoHeight == height && pixelRatio == ratio) return
    videoWidth = width
    videoHeight = height
    pixelRatio = ratio
    layoutSurfaceChild()
  }

  private fun claimAndAttachIfReady() {
    if (!canRender) return
    if (!VideoSurfaceRegistry.claimOwner(
        ownerId, ::onVideoSize, ::onPresentation, ::setCues, ::setFrameObscured, ::closePresentation,
      )) return
    val surface = surfaceView.holder.surface
    if (surface.isValid) VideoSurfaceRegistry.onSurfaceCreated(ownerId, surface)
    updateNavigationBars()
  }

  private fun setFrameObscured(obscured: Boolean) {
    frameCover.visibility = if (obscured) VISIBLE else INVISIBLE
  }

  private fun setCues(cues: List<Cue>) = subtitles.setCues(cues)

  private fun layoutSurfaceChild() {
    if (width <= 0 || height <= 0) return
    val (videoW, videoH) = computeVideoDimensions(width, height, videoWidth, videoHeight, pixelRatio, aspect)
    val left = (width - videoW) / 2
    val top = (height - videoH) / 2
    layoutChild(surfaceView, left, top, videoW, videoH)
    layoutChild(frameCover, 0, 0, width, height)
    layoutChild(dimOverlay, 0, 0, width, height)
    layoutCaptions()
  }

  private fun layoutCaptions() {
    if (width <= 0 || height <= 0) return
    val left = surfaceView.left.coerceAtLeast(0)
    val right = surfaceView.right.coerceAtMost(width)
    val top = surfaceView.top.coerceAtLeast(0)
    val bottom = minOf(surfaceView.bottom, height - subtitleInset).coerceAtLeast(top)
    layoutChild(subtitles, left, top, (right - left).coerceAtLeast(0), bottom - top)
  }

  private fun layoutChild(child: android.view.View, left: Int, top: Int, w: Int, h: Int) {
    child.measure(MeasureSpec.makeMeasureSpec(w, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(h, MeasureSpec.EXACTLY))
    child.layout(left, top, left + w, top + h)
  }

  override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
    if (changed) gestures.cancel()
    layoutSurfaceChild()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    attached = true
    stopVisibilityObservation = (reactContext.currentActivity as? MainActivity)
      ?.observeVisualVisibility { updateRenderingVisibility() }
    claimAndAttachIfReady()
  }

  override fun onDetachedFromWindow() {
    attached = false
    stopVisibilityObservation?.invoke()
    stopVisibilityObservation = null
    closePresentation()
    VideoSurfaceRegistry.releaseOwner(ownerId)
    super.onDetachedFromWindow()
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) updateNavigationBars() else gestures.cancel()
    updateRenderingVisibility()
  }

  override fun onWindowVisibilityChanged(visibility: Int) {
    super.onWindowVisibilityChanged(visibility)
    if (attached) updateRenderingVisibility()
  }

  private fun updateRenderingVisibility() {
    if (canRender) claimAndAttachIfReady()
    else if (VideoSurfaceRegistry.ownsSurface(ownerId)) {
      closePresentation()
      VideoSurfaceRegistry.onHostPause(ownerId)
    }
  }

  override fun surfaceCreated(holder: SurfaceHolder) = claimAndAttachIfReady()

  override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {
    if (canRender && holder.surface.isValid) {
      VideoSurfaceRegistry.onSurfaceCreated(ownerId, holder.surface)
    }
  }

  override fun surfaceDestroyed(holder: SurfaceHolder) {
    closePresentation()
    VideoSurfaceRegistry.onSurfaceDestroyed(ownerId, holder.surface)
  }

  override fun onHostResume() {
    hostPaused = false
    claimAndAttachIfReady()
  }

  override fun onHostPause() {
    hostPaused = true
    gestures.cancel()
    restoreBrightness()
    restoreNavigationBars()
    updateRenderingVisibility()
  }

  override fun onHostDestroy() = dispose()

  fun dispose() {
    if (disposed) return
    disposed = true
    attached = false
    stopVisibilityObservation?.invoke()
    stopVisibilityObservation = null
    closePresentation()
    reactContext.removeLifecycleEventListener(this)
    surfaceView.holder.removeCallback(this)
    VideoSurfaceRegistry.releaseOwner(ownerId)
  }
}

internal class VideoGestureEvent(surface: Int, tag: Int, private val payload: WritableMap) :
  Event<VideoGestureEvent>(surface, tag) {
  override fun getEventName() = NAME
  override fun canCoalesce() = false
  override fun getEventData() = payload

  companion object { const val NAME = "topVideoGesture" }
}
