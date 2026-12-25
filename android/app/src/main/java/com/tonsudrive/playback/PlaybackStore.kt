package com.tonsudrive.playback

import android.content.Context
import android.util.AtomicFile
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors

internal class PlaybackStore(context: Context) {
  private val file = AtomicFile(File(context.filesDir, "playback-session.json"))

  fun load(result: (PlaybackCheckpoint?) -> Unit) {
    disk.execute { result(runCatching { decode(String(file.readFully(), Charsets.UTF_8)) }.getOrNull()) }
  }

  fun save(state: PlaybackCheckpoint) {
    disk.execute {
      val bytes = encode(state).toByteArray(Charsets.UTF_8)
      val stream = runCatching { file.startWrite() }.getOrNull() ?: return@execute
      try {
        stream.write(bytes)
        file.finishWrite(stream)
      } catch (_: Exception) {
        file.failWrite(stream)
      }
    }
  }

  // Serialize access across successive service instances, including a late destruction checkpoint.
  private companion object {
    val disk = Executors.newSingleThreadExecutor()
  }
}

internal fun encode(state: PlaybackCheckpoint): String = JSONObject().apply {
  put("version", 1)
  put("mode", state.mode)
  put("queue", JSONArray().apply {
    for (item in state.queue) put(JSONObject().apply {
      put("id", item.id)
      put("mediaId", item.media.mediaId)
      put("sourceId", item.media.sourceId)
    })
  })
  put("currentId", state.currentId)
  put("position", state.position)
  put("shuffle", state.shuffle)
  put("order", JSONArray(state.order))
  put("repeat", state.repeat)
  put("updatedAt", state.updatedAt)
  put("playIntent", state.playIntent)
  put("ended", state.ended)
}.toString()

internal fun decode(value: String): PlaybackCheckpoint? {
  val root = JSONObject(value)
  if (root.optInt("version") != 1 || root.optString("mode") != "audioOnly") return null
  val rows = root.getJSONArray("queue")
  if (rows.length() > MAX_QUEUE) return null
  val queue = List(rows.length()) { index ->
    val item = rows.getJSONObject(index)
    QueueRef(item.getString("id"), MediaRef(item.getString("mediaId"), item.getString("sourceId")))
  }
  if (queue.map { it.id }.toSet().size != queue.size ||
      queue.any { it.id.isBlank() || it.media.mediaId.isBlank() || it.media.sourceId.isBlank() }) return null
  val rawOrder = root.optJSONArray("order")
  val order = if (rawOrder?.length() == queue.size) List(queue.size) { rawOrder.optInt(it, -1) } else emptyList()
  val currentId = root.optString("currentId").takeIf { id -> queue.any { it.id == id } }
  return PlaybackCheckpoint(queue, currentId, root.optLong("position").coerceAtLeast(0),
    root.optBoolean("shuffle"), order.takeIf { validShuffleOrder(it, queue.size) }.orEmpty(),
    root.optInt("repeat").coerceIn(0, 2), root.optLong("updatedAt"), root.optBoolean("playIntent"), ended = root.optBoolean("ended"))
}
