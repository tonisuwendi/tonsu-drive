package com.tonsudrive

import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import com.facebook.react.bridge.ReadableMap
import kotlin.math.pow

internal data class RoadPoint(val x: Float, val y: Float)

internal data class RoadLane(val slope: Float, val endY: Float)

/** Coordinates are in the same uncropped artwork pixels as the clean-road patch. */
internal data class RoadCalibration(
  val width: Float,
  val height: Float,
  val vanishingPoint: RoadPoint,
  val lanes: List<RoadLane>,
  val occlusion: List<RoadPoint>,
  val color: Int,
  val motionMultiplier: Double = DrivingRoadMotion.DEFAULT_MOTION_MULTIPLIER,
  val maxMotionRate: Double = DrivingRoadMotion.MAX_ANIMATION_RATE,
) {
  fun coverScale(viewWidth: Int, viewHeight: Int) = maxOf(viewWidth / width, viewHeight / height)

  fun laneX(lane: RoadLane, depth: Float) = vanishingPoint.x + lane.slope * depth

  companion object {
    fun fromMap(map: ReadableMap): RoadCalibration {
      val vanishing = requireNotNull(map.getMap("vanishingPoint"))
      val lanes = requireNotNull(map.getArray("lanes"))
      val occlusion = requireNotNull(map.getArray("occlusion"))
      fun positiveNumber(key: String, fallback: Double): Double =
        if (map.hasKey(key) && !map.isNull(key)) {
          map.getDouble(key).takeIf { it.isFinite() && it > 0.0 } ?: fallback
        } else fallback

      return RoadCalibration(
        map.getDouble("width").toFloat(),
        map.getDouble("height").toFloat(),
        RoadPoint(vanishing.getDouble("x").toFloat(), vanishing.getDouble("y").toFloat()),
        List(lanes.size()) { index ->
          val lane = requireNotNull(lanes.getMap(index))
          RoadLane(lane.getDouble("slope").toFloat(), lane.getDouble("endY").toFloat())
        },
        List(occlusion.size()) { index ->
          val point = requireNotNull(occlusion.getMap(index))
          RoadPoint(point.getDouble("x").toFloat(), point.getDouble("y").toFloat())
        },
        map.getInt("color"),
        motionMultiplier = positiveNumber("motionMultiplier", DrivingRoadMotion.DEFAULT_MOTION_MULTIPLIER),
        maxMotionRate = positiveNumber("maxMotionRate", DrivingRoadMotion.MAX_ANIMATION_RATE),
      )
    }
  }
}

internal class CalibratedRoadMarkings(private val calibration: RoadCalibration) {
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    color = calibration.color or 0xFF000000.toInt()
  }
  private val stripe = Path()
  private val visibleRoad = Path().apply {
    fillType = Path.FillType.EVEN_ODD
    addRect(0f, 0f, calibration.width, calibration.height, Path.Direction.CW)
    calibration.occlusion.forEachIndexed { index, point ->
      if (index == 0) moveTo(point.x, point.y) else lineTo(point.x, point.y)
    }
    close()
  }

  fun draw(canvas: Canvas, viewWidth: Int, viewHeight: Int, travel: Double) {
    val horizonY = calibration.vanishingPoint.y
    val unit = calibration.coverScale(viewWidth, viewHeight)
    canvas.save()
    canvas.translate((viewWidth - calibration.width * unit) / 2, (viewHeight - calibration.height * unit) / 2)
    canvas.scale(unit, unit)
    canvas.clipPath(visibleRoad)
    // Three dash intervals per motion cycle. Exponential spacing expands both
    // the gaps and paint as they approach the viewer.
    val interval = (travel * 3 % 1).toFloat()
    val near = 3f
    val far = calibration.height - horizonY
    val count = 11
    val ratio = (far / near).pow(1f / (count - 1))
    for (index in 0 until count) {
      val depth = near * ratio.pow(index + interval)
      if (depth >= far) break
      val fadeAtHorizon = (depth / 28f).coerceAtMost(1f)
      val foreground = ((depth / far - 0.75f) / 0.25f).coerceIn(0f, 1f)
      paint.alpha = (205 * fadeAtHorizon * (1 - foreground * 0.24f)).toInt()
      for (lane in calibration.lanes) {
        val bottom = minOf(depth * 1.17f, lane.endY - horizonY)
        if (bottom <= depth) continue
        val topX = calibration.laneX(lane, depth)
        val bottomX = calibration.laneX(lane, bottom)
        val topHalfWidth = depth * 0.019f
        val bottomHalfWidth = bottom * 0.019f
        stripe.rewind()
        stripe.moveTo(topX - topHalfWidth, horizonY + depth)
        stripe.lineTo(topX + topHalfWidth, horizonY + depth)
        stripe.lineTo(bottomX + bottomHalfWidth, horizonY + bottom)
        stripe.lineTo(bottomX - bottomHalfWidth, horizonY + bottom)
        stripe.close()
        canvas.drawPath(stripe, paint)
      }
    }
    canvas.restore()
  }
}
