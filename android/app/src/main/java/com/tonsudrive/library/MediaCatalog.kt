package com.tonsudrive.library

import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import android.os.CancellationSignal
import java.util.UUID

internal class MediaCatalog(context: Context) : SQLiteOpenHelper(context, "media-library.db", null, 2) {
  init { setWriteAheadLoggingEnabled(true) }

  override fun onConfigure(db: SQLiteDatabase) { db.setForeignKeyConstraintsEnabled(true) }

  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL("""
      CREATE TABLE sources (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, strategy TEXT NOT NULL,
        tree TEXT, volume TEXT, last_scan INTEGER
      )
    """.trimIndent())
    db.execSQL("""
      CREATE TABLE folders (
        source TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE, id TEXT NOT NULL,
        parent TEXT, name TEXT NOT NULL, scan TEXT NOT NULL, PRIMARY KEY(source, id)
      )
    """.trimIndent())
    db.execSQL("""
      CREATE TABLE media (
        source TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE, id TEXT NOT NULL,
        uri TEXT NOT NULL, filename TEXT NOT NULL, kind TEXT NOT NULL, mime TEXT,
        size INTEGER, modified INTEGER, folder TEXT NOT NULL, row_id INTEGER,
        title TEXT, artist TEXT, album TEXT, duration INTEGER, artwork INTEGER, has_audio INTEGER,
        width INTEGER, height INTEGER,
        scan TEXT NOT NULL, PRIMARY KEY(source, uri)
      )
    """.trimIndent())
    db.execSQL("CREATE INDEX media_identity ON media(id, source)")
    db.execSQL("CREATE INDEX media_folder ON media(source, folder, kind)")
    db.execSQL("CREATE INDEX folder_children ON folders(source, parent)")
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
    if (oldVersion < 2) {
      db.execSQL("ALTER TABLE media ADD COLUMN width INTEGER")
      db.execSQL("ALTER TABLE media ADD COLUMN height INTEGER")
      val placeholders = genericMediaTags.joinToString(",") { "?" }
      val args = genericMediaTags.toTypedArray()
      // Clean previously stored generic platform/placeholder tags (e.g. "YouTube") so existing
      // catalog entries immediately resolve, sort, and search by their meaningful filename.
      db.execSQL("UPDATE media SET title = NULL WHERE title IS NOT NULL AND LOWER(TRIM(title)) IN ($placeholders)", args)
      db.execSQL("UPDATE media SET artist = NULL WHERE artist IS NOT NULL AND LOWER(TRIM(artist)) IN ($placeholders)", args)
    }
  }

  fun savedSources(): Map<String, MediaSource> =
    readableDatabase.rawQuery("SELECT id, name, type, strategy, tree, volume, last_scan FROM sources", null).use { rows ->
      buildMap {
        while (rows.moveToNext()) {
          val source = MediaSource(rows.getString(0), rows.getString(1), rows.getString(2), rows.getString(3),
            Availability.OFFLINE, Access.DENIED, rows.string(4), rows.string(5), rows.number(6))
          put(source.id, source)
        }
      }
    }

  fun saveSource(source: MediaSource) = writableDatabase.transaction {
    writeSource(this, source)
  }

  private fun writeSource(db: SQLiteDatabase, source: MediaSource) {
    val values = ContentValues().apply {
      put("id", source.id)
      put("name", source.name)
      put("type", source.type)
      put("strategy", source.strategy)
      put("tree", source.tree)
      put("volume", source.volume)
      put("last_scan", source.lastScan)
    }
    if (db.update("sources", values, "id = ?", arrayOf(source.id)) == 0) db.insertOrThrow("sources", null, values)
  }

  fun removeSource(id: String) {
    writableDatabase.delete("sources", "id = ? AND tree IS NOT NULL", arrayOf(id))
  }

  fun scan(source: MediaSource, cancel: CancellationSignal, progress: (ScanStats) -> Unit,
    discover: (ScanSink) -> Unit): ScanStats = writableDatabase.transaction {
    writeSource(this, source)
    val generation = UUID.randomUUID().toString()
    val sink = ScanSink(this, source.id, generation, progress)
    discover(sink)
    cancel.throwIfCanceled()
    val obsolete = arrayOf(source.id, generation)
    delete("media", "source = ? AND scan != ?", obsolete)
    delete("folders", "source = ? AND scan != ?", obsolete)
    writeSource(this, source.copy(lastScan = System.currentTimeMillis()))
    cancel.throwIfCanceled()
    sink.stats
  }

  // Only currently accessible occurrences are eligible. An overlapping tree remains usable
  // if MediaStore access is lost. Ranking within the requested scope preserves folder browsing.
  fun page(query: LibraryQuery, access: CatalogAccess): List<CatalogEntry> {
    val cteArgs = mutableListOf<String>()
    val cte = if (query.includeSubfolders && !query.folder.isNullOrEmpty() && query.source != null) {
      cteArgs += query.folder
      cteArgs += query.source
      """
      WITH RECURSIVE subtree(id) AS (
        SELECT ?
        UNION ALL
        SELECT f.id FROM folders f JOIN subtree s ON f.parent = s.id WHERE f.source = ?
      )
      """.trimIndent()
    } else ""

    val filters = mutableListOf(access.sql)
    val args = mutableListOf<String>()
    args += cteArgs
    args += access.args
    query.id?.let { filters += "m.id = ?"; args += it }
    query.source?.let { filters += "m.source = ?"; args += it }
    query.folder?.let { folder ->
      if (query.includeSubfolders) {
        if (folder.isNotEmpty() && query.source != null) {
          filters += "m.folder IN (SELECT id FROM subtree)"
        }
      } else {
        filters += "m.folder = ?"
        args += folder
      }
    }
    // A kind filter is applied after identity ranking so a provider disagreement cannot make
    // the same item appear once in each kind.
    val resultFilters = mutableListOf<String>()
    query.kind?.let { resultFilters += "kind = ?"; args += it.value }
    if (query.search.isNotBlank()) {
      val pattern = "%" + query.search.trim().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
      resultFilters += "(title LIKE ? ESCAPE '\\' OR filename LIKE ? ESCAPE '\\' OR artist LIKE ? ESCAPE '\\' OR album LIKE ? ESCAPE '\\')"
      repeat(4) { args += pattern }
    }
    val order = when (query.sort) {
      "date" -> "modified DESC, filename COLLATE NOCASE"
      "duration" -> "duration DESC, filename COLLATE NOCASE"
      else -> "COALESCE(title, filename) COLLATE NOCASE"
    }
    val where = resultFilters.joinToString("", prefix = "") { " AND $it" }
    // GROUP BY with one MIN picks its associated row. Includes URI as a deterministic tie breaker.
    val ranked = rankedEntries(filters.joinToString(" AND "))
    val sql = """
      $cte
      SELECT id, source, uri, filename, kind, mime, size, modified, folder,
        title, artist, album, duration, artwork, has_audio, width, height
      FROM ($ranked) WHERE 1=1 $where
      ORDER BY $order, id LIMIT ${query.limit} OFFSET ${query.offset}
    """.trimIndent()
    return readableDatabase.rawQuery(sql, args.toTypedArray()).use { rows ->
      buildList { while (rows.moveToNext()) add(rows.catalogEntry()) }
    }
  }

  fun cachedKind(source: String, id: String): MediaKind? = readableDatabase.rawQuery(
    "SELECT kind FROM media WHERE source = ? AND id = ? LIMIT 1", arrayOf(source, id),
  ).use { rows -> if (rows.moveToFirst()) MediaKind.entries.firstOrNull { it.value == rows.getString(0) } else null }

  fun sourceEntries(source: String, ids: Set<String>, access: CatalogAccess): List<CatalogEntry> =
    ids.chunked(400).flatMap { batch ->
      val slots = batch.joinToString(",") { "?" }
      val ranked = rankedEntries("m.source = ? AND m.id IN ($slots) AND ${access.sql}")
      readableDatabase.rawQuery("""
        SELECT id, source, uri, filename, kind, mime, size, modified, folder,
          title, artist, album, duration, artwork, has_audio, width, height FROM ($ranked)
      """.trimIndent(), arrayOf(source) + batch.toTypedArray() + access.args).use { rows ->
        buildList { while (rows.moveToNext()) add(rows.catalogEntry()) }
      }
    }

  fun counts(access: CatalogAccess): Pair<Int, Int> =
    readableDatabase.rawQuery("SELECT kind, COUNT(*) FROM (${rankedEntries(access.sql, "m.kind")}) GROUP BY kind", access.args).use {
      var audio = 0
      var video = 0
      while (it.moveToNext()) {
        if (it.getString(0) == "audio") audio = it.getInt(1) else video = it.getInt(1)
      }
      audio to video
    }

  fun folders(source: MediaSource, parent: String, offset: Int, limit: Int, access: CatalogAccess): List<Folder> {
    val matchCondition = if (source.tree != null) {
      "m.folder = f.id"
    } else {
      "(m.folder = f.id OR substr(m.folder, 1, length(f.id) + 1) = f.id || '/')"
    }
    val accessible = if (source.tree != null) "" else """
      AND EXISTS (SELECT 1 FROM media m WHERE m.source = f.source AND
        $matchCondition AND ${access.sql})
    """.trimIndent()
    val countSubquery = """
      (SELECT COUNT(DISTINCT m.id) FROM media m WHERE m.source = f.source AND m.kind = 'video' AND
        $matchCondition AND ${access.sql})
    """.trimIndent()
    val args = access.args + arrayOf(source.id, parent) + if (source.tree == null) access.args else emptyArray()
    return readableDatabase.rawQuery("""
      SELECT f.id, f.parent, f.name, $countSubquery AS video_count FROM folders f WHERE f.source = ? AND f.parent = ?
      $accessible ORDER BY f.name COLLATE NOCASE, f.id LIMIT $limit OFFSET $offset
    """.trimIndent(), args).use { rows ->
      buildList {
        while (rows.moveToNext()) {
          val vc = if (rows.isNull(3)) null else rows.getInt(3)
          add(Folder(rows.getString(0), rows.string(1), rows.getString(2), vc))
        }
      }
    }
  }

  private fun rankedEntries(where: String, columns: String = "m.*") = """
    SELECT $columns, MIN((CASE WHEN m.row_id IS NULL THEN '1' ELSE '0' END) || m.uri)
    FROM media m WHERE $where GROUP BY m.id
  """.trimIndent()
}

internal data class CatalogAccess(val sql: String, val args: Array<String>)
internal data class CatalogEntry(val source: String, val media: MediaEntry)

internal class ScanSink(
  private val db: SQLiteDatabase, private val source: String, private val generation: String,
  private val progress: (ScanStats) -> Unit,
) {
  var stats = ScanStats(0, 0, 0, 0)
    private set
  private var lastProgress = android.os.SystemClock.elapsedRealtime()

  fun folder(folder: Folder) {
    db.replaceOrThrow("folders", null, ContentValues().apply {
      put("source", source)
      put("id", folder.id)
      put("parent", folder.parent)
      put("name", folder.name)
      put("scan", generation)
    })
    stats = stats.copy(folders = stats.folders + 1)
    notifyProgress()
  }

  fun skipFolder() {
    stats = stats.copy(skippedFolders = stats.skippedFolders + 1)
    notifyProgress()
  }

  fun cachedMetadata(entry: MediaEntry): MediaMetadata? =
    db.rawQuery("""
      SELECT size, modified, title, artist, album, duration, artwork, has_audio, width, height FROM media
      WHERE source = ? AND uri = ?
    """.trimIndent(), arrayOf(source, entry.uri)).use {
      if (it.moveToFirst() && canReuseMetadata(it.number(0), it.number(1), entry)) {
        val cached = it.metadata(2)
        // Re-enrich videos missing duration or dimensions (e.g. upgraded fMP4 rows).
        if (entry.kind == MediaKind.VIDEO && (cached.duration == null || cached.width == null || cached.height == null)) {
          null
        } else cached
      } else null
    }

  fun media(entry: MediaEntry) {
    val metadata = entry.metadata
    db.replaceOrThrow("media", null, ContentValues().apply {
      put("source", source)
      put("id", entry.id)
      put("uri", entry.uri)
      put("filename", entry.filename)
      put("kind", entry.kind.value)
      put("mime", entry.mime)
      put("size", entry.size)
      put("modified", entry.modified)
      put("folder", entry.folder)
      put("row_id", entry.rowId)
      put("title", metadata.title)
      put("artist", metadata.artist)
      put("album", metadata.album)
      put("duration", metadata.duration)
      put("artwork", metadata.artwork)
      put("has_audio", metadata.hasAudio)
      put("width", metadata.width)
      put("height", metadata.height)
      put("scan", generation)
    })
    stats = when (entry.kind) {
      MediaKind.AUDIO -> stats.copy(audio = stats.audio + 1)
      MediaKind.VIDEO -> stats.copy(video = stats.video + 1)
    }
    notifyProgress()
  }

  private fun notifyProgress() {
    val now = android.os.SystemClock.elapsedRealtime()
    if (now - lastProgress < 250) return
    lastProgress = now
    progress(stats)
  }
}

private fun Cursor.metadata(index: Int) = MediaMetadata(
  string(index),
  string(index + 1),
  string(index + 2),
  number(index + 3),
  number(index + 4)?.let { it != 0L },
  number(index + 5)?.let { it != 0L },
  number(index + 6)?.toInt()?.takeIf { it > 0 },
  number(index + 7)?.toInt()?.takeIf { it > 0 },
)

private fun Cursor.catalogEntry(): CatalogEntry {
  val filename = getString(3)
  val rawMeta = metadata(9)
  val normalizedMeta = rawMeta.copy(
    title = resolveStoredTitle(rawMeta.title, filename),
    artist = resolveEffectiveArtist(rawMeta.artist),
  )
  return CatalogEntry(getString(1), MediaEntry(
    getString(0), getString(2), filename, if (getString(4) == "audio") MediaKind.AUDIO else MediaKind.VIDEO,
    string(5), number(6), number(7), getString(8), metadata = normalizedMeta,
  ))
}

private inline fun <T> SQLiteDatabase.transaction(block: SQLiteDatabase.() -> T): T {
  beginTransactionNonExclusive()
  return try {
    block().also { setTransactionSuccessful() }
  } finally {
    endTransaction()
  }
}
