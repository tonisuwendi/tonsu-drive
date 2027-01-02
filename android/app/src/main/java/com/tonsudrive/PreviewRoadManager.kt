package com.tonsudrive

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.os.Build
import android.os.SystemClock
import android.view.View
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp
import kotlin.math.pow

class PreviewRoadManager : SimpleViewManager<PreviewRoadView>() {
  override fun getName() = "TonsuPreviewRoad"

  override fun createViewInstance(context: ThemedReactContext) = PreviewRoadView(context)

  @ReactProp(name = "previewStart", defaultDouble = 0.0)
  fun setPreviewStart(view: PreviewRoadView, start: Double) = view.setPreviewStart(start)

  @ReactProp(name = "visualsVisible", defaultBoolean = true)
  fun setVisualsVisible(view: PreviewRoadView, visible: Boolean) = view.setVisualsVisible(visible)

  @ReactProp(name = "active", defaultBoolean = false)
  fun setActive(view: PreviewRoadView, active: Boolean) = view.setActive(active)

  @ReactProp(name = "speedKmh", defaultDouble = -1.0)
  fun setSpeedKmh(view: PreviewRoadView, kmh: Double) = view.setSpeedKmh(kmh)

  @ReactProp(name = "reducedMotion", defaultBoolean = false)
  fun setReducedMotion(view: PreviewRoadView, reduced: Boolean) = view.setReducedMotion(reduced)

  @ReactProp(name = "forceAnimations", defaultBoolean = false)
  fun setForceAnimations(view: PreviewRoadView, force: Boolean) = view.setForceAnimations(force)

  @ReactProp(name = "calibration")
  fun setCalibration(view: PreviewRoadView, map: ReadableMap?) {
    view.setCalibration(map?.let(RoadCalibration::fromMap))
  }
}

class PreviewRoadView(context: Context) : View(context) {
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = 0xFFE6F6FF.toInt()
  }
  private val sample = PreviewDrive.Sample()
  private val motion = DrivingRoadMotion()
  private var previewStartMs = 0L
  private var preview: PreviewDrive? = null
  private var active = false
  private var lastSpeedKmh: Double? = null
  private var reducedMotion = false
  private var forceAnimations = false
  private var visualsVisible = true
  private var aggregatedVisible = false
  private val drawingVisible get() = visualsVisible && aggregatedVisible
  private val animatorsAllowed get() = DrivingRoadMotion.isAnimationAllowed(
    forceAnimations = forceAnimations,
    reducedMotion = reducedMotion,
    systemAnimatorsEnabled = Build.VERSION.SDK_INT < Build.VERSION_CODES.O || ValueAnimator.areAnimatorsEnabled(),
  )
  private val density = resources.displayMetrics.density
  private var calibration: RoadCalibration? = null
  private var calibratedMarkings: CalibratedRoadMarkings? = null

  internal fun setCalibration(next: RoadCalibration?) {
    if (calibration == next) return
    calibration = next
    calibratedMarkings = next?.let(::CalibratedRoadMarkings)
    if (active && preview == null) updateMotionTarget()
    if (isAttachedToWindow && drawingVisible) invalidate()
  }

  fun setPreviewStart(start: Double) {
    val nextStart = if (start.isFinite() && start > 0.0) start.toLong() else 0L
    if (nextStart == previewStartMs) return
    preview?.setVisible(false)
    previewStartMs = nextStart
    preview = if (nextStart > 0L) PreviewDrive.forStart(nextStart) else null
    motion.resetMotion()
    if (preview == null && active) {
      updateMotionTarget()
    }
    updateVisibility()
  }

  fun setActive(next: Boolean) {
    if (active == next) return
    active = next
    if (active) {
      updateMotionTarget()
    } else {
      motion.resetMotion()
    }
    if (isAttachedToWindow && drawingVisible) invalidate()
  }

  fun setSpeedKmh(kmh: Double) {
    val valid = kmh.takeIf { it.isFinite() && it >= 0.0 }
    lastSpeedKmh = valid
    if (!active) return
    val wasRunning = motion.needsNextFrame()
    updateMotionTarget()
    if (!drawingVisible) {
      motion.pause()
      return
    }
    if (preview == null && isAttachedToWindow && animatorsAllowed && !wasRunning && motion.needsNextFrame()) {
      invalidate()
    }
  }

  private fun updateMotionTarget() {
    motion.setTargetSpeedKmh(
      lastSpeedKmh,
      multiplier = calibration?.motionMultiplier ?: DrivingRoadMotion.DEFAULT_MOTION_MULTIPLIER,
      maxRate = calibration?.maxMotionRate ?: DrivingRoadMotion.MAX_ANIMATION_RATE,
    )
  }

  fun setReducedMotion(reduced: Boolean) {
    if (reducedMotion == reduced) return
    reducedMotion = reduced
    if (!animatorsAllowed) motion.freeze()
    if (isAttachedToWindow && drawingVisible) invalidate()
  }

  fun setForceAnimations(force: Boolean) {
    if (forceAnimations == force) return
    forceAnimations = force
    if (!animatorsAllowed) motion.freeze()
    if (isAttachedToWindow && drawingVisible) invalidate()
  }

  fun setVisualsVisible(visible: Boolean) {
    if (visualsVisible == visible) return
    visualsVisible = visible
    updateVisibility()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    updateVisibility()
  }

  override fun onDetachedFromWindow() {
    preview?.setVisible(false)
    motion.pause()
    super.onDetachedFromWindow()
  }

  override fun onVisibilityAggregated(isVisible: Boolean) {
    super.onVisibilityAggregated(isVisible)
    aggregatedVisible = isVisible
    updateVisibility()
  }

  private fun updateVisibility() {
    if (!isAttachedToWindow) return
    preview?.setVisible(drawingVisible)
    if (!drawingVisible) {
      motion.pause()
      return
    }
    if (preview != null || active) invalidate()
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    if (width <= 0 || height <= 0) return
    if (calibratedMarkings != null && !active) return
    val animate = animatorsAllowed
    val drive = preview
    if (drive != null) {
      if (animate) drive.sample(drawingTime, sample)
      // One repeat every 2.3 seconds at 40 km/h.
      val travel = if (animate) {
        sample.distance / (DrivingRoadMotion.REFERENCE_SPEED_KMH * DrivingRoadMotion.BASE_CYCLE_SECONDS)
      } else {
        0.0
      }
      drawStripes(canvas, travel)
      if (animate && drawingVisible) postInvalidateOnAnimation()
      return
    }
    if (!active) return
    if (animate && drawingVisible) {
      val frameMs = drawingTime.takeIf { it > 0L } ?: SystemClock.uptimeMillis()
      motion.advance(frameMs)
    } else if (!animate) {
      motion.freeze()
    }
    drawStripes(canvas, motion.phase)
    if (animate && drawingVisible && motion.needsNextFrame()) {
      postInvalidateOnAnimation()
    }
  }

  private fun drawStripes(canvas: Canvas, travel: Double) {
    calibratedMarkings?.let {
      it.draw(canvas, width, height, travel)
      return
    }
    val imageHeight = maxOf(width * 9f / 16f, height.toFloat())
    val imageWidth = imageHeight * 16f / 9f
    val horizon = height / 2f - imageHeight * 0.065f
    val length = imageHeight * 0.14f
    val halfWidth = 3 * density
    for (index in 0..3) {
      var phase = ((travel + index * 0.25) % 1.0).toFloat()
      if (phase < 0f) phase += 1f
      val distance = 0.082f * 6.2f.pow(phase)
      val opacity = when {
        phase < 0.12f -> 0.48f * phase / 0.12f
        phase < 0.87f -> 0.48f + 0.37f * (phase - 0.12f) / 0.75f
        else -> 0.85f * (1 - phase) / 0.13f
      }
      paint.alpha = (opacity * 255).toInt()
      for (side in -1..1 step 2) {
        canvas.save()
        canvas.translate(width / 2f + side * distance * imageWidth * 1.12f, horizon + distance * imageHeight)
        canvas.rotate(-side * 63.3f)
        val scale = distance * 2.4f
        canvas.scale(scale, scale)
        canvas.drawRoundRect(-halfWidth, -length / 2, halfWidth, length / 2, halfWidth, halfWidth, paint)
        canvas.restore()
      }
    }
  }
}
