package com.tonsudrive

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.SweepGradient
import android.graphics.Typeface
import android.os.Build
import android.os.SystemClock
import android.view.View
import android.view.accessibility.AccessibilityNodeInfo
import android.view.animation.LinearInterpolator
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

private const val MAX_SPEED = 160
private const val CENTER_X = 132f
private const val CENTER_Y = 111f
private const val RADIUS_X = 109f
private const val RADIUS_Y = 85f
private const val START = 144f
private const val SWEEP = 241f
private const val DIAL_Y = 95f
private const val DIAL_START = 135f
private const val DIAL_SWEEP = 270f
private const val TICKS = 32
private const val RIBBON_STEPS = 96

class SpeedometerView(context: Context) : View(context) {
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    strokeCap = Paint.Cap.ROUND
    textAlign = Paint.Align.CENTER
  }
  private fun railBounds(inset: Float) = RectF(
    CENTER_X - RADIUS_X + inset, CENTER_Y - RADIUS_Y + inset,
    CENTER_X + RADIUS_X - inset, CENTER_Y + RADIUS_Y - inset,
  )

  private val rail = railBounds(0f)
  private val reflectionRail = railBounds(3f)
  private val outerEdge = railBounds(-10f)
  private val outerCanopy = railBounds(-15f)
  private val innerEdge = railBounds(12f)
  private val ribbon = Path()
  private val marker = Path()
  private val ribbonPoints = Array(RIBBON_STEPS + 1) { index ->
    val fraction = index.toFloat() / RIBBON_STEPS
    val angle = Math.toRadians((START + SWEEP * fraction).toDouble())
    val x = cos(angle).toFloat()
    val y = sin(angle).toFloat()
    // A narrow root opens into the first shoulder, then streamlines toward
    // the far end of the scale. Both edges share the same speed position.
    val halfWidth = 3f + 4.5f * sin(Math.PI * fraction).toFloat() + 2f * (1 - fraction)
    floatArrayOf(
      CENTER_X + x * (RADIUS_X + halfWidth),
      CENTER_Y + y * (RADIUS_Y + halfWidth),
      CENTER_X + x * (RADIUS_X - halfWidth),
      CENTER_Y + y * (RADIUS_Y - halfWidth),
    )
  }
  private val ticks = Array(TICKS + 1) { index ->
    val angle = Math.toRadians(START + SWEEP * index.toDouble() / TICKS)
    val x = cos(angle).toFloat()
    val y = sin(angle).toFloat()
    val inner = if (index % 4 == 0) 24f else 19f
    floatArrayOf(
      CENTER_X + x * (RADIUS_X - inner),
      CENTER_Y + y * (RADIUS_Y - inner),
      CENTER_X + x * (RADIUS_X - 14),
      CENTER_Y + y * (RADIUS_Y - 14),
    )
  }
  private val dialTicks = Array(TICKS + 1) { index ->
    val radians = Math.toRadians(DIAL_START + DIAL_SWEEP * index.toDouble() / TICKS)
    val x = cos(radians).toFloat()
    val y = sin(radians).toFloat()
    val inner = if (index % 4 == 0) 72f else 77f
    floatArrayOf(
      CENTER_X + x * inner, DIAL_Y + y * inner,
      CENTER_X + x * 82f, DIAL_Y + y * 82f,
      CENTER_X + x * 62f, DIAL_Y + y * 62f + 3f,
    )
  }
  private val values = Array(MAX_SPEED + 1) { it.toString() }
  private val digits = Typeface.create("sans-serif-condensed", Typeface.NORMAL)
  private val labels = Typeface.create("sans-serif-medium", Typeface.NORMAL)
  private val scaleLabels = Array(5) { values[it * 40] }
  private val labelX = FloatArray(scaleLabels.size) { index ->
    CENTER_X + cos(Math.toRadians(START + SWEEP * index / 4.0)).toFloat() * 75
  }
  private val labelY = FloatArray(scaleLabels.size) { index ->
    CENTER_Y + sin(Math.toRadians(START + SWEEP * index / 4.0)).toFloat() * 54 + 3
  }
  private var haloShader: Shader? = null
  private var arcShader: Shader? = null
  private var digitShader: Shader? = null
  private var glow = 0
  private var glint = 0
  private var textShadow = 0
  private var entrance = 1f
  private val boot = ValueAnimator.ofFloat(0f, 1f).apply {
    duration = 640L
    interpolator = LinearInterpolator()
    addUpdateListener {
      entrance = it.animatedFraction
      invalidate()
    }
  }

  private var preview: PreviewDrive? = null
  private val previewSample = PreviewDrive.Sample()
  private var foreground = 0
  private var secondary = 0
  private var accent = 0
  private var track = 0

  private var displayed = 0f
  private var target: Float? = null
  private var rawTarget: Double? = null
  private var simulated = false
  private var instrumentStyle = "modern-arc"
  private var illustration = false
  private var from = 0f
  private var startMs = 0L
  private var durationMs = 0f
  private val frame = Runnable { advance() }

  init {
    importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
  }

  fun setPalette(
    foreground: Int, secondary: Int, accent: Int, track: Int,
    glow: Int, halo: Int, glint: Int,
  ) {
    this.foreground = foreground
    this.secondary = secondary
    this.accent = accent
    this.track = track
    this.glow = glow
    this.glint = glint
    textShadow = halo or (0xEE shl 24)
    // Keep contrast behind the readout as lane markings pass through the dial.
    val haloTint = halo and 0x00FFFFFF
    haloShader = RadialGradient(
      CENTER_X, 107f, 112f,
      intArrayOf(haloTint or (0xDA shl 24), halo, haloTint or (0x52 shl 24), haloTint),
      floatArrayOf(0f, 0.38f, 0.75f, 1f), Shader.TileMode.CLAMP,
    )
    arcShader = SweepGradient(
      CENTER_X, CENTER_Y,
      intArrayOf(accent, glow, glint, glow, accent),
      floatArrayOf(0f, 0.13f, 0.29f, 0.51f, SWEEP / 360f),
    ).apply { setLocalMatrix(Matrix().apply { setRotate(START - 7, CENTER_X, CENTER_Y) }) }
    digitShader = LinearGradient(
      0f, 73f, 0f, 124f,
      intArrayOf(foreground, foreground, mix(foreground, glow, 0.29f)),
      floatArrayOf(0f, 0.53f, 1f), Shader.TileMode.CLAMP,
    )
    invalidate()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    if (!illustration) {
      entrance = 0f
      boot.start()
    }
  }

  fun setInstrumentStyle(style: String?) {
    instrumentStyle = style ?: "modern-arc"
    invalidate()
  }

  fun setIllustration(value: Boolean) {
    illustration = value
    if (value) {
      boot.cancel()
      entrance = 1f
      settle()
    }
  }

  fun setPreviewStart(start: Double) {
    preview = if (BuildConfig.DEBUG && start > 0) PreviewDrive.forStart(start.toLong()) else null
    invalidate()
  }

  fun setReading(kmh: Double?, simulation: Boolean) {
    val valid = kmh?.takeIf { it.isFinite() && it >= 0 }
    if (rawTarget == valid && simulated == simulation) return
    val next = valid?.toFloat()
    val sameSource = target != null && simulated == simulation
    removeCallbacks(frame)
    target = next
    rawTarget = valid
    simulated = simulation

    // Fabric can set the first props before attaching the view. Android queues
    // postOnAnimation in that case, and the first visible frame starts the clock.
    val canAnimate = !illustration && (!isAttachedToWindow || (isShown && windowVisibility == VISIBLE)) &&
      (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || ValueAnimator.areAnimatorsEnabled())
    if (next == null || !canAnimate || (!sameSource && !simulation)) {
      settle()
      return
    }
    if (!sameSource) displayed = 0f
    val delta = abs(next - displayed)
    if (delta == 0f) {
      settle()
      return
    }
    from = displayed
    startMs = 0L
    // Let measured changes settle promptly while keeping the number and indicator in sync.
    durationMs = if (simulation) maxOf(120f, delta * 65f)
      else (80f + delta * 7f).coerceAtMost(320f)
    invalidate()
    postOnAnimation(frame)
  }

  private fun advance() {
    val next = target ?: return
    val now = SystemClock.uptimeMillis()
    if (startMs == 0L) startMs = now
    val fraction = ((now - startMs) / durationMs).coerceIn(0f, 1f)
    val eased = fraction * fraction * (3 - 2 * fraction)
    displayed = from + (next - from) * eased
    invalidate()
    if (fraction < 1f) postOnAnimation(frame)
  }

  private fun settle() {
    removeCallbacks(frame)
    displayed = target ?: 0f
    invalidate()
  }

  override fun onWindowVisibilityChanged(visibility: Int) {
    super.onWindowVisibilityChanged(visibility)
    if (visibility != VISIBLE) {
      boot.cancel()
      entrance = 1f
      settle()
    }
  }

  override fun onDetachedFromWindow() {
    boot.cancel()
    settle()
    super.onDetachedFromWindow()
  }

  private fun speedText(): String {
    if (preview == null && target == null) return "– –"
    val speed = (if (preview != null) previewSample.kmh else displayed).roundToInt()
    return values.getOrNull(speed) ?: speed.toString()
  }

  override fun onInitializeAccessibilityNodeInfo(info: AccessibilityNodeInfo) {
    super.onInitializeAccessibilityNodeInfo(info)
    info.text = if (target == null && preview == null) "Speed unavailable" else "${speedText()} kilometers per hour${if (simulated || preview != null) ", simulated speed" else ", GPS speed"}"
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    val drive = preview
    if (drive != null) {
      drive.sample(drawingTime, previewSample)
      postInvalidateOnAnimation()
    }
    val scale = minOf(width / 264f, height / 190f)
    canvas.save()
    canvas.translate((width - 264 * scale) / 2, (height - 190 * scale) / 2)
    canvas.scale(scale, scale)

    val hasReading = drive != null || target != null
    val speed = if (drive != null) previewSample.kmh else displayed
    val fraction = (speed / MAX_SPEED).coerceIn(0f, 1f)
    when (instrumentStyle) {
      "digital" -> drawDigital(canvas, fraction)
      "analog" -> drawAnalog(canvas, fraction, hasReading)
      else -> drawModernArc(canvas, fraction, hasReading, drive != null)
    }
    canvas.restore()
  }

  private fun drawModernArc(canvas: Canvas, fraction: Float, hasReading: Boolean, drivingPreview: Boolean) {
    val sweep = SWEEP * ease(entrance, 0.10f, 0.84f)
    val speedSweep = if (hasReading) SWEEP * fraction else 0f
    val litSweep = minOf(speedSweep, sweep)

    paint.style = Paint.Style.FILL
    paint.color = foreground
    paint.alpha = (195 * ease(entrance, 0.17f, 0.69f)).toInt()
    paint.shader = haloShader
    canvas.drawCircle(CENTER_X, 107f, 112f, paint)
    paint.shader = null

    paint.style = Paint.Style.STROKE
    paint.strokeCap = Paint.Cap.BUTT
    paint.color = track
    paint.alpha = 148
    paint.strokeWidth = 1f
    canvas.drawArc(outerEdge, START, sweep, false, paint)
    paint.alpha = 95
    canvas.drawArc(innerEdge, START, sweep, false, paint)
    for (index in 0..5) {
      val start = 8f + index * 39
      if (start >= sweep) break
      paint.alpha = if (index % 2 == 0) 166 else 105
      paint.strokeWidth = if (index == 0 || index == 5) 2.8f else 1.2f
      canvas.drawArc(outerCanopy, START + start, minOf(if (index == 0 || index == 5) 16f else 33f, sweep - start), false, paint)
    }

    if (sweep > 0f) {
      traceRibbon(sweep)
      paint.style = Paint.Style.FILL
      paint.color = track
      paint.alpha = 81
      canvas.drawPath(ribbon, paint)
      paint.style = Paint.Style.STROKE
      paint.alpha = 145
      paint.strokeWidth = 0.75f
      canvas.drawPath(ribbon, paint)
    }

    if (litSweep > 0f) {
      paint.style = Paint.Style.STROKE
      paint.color = glow
      paint.alpha = 39
      paint.strokeWidth = 24f
      canvas.drawArc(rail, START, litSweep, false, paint)
      paint.strokeWidth = 17f
      paint.alpha = 63
      canvas.drawArc(rail, START, litSweep, false, paint)

      traceRibbon(litSweep)
      paint.style = Paint.Style.FILL
      paint.color = accent
      paint.shader = arcShader
      canvas.drawPath(ribbon, paint)
      paint.shader = null
      paint.style = Paint.Style.STROKE
      paint.color = glint
      paint.alpha = 202
      paint.strokeWidth = 1.05f
      canvas.drawPath(ribbon, paint)
      paint.color = glow
      paint.alpha = 214
      paint.strokeWidth = 1.55f
      canvas.drawArc(outerEdge, START, litSweep, false, paint)

      if (drivingPreview && previewSample.kmh > 0f) {
        // Move the reflection by simulated distance, keeping it inside the
        // active ribbon so it cannot be mistaken for the speed pointer.
        val phase = ((previewSample.distance / 124.0) % 1.0).toFloat()
        val reflectionEnd = phase * litSweep
        val reflectionLength = minOf(18f, reflectionEnd)
        paint.color = glint
        paint.alpha = (162 * sin(Math.PI * phase)).toInt()
        paint.strokeWidth = 2.1f
        canvas.drawArc(
          reflectionRail, START + reflectionEnd - reflectionLength,
          reflectionLength, false, paint,
        )
      }
    }

    paint.style = Paint.Style.STROKE
    paint.color = secondary
    for (index in ticks.indices) {
      if (index * SWEEP / TICKS > sweep) break
      val major = index % 4 == 0
      val tick = ticks[index]
      paint.alpha = if (major) 239 else 135
      paint.strokeWidth = if (major) 1.75f else 0.9f
      canvas.drawLine(tick[0], tick[1], tick[2], tick[3], paint)
    }

    val trace = if (entrance < 0.84f) sweep else litSweep
    if (sweep > 0f && (hasReading || entrance < 0.84f)) drawPointer(canvas, trace)

    paint.style = Paint.Style.FILL
    paint.typeface = labels
    paint.textSize = 10f
    paint.color = secondary
    for (index in scaleLabels.indices) {
      val angle = SWEEP * index / 4
      val opacity = if (entrance >= 0.84f) 1f else ((sweep - angle) / 12).coerceIn(0f, 1f)
      paint.alpha = (opacity * 255).toInt()
      canvas.drawText(scaleLabels[index], labelX[index], labelY[index], paint)
    }

    val textIn = ease(entrance, 0.27f, 0.91f)
    val speed = speedText()
    paint.typeface = digits
    paint.color = foreground
    paint.alpha = (255 * textIn).toInt()
    paint.shader = digitShader
    paint.setShadowLayer(2.25f, 0f, 1f, textShadow)
    paint.textSize = when {
      speed.length > 3 -> minOf(42f, 167f / speed.length)
      speed.length == 3 -> 64f
      else -> 70f
    }
    canvas.drawText(speed, CENTER_X, 125f + (1 - textIn) * 9, paint)
    paint.shader = null
    paint.typeface = labels
    paint.color = secondary
    paint.alpha = (255 * textIn).toInt()
    paint.textSize = 13f
    canvas.drawText("km/h", CENTER_X, 146f + (1 - textIn) * 5, paint)
    paint.clearShadowLayer()
    paint.style = Paint.Style.STROKE
    paint.color = track
    paint.alpha = (160 * textIn).toInt()
    paint.strokeWidth = 1f
    canvas.drawLine(CENTER_X - 55f, 142f, CENTER_X - 27f, 142f, paint)
    canvas.drawLine(CENTER_X + 27f, 142f, CENTER_X + 55f, 142f, paint)
  }

  private fun drawDigital(canvas: Canvas, fraction: Float) {
    paint.style = Paint.Style.FILL
    paint.color = textShadow
    canvas.drawRoundRect(20f, 17f, 244f, 173f, 26f, 26f, paint)
    drawReadout(canvas, 101f, 80f, 125f)

    paint.style = Paint.Style.STROKE
    paint.strokeCap = Paint.Cap.ROUND
    paint.strokeWidth = 5f
    paint.color = track
    paint.alpha = 100
    canvas.drawLine(43f, 146f, 221f, 146f, paint)
    if (fraction > 0f) {
      paint.color = accent
      canvas.drawLine(43f, 146f, 43f + 178f * fraction, 146f, paint)
    }
  }

  private fun drawAnalog(canvas: Canvas, fraction: Float, hasReading: Boolean) {
    paint.style = Paint.Style.FILL
    paint.color = textShadow
    canvas.drawCircle(CENTER_X, DIAL_Y, 92f, paint)
    paint.style = Paint.Style.STROKE
    paint.color = track
    paint.alpha = 120
    paint.strokeWidth = 1.5f
    canvas.drawCircle(CENTER_X, DIAL_Y, 90.5f, paint)
    paint.strokeCap = Paint.Cap.BUTT
    for (index in dialTicks.indices) {
      val marks = dialTicks[index]
      val major = index % 4 == 0
      paint.style = Paint.Style.STROKE
      paint.color = if (hasReading && index <= fraction * TICKS) accent else secondary
      paint.alpha = if (major) 255 else 145
      paint.strokeWidth = if (major) 2f else 1f
      canvas.drawLine(marks[0], marks[1], marks[2], marks[3], paint)
      if (index % 8 == 0) {
        paint.style = Paint.Style.FILL
        paint.typeface = labels
        paint.textSize = 10f
        paint.color = secondary
        canvas.drawText(scaleLabels[index / 8], marks[4], marks[5], paint)
      }
    }
    if (hasReading) {
      canvas.save()
      canvas.rotate(DIAL_START + DIAL_SWEEP * fraction, CENTER_X, DIAL_Y)
      paint.style = Paint.Style.STROKE
      paint.strokeCap = Paint.Cap.ROUND
      paint.strokeWidth = 2.6f
      paint.color = accent
      canvas.drawLine(CENTER_X - 8f, DIAL_Y, CENTER_X + 55f, DIAL_Y, paint)
      canvas.restore()
      paint.style = Paint.Style.FILL
      canvas.drawCircle(CENTER_X, DIAL_Y, 4f, paint)
    }
    drawReadout(canvas, 143f, 48f, 162f)
  }

  private fun drawReadout(canvas: Canvas, baseline: Float, size: Float, unitBaseline: Float) {
    val speed = speedText()
    paint.style = Paint.Style.FILL
    paint.color = foreground
    paint.typeface = digits
    paint.textSize = if (speed.length > 3) size * 3 / speed.length else size
    canvas.drawText(speed, CENTER_X, baseline, paint)
    paint.color = secondary
    paint.typeface = labels
    paint.textSize = 13f
    canvas.drawText("km/h", CENTER_X, unitBaseline, paint)
  }

  private fun traceRibbon(sweep: Float) {
    val edge = (sweep / SWEEP * RIBBON_STEPS).coerceIn(0f, RIBBON_STEPS.toFloat())
    val last = edge.toInt()
    val a = ribbonPoints[last]
    val b = ribbonPoints[minOf(last + 1, RIBBON_STEPS)]
    val remainder = edge - last
    ribbon.rewind()
    ribbon.moveTo(ribbonPoints[0][0], ribbonPoints[0][1])
    for (index in 1..last) {
      val point = ribbonPoints[index]
      ribbon.lineTo(point[0], point[1])
    }
    ribbon.lineTo(a[0] + (b[0] - a[0]) * remainder, a[1] + (b[1] - a[1]) * remainder)
    ribbon.lineTo(a[2] + (b[2] - a[2]) * remainder, a[3] + (b[3] - a[3]) * remainder)
    for (index in last downTo 0) {
      val point = ribbonPoints[index]
      ribbon.lineTo(point[2], point[3])
    }
    ribbon.close()
  }

  private fun drawPointer(canvas: Canvas, sweep: Float) {
    val angle = Math.toRadians((START + sweep).toDouble())
    val x = CENTER_X + RADIUS_X * cos(angle).toFloat()
    val y = CENTER_Y + RADIUS_Y * sin(angle).toFloat()
    val rotation = Math.toDegrees(kotlin.math.atan2(
      sin(angle) / RADIUS_Y,
      cos(angle) / RADIUS_X,
    )).toFloat()
    canvas.save()
    canvas.translate(x, y)
    canvas.rotate(rotation)
    marker.rewind()
    marker.moveTo(-13f, 0f)
    marker.lineTo(-4f, -3.5f)
    marker.lineTo(10f, -2.4f)
    marker.lineTo(14f, 0f)
    marker.lineTo(10f, 2.4f)
    marker.lineTo(-4f, 3.5f)
    marker.close()
    paint.style = Paint.Style.STROKE
    paint.strokeCap = Paint.Cap.ROUND
    paint.color = glow
    paint.alpha = 72
    paint.strokeWidth = 7f
    canvas.drawPath(marker, paint)
    paint.style = Paint.Style.FILL
    paint.color = glint
    canvas.drawPath(marker, paint)
    paint.style = Paint.Style.STROKE
    paint.color = accent
    paint.strokeWidth = 0.9f
    canvas.drawPath(marker, paint)
    paint.color = glint
    canvas.drawLine(16f, 0f, 19f, 0f, paint)
    canvas.restore()
  }

  private fun mix(first: Int, second: Int, fraction: Float): Int {
    fun channel(shift: Int): Int {
      val start = (first ushr shift) and 255
      val end = (second ushr shift) and 255
      return (start + (end - start) * fraction).roundToInt()
    }
    return (255 shl 24) or (channel(16) shl 16) or (channel(8) shl 8) or channel(0)
  }

  private fun ease(t: Float, start: Float, end: Float): Float {
    val fraction = ((t - start) / (end - start)).coerceIn(0f, 1f)
    return fraction * fraction * (3 - 2 * fraction)
  }
}
