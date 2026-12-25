package com.tonsudrive

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Shader
import android.os.Build
import android.os.SystemClock
import android.view.View
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.sin

class WaveProgressView(context: Context) : View(context) {
  private val density = resources.displayMetrics.density
  private val activePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
    strokeCap = Paint.Cap.ROUND
    strokeJoin = Paint.Join.ROUND
  }
  private val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
    strokeCap = Paint.Cap.ROUND
  }
  private val thumbPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.FILL
  }
  private val haloPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.FILL
  }
  private val shimmerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
    strokeCap = Paint.Cap.ROUND
  }
  private val wavePath = Path()

  private var positionMs = 0.0
  private var durationMs = 0.0
  private var playing = false
  private var buffering = false
  private var seeking = false
  private var seekFraction = 0f
  private var reducedMotion = false
  private var compact = false

  private var activeColor = 0xFF8EC5FF.toInt()
  private var trackColor = 0x38F5F7FA
  private var thumbColor = 0xFFF5F7FA.toInt()

  private var syncUptimeMs = SystemClock.uptimeMillis()
  private var lastFrameMs = 0L
  private var wavePhase = 0f
  private var waveAmplitude = 0f
  private var thumbScale = 0f
  private var shimmerPhase = 0f
  private var animating = false

  private val tick = Runnable {
    animating = false
    invalidate()
  }

  fun setPositionMs(value: Double) {
    val clean = if (value.isFinite() && value >= 0) value else 0.0
    positionMs = clean
    syncUptimeMs = SystemClock.uptimeMillis()
    invalidateAndSchedule()
  }

  fun setDurationMs(value: Double) {
    val clean = if (value.isFinite() && value > 0) value else 0.0
    if (durationMs == clean) return
    durationMs = clean
    invalidateAndSchedule()
  }

  fun setPlaying(value: Boolean) {
    if (playing == value) return
    playing = value
    syncUptimeMs = SystemClock.uptimeMillis()
    lastFrameMs = 0L
    invalidateAndSchedule()
  }

  fun setBuffering(value: Boolean) {
    if (buffering == value) return
    buffering = value
    syncUptimeMs = SystemClock.uptimeMillis()
    lastFrameMs = 0L
    invalidateAndSchedule()
  }

  fun setSeeking(value: Boolean) {
    if (seeking == value) return
    seeking = value
    lastFrameMs = 0L
    invalidateAndSchedule()
  }

  fun setSeekFraction(value: Double) {
    val next = if (value.isFinite()) value.toFloat().coerceIn(0f, 1f) else 0f
    if (seekFraction == next) return
    seekFraction = next
    invalidate()
  }

  fun setReducedMotion(value: Boolean) {
    if (reducedMotion == value) return
    reducedMotion = value
    if (value) {
      waveAmplitude = 0f
      shimmerPhase = 0f
    }
    invalidateAndSchedule()
  }

  fun setCompact(value: Boolean) {
    if (compact == value) return
    compact = value
    invalidate()
  }

  fun setPalette(active: Int, track: Int, thumb: Int) {
    if (activeColor == active && trackColor == track && thumbColor == thumb) return
    activeColor = active
    trackColor = track
    thumbColor = thumb
    invalidate()
  }

  private fun dp(value: Float) = value * density

  private fun animatorsAllowed(): Boolean =
    !reducedMotion &&
      (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || ValueAnimator.areAnimatorsEnabled())

  private fun currentFraction(nowMs: Long): Float {
    if (seeking) return seekFraction
    if (durationMs <= 0.0) return 0f
    val livePosition = if (playing && !buffering) {
      val elapsed = (nowMs - syncUptimeMs).coerceIn(0L, 4000L)
      (positionMs + elapsed).coerceAtMost(durationMs)
    } else {
      positionMs.coerceIn(0.0, durationMs)
    }
    return (livePosition / durationMs).toFloat().coerceIn(0f, 1f)
  }

  private fun invalidateAndSchedule() {
    invalidate()
  }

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

  override fun onWindowVisibilityChanged(visibility: Int) {
    super.onWindowVisibilityChanged(visibility)
    if (visibility != VISIBLE) stopAnimation()
    else {
      syncUptimeMs = SystemClock.uptimeMillis()
      invalidate()
    }
  }

  override fun onDetachedFromWindow() {
    stopAnimation()
    super.onDetachedFromWindow()
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    val w = width.toFloat()
    val h = height.toFloat()
    if (w <= 0f || h <= 0f) return

    val now = SystemClock.uptimeMillis()
    val dt = if (lastFrameMs == 0L) 0f else ((now - lastFrameMs).coerceIn(0L, 64L) / 1000f)
    lastFrameMs = now

    val motionEnabled = animatorsAllowed()
    val hasDuration = durationMs > 0.0
    val fraction = currentFraction(now)

    val targetAmp = if (motionEnabled && playing && !buffering && hasDuration && !seeking) 1f else 0f
    if (!motionEnabled) {
      waveAmplitude = 0f
    } else if (dt > 0f) {
      val speed = if (targetAmp > waveAmplitude) 3.1f else 3.6f
      val delta = targetAmp - waveAmplitude
      val step = speed * dt
      waveAmplitude = if (abs(delta) <= step) targetAmp else waveAmplitude + if (delta > 0f) step else -step
    }

    val targetThumb = if (seeking) 1f else 0f
    if (!motionEnabled) {
      thumbScale = targetThumb
    } else if (dt > 0f) {
      val delta = targetThumb - thumbScale
      val step = 7.5f * dt
      thumbScale = if (abs(delta) <= step) targetThumb else thumbScale + if (delta > 0f) step else -step
    }

    if (motionEnabled && waveAmplitude > 0.001f && playing && !buffering) {
      // Calm, relaxed phase flow (~0.62 cycles/sec) inspired by Android Auto
      wavePhase = (wavePhase + dt * (2f * PI.toFloat() * 0.62f)) % (2f * PI.toFloat())
    }
    if (motionEnabled && buffering) {
      shimmerPhase = (shimmerPhase + dt * 0.72f) % 1f
    } else {
      shimmerPhase = 0f
    }

    val padX = if (compact) dp(6f) else dp(10f)
    val startX = padX
    val endX = (w - padX).coerceAtLeast(startX + 1f)
    val span = endX - startX
    val centerY = h * 0.5f

    val strokeWidth = if (compact) dp(2.2f) else dp(3.1f)
    val trackStroke = if (compact) dp(2.0f) else dp(2.7f)
    // Gentle, refined low-amplitude wide wave (calm flowing ribbon, never spiky)
    val maxAmp = if (compact) dp(1.8f) else minOf(dp(2.9f), (h * 0.5f) - strokeWidth - dp(4f)).coerceAtLeast(dp(1.8f))
    val wavelength = if (compact) dp(26f) else dp(46f)
    val playheadX = startX + span * fraction

    val thumbHalfW = if (compact) dp(1.4f) else dp(1.6f) + dp(0.7f) * thumbScale
    val thumbHalfH = if (compact) dp(6.0f) else dp(8.5f) + dp(3.0f) * thumbScale
    val thumbGap = if (compact) dp(3.5f) else dp(4.5f) + dp(1.5f) * thumbScale

    // 1. Remaining straight muted track
    trackPaint.color = trackColor
    trackPaint.strokeWidth = trackStroke
    val trackStart = if (hasDuration || seeking) (playheadX + thumbGap).coerceAtMost(endX) else startX
    if (endX > trackStart) {
      canvas.drawLine(trackStart, centerY, endX, centerY, trackPaint)
    }

    // 2. Restrained buffering shimmer along track (no fake forward progress)
    if (buffering && motionEnabled) {
      val shimmerWidth = span * 0.34f
      val center = startX - shimmerWidth * 0.5f + (span + shimmerWidth) * shimmerPhase
      val baseRgb = activeColor and 0x00FFFFFF
      shimmerPaint.strokeWidth = trackStroke
      shimmerPaint.shader = LinearGradient(
        center - shimmerWidth * 0.5f, centerY,
        center + shimmerWidth * 0.5f, centerY,
        intArrayOf(baseRgb, baseRgb or (0x66 shl 24), baseRgb),
        floatArrayOf(0f, 0.5f, 1f),
        Shader.TileMode.CLAMP,
      )
      canvas.drawLine(startX, centerY, endX, centerY, shimmerPaint)
      shimmerPaint.shader = null
    }

    // 3. Completed wave (or clean flat line when paused/stopped)
    val activeEnd = (playheadX - thumbGap).coerceAtLeast(startX)
    if ((hasDuration || seeking) && activeEnd > startX + 0.5f) {
      activePaint.color = activeColor
      activePaint.strokeWidth = strokeWidth
      val ampPx = maxAmp * easeInOut(waveAmplitude)
      if (ampPx < 0.15f) {
        canvas.drawLine(startX, centerY, activeEnd, centerY, activePaint)
      } else {
        val activeLen = activeEnd - startX
        val stepPx = maxOf(2f, dp(2.2f))
        val samples = maxOf(8, (activeLen / stepPx).toInt())
        val taperLen = minOf(dp(16f), activeLen * 0.35f)
        val k = (2f * PI.toFloat()) / wavelength
        wavePath.rewind()
        for (i in 0..samples) {
          val localX = activeLen * (i.toFloat() / samples)
          val x = startX + localX
          val leftTaper = if (taperLen > 0f) smoothstep(0f, taperLen, localX) else 1f
          val rightTaper = if (taperLen > 0f) smoothstep(0f, taperLen, activeLen - localX) else 1f
          val y = centerY + ampPx * leftTaper * rightTaper * sin(localX * k - wavePhase)
          if (i == 0) wavePath.moveTo(x, y) else wavePath.lineTo(x, y)
        }
        canvas.drawPath(wavePath, activePaint)
      }
    }

    // 4. Seek handle / current position indicator
    if (hasDuration || seeking) {
      if (!compact && thumbScale > 0.02f) {
        haloPaint.color = (activeColor and 0x00FFFFFF) or ((48f * thumbScale).toInt() shl 24)
        canvas.drawCircle(playheadX, centerY, dp(15f) + dp(4f) * thumbScale, haloPaint)
      }
      thumbPaint.color = thumbColor
      val corner = thumbHalfW
      canvas.drawRoundRect(
        playheadX - thumbHalfW,
        centerY - thumbHalfH,
        playheadX + thumbHalfW,
        centerY + thumbHalfH,
        corner,
        corner,
        thumbPaint,
      )
    }

    val needsNextFrame = (playing && !buffering && hasDuration && !seeking) ||
      (motionEnabled && abs(waveAmplitude - targetAmp) > 0.002f) ||
      (motionEnabled && abs(thumbScale - targetThumb) > 0.005f) ||
      (motionEnabled && buffering)

    if (needsNextFrame) {
      scheduleNextFrame()
    } else {
      lastFrameMs = 0L
    }
  }

  private fun smoothstep(edge0: Float, edge1: Float, x: Float): Float {
    val t = ((x - edge0) / (edge1 - edge0)).coerceIn(0f, 1f)
    return t * t * (3f - 2f * t)
  }

  private fun easeInOut(t: Float): Float {
    val c = t.coerceIn(0f, 1f)
    return c * c * (3f - 2f * c)
  }
}
