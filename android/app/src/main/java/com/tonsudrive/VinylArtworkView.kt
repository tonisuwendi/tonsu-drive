package com.tonsudrive

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.SweepGradient
import android.os.Build
import android.os.SystemClock
import android.view.View
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

class VinylArtworkView(context: Context) : View(context) {
  private val density = resources.displayMetrics.density

  private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
  private val groovePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
  }
  private val arcRect = RectF()
  private val shaderMatrix = Matrix()

  private var primaryColor = 0xFF3E7CB1.toInt()
  private var secondaryColor = 0xFF1E3F66.toInt()
  private var darkTheme = true
  private var hero = false
  private var spinning = false
  private var reducedMotion = false
  private var trackKey = ""

  // Physical rotational inertia state (smooth spin-up & coast-to-stop, zero abrupt freeze)
  private var angleDeg = 0f
  private var angularVelocity = 0f // deg/sec (target: 18 deg/sec -> 20s per revolution)
  private var breathPhase = 0f
  private var lastFrameMs = 0L
  private var animating = false

  // Cached geometry & shaders (zero allocations inside onDraw)
  private var cachedW = 0
  private var cachedH = 0
  private var cx = 0f
  private var cy = 0f
  private var discRadius = 0f
  private var labelRadius = 0f

  private var haloShader: Shader? = null
  private var bezelShader: Shader? = null
  private var vinylBaseShader: Shader? = null
  private var sheenShader: Shader? = null
  private var labelShader: Shader? = null
  private var labelAccentBandShader: Shader? = null
  private var labelVignetteShader: Shader? = null
  private var spindleShader: Shader? = null

  private val tick = Runnable {
    animating = false
    invalidate()
  }

  fun setPalette(primary: Int, secondary: Int) {
    if (primaryColor == primary && secondaryColor == secondary) return
    primaryColor = primary
    secondaryColor = secondary
    rebuildShaders()
    invalidate()
  }

  fun setDarkTheme(value: Boolean) {
    if (darkTheme == value) return
    darkTheme = value
    rebuildShaders()
    invalidate()
  }

  fun setHero(value: Boolean) {
    if (hero == value) return
    hero = value
    rebuildShaders()
    invalidate()
  }

  fun setSpinning(value: Boolean) {
    if (spinning == value) return
    spinning = value
    lastFrameMs = 0L
    // Keep animating briefly on pause so the platter coasts smoothly to a halt!
    invalidate()
  }

  fun setReducedMotion(value: Boolean) {
    if (reducedMotion == value) return
    reducedMotion = value
    if (value) {
      angularVelocity = 0f
      stopAnimation()
    }
    invalidate()
  }

  fun setTrackKey(key: String?) {
    val next = key.orEmpty()
    if (trackKey == next) return
    trackKey = next
    angleDeg = 0f
    angularVelocity = 0f
    breathPhase = 0f
    lastFrameMs = 0L
    invalidate()
  }

  private fun dp(value: Float) = value * density

  private fun animatorsAllowed(): Boolean =
    !reducedMotion &&
      (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || ValueAnimator.areAnimatorsEnabled())

  private fun scheduleNextFrame() {
    if (animating || !isAttachedToWindow || windowVisibility != VISIBLE) return
    animating = true
    postOnAnimation(tick)
  }

  private fun stopAnimation() {
    removeCallbacks(tick)
    animating = false
    lastFrameMs = 0L
  }

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
    super.onSizeChanged(w, h, oldw, oldh)
    cachedW = w
    cachedH = h
    rebuildShaders()
  }

  override fun onWindowVisibilityChanged(visibility: Int) {
    super.onWindowVisibilityChanged(visibility)
    if (visibility != VISIBLE) {
      angularVelocity = 0f
      stopAnimation()
    } else {
      lastFrameMs = 0L
      invalidate()
    }
  }

  override fun onDetachedFromWindow() {
    angularVelocity = 0f
    stopAnimation()
    super.onDetachedFromWindow()
  }

  private fun rebuildShaders() {
    val w = cachedW.toFloat()
    val h = cachedH.toFloat()
    if (w <= 0f || h <= 0f) return

    cx = w * 0.5f
    cy = h * 0.5f
    val minDim = minOf(w, h)
    discRadius = minDim * (if (hero) 0.452f else 0.475f)
    labelRadius = discRadius * (if (hero) 0.365f else 0.41f)

    val pRgb = primaryColor and 0x00FFFFFF
    val sRgb = secondaryColor and 0x00FFFFFF

    // 1. Soft luminous atmospheric halo behind the platter
    val haloRadius = minDim * 0.5f
    val haloAlpha = if (darkTheme) 0x42 else 0x2A
    haloShader = RadialGradient(
      cx, cy, haloRadius,
      intArrayOf(
        pRgb or (haloAlpha shl 24),
        sRgb or ((haloAlpha / 2) shl 24),
        pRgb,
      ),
      floatArrayOf(0.55f, 0.82f, 1f),
      Shader.TileMode.CLAMP,
    )

    // 2. Machined metallic outer bezel rim (anodized gunmetal in dark, brushed aluminum in light)
    val bezelColors = if (darkTheme) {
      intArrayOf(
        0xFF343E4E.toInt(), 0xFF71819A.toInt(), 0xFF1D232E.toInt(),
        0xFF141820.toInt(), 0xFF536278.toInt(), 0xFF1A202B.toInt(),
        0xFF343E4E.toInt(),
      )
    } else {
      intArrayOf(
        0xFFD4DCE6.toInt(), 0xFFFFFFFF.toInt(), 0xFF9AA7B8.toInt(),
        0xFFBCC6D4.toInt(), 0xFFF5F8FC.toInt(), 0xFF9CA9BA.toInt(),
        0xFFD4DCE6.toInt(),
      )
    }
    bezelShader = SweepGradient(
      cx, cy, bezelColors,
      floatArrayOf(0f, 0.14f, 0.32f, 0.50f, 0.66f, 0.84f, 1f),
    ).apply {
      shaderMatrix.setRotate(-38f, cx, cy)
      setLocalMatrix(shaderMatrix)
    }

    // 3. Deep 180g obsidian vinyl body
    vinylBaseShader = RadialGradient(
      cx, cy, discRadius,
      intArrayOf(
        0xFF0A0D13.toInt(),
        0xFF131822.toInt(),
        0xFF0C1017.toInt(),
        0xFF171D28.toInt(),
        0xFF090C11.toInt(),
      ),
      floatArrayOf(0f, 0.36f, 0.58f, 0.88f, 1f),
      Shader.TileMode.CLAMP,
    )

    // 4. Anisotropic conical light reflection (stays stationary in 3D room light)
    val tintHighlight = mixColors(0xFFFFFFFF.toInt(), primaryColor, 0.24f) and 0x00FFFFFF
    sheenShader = SweepGradient(
      cx, cy,
      intArrayOf(
        tintHighlight,
        tintHighlight or (0x2E shl 24),
        0x48FFFFFF,
        tintHighlight or (0x22 shl 24),
        tintHighlight,
        tintHighlight,
        tintHighlight or (0x1E shl 24),
        0x36FFFFFF,
        tintHighlight or (0x1A shl 24),
        tintHighlight,
      ),
      floatArrayOf(0.00f, 0.06f, 0.11f, 0.17f, 0.25f, 0.50f, 0.56f, 0.61f, 0.67f, 0.76f),
    ).apply {
      shaderMatrix.setRotate(-135f, cx, cy)
      setLocalMatrix(shaderMatrix)
    }

    // 5. Rich two-tone luxury center label
    val brightPrimary = liftColor(primaryColor, 0.22f)
    val deepSecondary = darkenColor(secondaryColor, 0.28f)
    labelShader = LinearGradient(
      cx - labelRadius, cy - labelRadius,
      cx + labelRadius, cy + labelRadius,
      intArrayOf(brightPrimary, primaryColor, deepSecondary),
      floatArrayOf(0f, 0.48f, 1f),
      Shader.TileMode.CLAMP,
    )
    labelAccentBandShader = LinearGradient(
      cx - labelRadius, cy,
      cx + labelRadius, cy,
      intArrayOf(0x36FFFFFF, 0x10FFFFFF, 0x00000000),
      floatArrayOf(0f, 0.55f, 1f),
      Shader.TileMode.CLAMP,
    )
    labelVignetteShader = RadialGradient(
      cx, cy, labelRadius,
      intArrayOf(0x22FFFFFF, 0x00000000, 0x46000000),
      floatArrayOf(0f, 0.64f, 1f),
      Shader.TileMode.CLAMP,
    )

    // 6. Machined brushed-silver center spindle hub
    val spindleOuter = maxOf(dp(if (hero) 11.5f else 4f), labelRadius * (if (hero) 0.20f else 0.30f))
    spindleShader = LinearGradient(
      cx - spindleOuter, cy - spindleOuter,
      cx + spindleOuter, cy + spindleOuter,
      intArrayOf(0xFFF6F8FC.toInt(), 0xFFA2AEBE.toInt(), 0xFF475364.toInt(), 0xFFE3E9F2.toInt()),
      floatArrayOf(0f, 0.36f, 0.72f, 1f),
      Shader.TileMode.CLAMP,
    )
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    if (discRadius <= 0f) return

    val motionEnabled = animatorsAllowed()
    val targetVelocity = if (hero && spinning && motionEnabled) TARGET_DEG_PER_SEC else 0f

    val now = SystemClock.uptimeMillis()
    val dt = if (lastFrameMs == 0L) 0f else ((now - lastFrameMs).coerceIn(0L, 64L)) / 1000f
    lastFrameMs = now

    if (!motionEnabled) {
      angularVelocity = 0f
    } else if (dt > 0f) {
      // Silky physical platter inertia: accelerates over ~0.55s, coasts gently to stop over ~0.65s
      val accel = if (targetVelocity > angularVelocity) 34f else 28f
      val delta = targetVelocity - angularVelocity
      val step = accel * dt
      angularVelocity = if (abs(delta) <= step) targetVelocity else angularVelocity + if (delta > 0f) step else -step

      if (angularVelocity > 0.05f) {
        angleDeg = (angleDeg + angularVelocity * dt) % 360f
      }
      if (targetVelocity > 0f) {
        breathPhase = (breathPhase + dt * (2f * PI.toFloat() / 4.4f)) % (2f * PI.toFloat())
      }
    }

    val spinRatio = (angularVelocity / TARGET_DEG_PER_SEC).coerceIn(0f, 1f)

    // --- LAYER 1: Ambient breathing rim halo + drop shadow + machined platter bezel ---
    if (hero) {
      paint.style = Paint.Style.FILL
      val breathFactor = 0.86f + 0.14f * sin(breathPhase) * spinRatio
      paint.alpha = (255f * breathFactor).toInt().coerceIn(180, 255)
      paint.shader = haloShader
      canvas.drawCircle(cx, cy, minOf(cachedW, cachedH) * 0.5f, paint)
      paint.shader = null

      paint.color = if (darkTheme) 0x7A000000 else 0x3A101E38
      canvas.drawCircle(cx, cy + dp(7f), discRadius * 1.015f, paint)
    }

    val bezelThickness = if (hero) dp(2.4f) else dp(1.2f)
    paint.style = Paint.Style.FILL
    paint.alpha = 255
    paint.shader = bezelShader
    canvas.drawCircle(cx, cy, discRadius + bezelThickness, paint)
    paint.shader = null

    paint.style = Paint.Style.FILL
    paint.alpha = 255
    paint.shader = vinylBaseShader
    canvas.drawCircle(cx, cy, discRadius, paint)
    paint.shader = null

    // --- LAYER 2: Rotating micro-grooves, subtle organic groove highlights & bespoke label ---
    canvas.save()
    if (hero && angleDeg != 0f) {
      canvas.rotate(angleDeg, cx, cy)
    }

    val outerGrooveR = discRadius * 0.962f
    val innerGrooveR = labelRadius * 1.18f
    val grooveCount = if (hero) 30 else 5
    if (outerGrooveR > innerGrooveR) {
      val span = outerGrooveR - innerGrooveR
      for (i in 0 until grooveCount) {
        val t = i.toFloat() / (grooveCount - 1).coerceAtLeast(1)
        val r = innerGrooveR + span * t
        val isTrackGap = hero && (i == 10 || i == 21)
        groovePaint.strokeCap = Paint.Cap.BUTT
        groovePaint.strokeWidth = if (isTrackGap) dp(1.1f) else dp(0.65f)
        groovePaint.color = if (isTrackGap) 0x20FFFFFF else if (i % 2 == 0) 0x11FFFFFF else 0x09FFFFFF
        canvas.drawCircle(cx, cy, r, groovePaint)
      }

      // Subtle rotating micro-reflection arcs inside the grooves so the platter's
      // physical rotation is gracefully perceptible across the entire disc
      if (hero) {
        groovePaint.strokeCap = Paint.Cap.ROUND
        val r1 = innerGrooveR + span * 0.28f
        arcRect.set(cx - r1, cy - r1, cx + r1, cy + r1)
        groovePaint.strokeWidth = dp(1.1f)
        groovePaint.color = 0x1CFFFFFF
        canvas.drawArc(arcRect, -22f, 48f, false, groovePaint)
        canvas.drawArc(arcRect, 158f, 38f, false, groovePaint)

        val r2 = innerGrooveR + span * 0.64f
        arcRect.set(cx - r2, cy - r2, cx + r2, cy + r2)
        groovePaint.strokeWidth = dp(1.0f)
        groovePaint.color = 0x18FFFFFF
        canvas.drawArc(arcRect, 42f, 54f, false, groovePaint)
        canvas.drawArc(arcRect, 222f, 44f, false, groovePaint)

        val r3 = innerGrooveR + span * 0.86f
        arcRect.set(cx - r3, cy - r3, cx + r3, cy + r3)
        groovePaint.strokeWidth = dp(0.9f)
        groovePaint.color = 0x16FFFFFF
        canvas.drawArc(arcRect, -108f, 42f, false, groovePaint)
      }
    }

    // Glossy inner run-out ring just outside the label
    groovePaint.strokeWidth = if (hero) dp(1.0f) else dp(0.75f)
    groovePaint.color = 0x24FFFFFF
    canvas.drawCircle(cx, cy, labelRadius * 1.06f, groovePaint)

    // Bespoke silk-gradient center label
    paint.style = Paint.Style.FILL
    paint.alpha = 255
    paint.shader = labelShader
    canvas.drawCircle(cx, cy, labelRadius, paint)

    // Architectural half-disc tonal inlay (gives unmistakable, classy rotational motion!)
    if (hero) {
      arcRect.set(cx - labelRadius, cy - labelRadius, cx + labelRadius, cy + labelRadius)
      paint.shader = labelAccentBandShader
      canvas.drawArc(arcRect, -125f, 150f, true, paint)
    }

    paint.shader = labelVignetteShader
    canvas.drawCircle(cx, cy, labelRadius, paint)
    paint.shader = null

    // Precision watchmaker-style graphic ornament on the hero center label
    if (hero) {
      groovePaint.strokeCap = Paint.Cap.ROUND
      groovePaint.strokeWidth = dp(1.0f)
      groovePaint.color = 0x44FFFFFF
      canvas.drawCircle(cx, cy, labelRadius * 0.88f, groovePaint)

      // 12 crisp radial micro-indices around the outer label track (modern horology feel)
      val tickOuter = labelRadius * 0.84f
      val tickInnerMajor = labelRadius * 0.72f
      val tickInnerMinor = labelRadius * 0.77f
      for (i in 0 until 12) {
        val major = i % 3 == 0
        val rad = Math.toRadians(i * 30.0)
        val cosA = cos(rad).toFloat()
        val sinA = sin(rad).toFloat()
        val inner = if (major) tickInnerMajor else tickInnerMinor
        groovePaint.strokeWidth = if (major) dp(1.5f) else dp(0.9f)
        groovePaint.color = if (major) 0x88FFFFFF.toInt() else 0x38FFFFFF
        canvas.drawLine(
          cx + cosA * inner, cy + sinA * inner,
          cx + cosA * tickOuter, cy + sinA * tickOuter,
          groovePaint,
        )
      }

      // Three graduated acoustic resonance arcs in one quadrant (modern Tonsu signature)
      val arcRadii = floatArrayOf(0.58f, 0.46f, 0.34f)
      val arcAlphas = intArrayOf(0xB8, 0x7A, 0x48)
      for (idx in arcRadii.indices) {
        val r = labelRadius * arcRadii[idx]
        arcRect.set(cx - r, cy - r, cx + r, cy + r)
        groovePaint.strokeWidth = dp(1.8f - idx * 0.25f)
        groovePaint.color = (arcAlphas[idx] shl 24) or 0x00FFFFFF
        canvas.drawArc(arcRect, -62f, 76f, false, groovePaint)
      }

      // Subtle dark inner label rim bevel
      groovePaint.strokeWidth = dp(1.0f)
      groovePaint.color = 0x48000000
      canvas.drawCircle(cx, cy, labelRadius, groovePaint)
    }

    canvas.restore()

    // --- LAYER 3: Stationary anisotropic conical light reflection ---
    paint.style = Paint.Style.FILL
    paint.alpha = 255
    paint.shader = sheenShader
    canvas.drawCircle(cx, cy, discRadius, paint)
    paint.shader = null

    groovePaint.strokeWidth = if (hero) dp(1.0f) else dp(0.7f)
    groovePaint.color = if (darkTheme) 0x2AFFFFFF else 0x33FFFFFF
    canvas.drawCircle(cx, cy, discRadius - dp(0.5f), groovePaint)

    // --- LAYER 4: Stationary machined brushed-silver center spindle hub ---
    val spindleOuter = maxOf(dp(if (hero) 11.5f else 3.8f), labelRadius * (if (hero) 0.19f else 0.28f))
    val spindleBore = spindleOuter * 0.44f

    paint.style = Paint.Style.FILL
    paint.color = 0x55000000
    canvas.drawCircle(cx, cy + dp(if (hero) 1.2f else 0.5f), spindleOuter, paint)

    paint.alpha = 255
    paint.shader = spindleShader
    canvas.drawCircle(cx, cy, spindleOuter, paint)
    paint.shader = null

    paint.color = 0xFF0A0D13.toInt()
    canvas.drawCircle(cx, cy, spindleBore, paint)

    groovePaint.strokeWidth = dp(if (hero) 0.9f else 0.5f)
    groovePaint.color = 0x55FFFFFF
    canvas.drawCircle(cx, cy, spindleOuter, groovePaint)

    val needsNextFrame = motionEnabled && hero && (spinning || angularVelocity > 0.05f)
    if (needsNextFrame) {
      scheduleNextFrame()
    } else {
      lastFrameMs = 0L
    }
  }

  private fun mixColors(a: Int, b: Int, ratio: Float): Int {
    val t = ratio.coerceIn(0f, 1f)
    val r = (Color.red(a) + (Color.red(b) - Color.red(a)) * t).toInt()
    val g = (Color.green(a) + (Color.green(b) - Color.green(a)) * t).toInt()
    val bl = (Color.blue(a) + (Color.blue(b) - Color.blue(a)) * t).toInt()
    return Color.rgb(r, g, bl)
  }

  private fun liftColor(color: Int, amount: Float): Int = mixColors(color, Color.WHITE, amount)
  private fun darkenColor(color: Int, amount: Float): Int = mixColors(color, Color.BLACK, amount)

  private companion object {
    // 20 seconds per full 360-degree revolution (smooth, graceful, readable motion)
    const val TARGET_DEG_PER_SEC = 18f
  }
}
