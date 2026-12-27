package com.tonsudrive

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.os.Build
import android.view.View
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp
import kotlin.math.pow

class PreviewRoadManager : SimpleViewManager<PreviewRoadView>() {
  override fun getName() = "TonsuPreviewRoad"

  override fun createViewInstance(context: ThemedReactContext) = PreviewRoadView(context)

  @ReactProp(name = "previewStart")
  fun setPreviewStart(view: PreviewRoadView, start: Double) = view.setPreviewStart(start)

  @ReactProp(name = "visualsVisible", defaultBoolean = true)
  fun setVisualsVisible(view: PreviewRoadView, visible: Boolean) = view.setVisualsVisible(visible)
}

class PreviewRoadView(context: Context) : View(context) {
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = 0xFFE6F6FF.toInt()
  }
  private val sample = PreviewDrive.Sample()
  private var preview: PreviewDrive? = null
  private var visualsVisible = true
  private var aggregatedVisible = false
  private val drawingVisible get() = visualsVisible && aggregatedVisible
  private val density = resources.displayMetrics.density

  fun setPreviewStart(start: Double) {
    preview = if (start > 0) PreviewDrive.forStart(start.toLong()) else null
    updateVisibility()
  }

  fun setVisualsVisible(visible: Boolean) {
    visualsVisible = visible
    updateVisibility()
  }

  override fun onVisibilityAggregated(isVisible: Boolean) {
    super.onVisibilityAggregated(isVisible)
    aggregatedVisible = isVisible
    updateVisibility()
  }

  private fun updateVisibility() {
    if (!isAttachedToWindow) return
    preview?.setVisible(drawingVisible)
    if (drawingVisible) invalidate()
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    val drive = preview ?: return
    val animate = Build.VERSION.SDK_INT < Build.VERSION_CODES.O || ValueAnimator.areAnimatorsEnabled()
    if (animate) drive.sample(drawingTime, sample)
    // One repeat every 2.3 seconds at 40 km/h.
    val travel = if (animate) sample.distance / (40 * 2.3) else 0.0
    val imageHeight = maxOf(width * 9f / 16f, height.toFloat())
    val imageWidth = imageHeight * 16f / 9f
    val horizon = height / 2f - imageHeight * 0.065f
    val length = imageHeight * 0.14f
    val halfWidth = 3 * density
    for (index in 0..3) {
      val phase = ((travel + index * 0.25) % 1).toFloat()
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
    if (animate && drawingVisible) postInvalidateOnAnimation()
  }
}
