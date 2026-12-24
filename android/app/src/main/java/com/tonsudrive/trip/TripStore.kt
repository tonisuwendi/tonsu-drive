package com.tonsudrive.trip

import android.content.Context
import android.provider.Settings
import org.json.JSONObject

internal class TripStore(context: Context) {
  private val preferences = context.getSharedPreferences("trips.v1", Context.MODE_PRIVATE)
  private val boot = Settings.Global.getInt(context.contentResolver, Settings.Global.BOOT_COUNT, -1)

  fun restore(now: Long, wallTime: Long): Pair<TripRecord, Long>? {
    val json = parse(preferences.all[ACTIVE]) ?: return null
    val record = decode(json) ?: return null
    if (json.has("endedAt") || preferences.contains(PREFIX + record.id)) return null
    val checkpoint = json.optLong("observed", json.optLong("checkpoint", -1))
    val gap = if (boot >= 0 && json.optInt("boot", -1) == boot && checkpoint in 0..now) {
      now - checkpoint
    } else {
      (wallTime - (record.lastObservedAt ?: json.optLong("checkpointWall", wallTime))).coerceAtLeast(0)
    }
    return record to gap
  }

  fun checkpoint(record: TripRecord, observed: Long) {
    val json = record.toJson().put("boot", boot).put("observed", observed)
    preferences.edit().putString(ACTIVE, json.toString()).apply()
  }

  fun complete(record: TripRecord) {
    // The stable ID and the active removal share one atomic preference update.
    preferences.edit().remove(ACTIVE).putString(PREFIX + record.id, record.toJson().toString()).apply()
  }

  fun history(): List<TripRecord> = preferences.all.mapNotNull { (key, value) ->
    if (!key.startsWith(PREFIX)) return@mapNotNull null
    val record = parse(value)?.let(::decode)
    record?.takeIf { it.endedAt != null && key == PREFIX + it.id }
  }.sortedWith(compareByDescending<TripRecord> { it.startedAt }.thenByDescending { it.endedAt })

  fun delete(id: String) = preferences.edit().remove(PREFIX + id).apply()

  fun clear() {
    val edit = preferences.edit()
    preferences.all.keys.filter { it.startsWith(PREFIX) }.forEach { edit.remove(it) }
    edit.apply()
  }

  private fun parse(value: Any?): JSONObject? =
    (value as? String)?.let { runCatching { JSONObject(it) }.getOrNull() }

  private fun decode(json: JSONObject): TripRecord? = runCatching {
    check(json.getInt("version") == 1)
    val record = TripRecord(
      id = json.getString("id"),
      startedAt = json.getLong("startedAt"),
      endedAt = if (json.has("endedAt")) json.getLong("endedAt") else null,
      elapsedMs = json.getLong("elapsedMs"),
      movingMs = json.getLong("movingMs"),
      stoppedMs = json.getLong("stoppedMs"),
      distanceMeters = json.getDouble("distanceMeters"),
      maxKmh = json.getDouble("maxKmh"),
      positionGaps = json.optBoolean("positionGaps"),
      lastObservedAt = json.optLong("lastObservedAt", -1).takeIf { it > 0 },
      interrupted = json.optBoolean("interrupted"),
    )
    check(record.id.isNotBlank() && record.startedAt > 0)
    check(record.endedAt == null || record.endedAt >= record.startedAt)
    check(record.movingMs in 0..record.elapsedMs && record.stoppedMs in 0..(record.elapsedMs - record.movingMs))
    check(record.distanceMeters.isFinite() && record.distanceMeters >= 0 && record.maxKmh in 0.0..300.0)
    record
  }.getOrNull()

  private companion object {
    const val ACTIVE = "active"
    const val PREFIX = "trip."
  }
}

internal fun TripRecord.toJson() = JSONObject().apply {
  put("version", 1)
  put("id", id)
  put("startedAt", startedAt)
  put("endedAt", endedAt)
  put("elapsedMs", elapsedMs)
  put("movingMs", movingMs)
  put("stoppedMs", stoppedMs)
  put("distanceMeters", distanceMeters)
  put("maxKmh", maxKmh)
  put("positionGaps", positionGaps)
  put("lastObservedAt", lastObservedAt)
  put("interrupted", interrupted)
}
