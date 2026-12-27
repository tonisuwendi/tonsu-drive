package com.tonsudrive.library

import android.content.Context
import android.os.CancellationSignal

internal class MediaLibrary(context: Context) {
  private val catalog = MediaCatalog(context)
  private val sources = MediaSources(context, catalog)
  private val indexer = MediaIndexer(context)

  fun sources() = sources.discover()
  fun permissions() = sources.permissions()
  fun authorize(uri: android.net.Uri) = sources.authorize(uri)
  fun remove(source: String) = sources.remove(source)
  fun close() = catalog.close()

  fun scan(id: String, cancel: CancellationSignal, progress: (ScanStats) -> Unit): ScanStats {
    val source = sources.discover(cancel, onlyTree = id).firstOrNull { it.id == id && it.readable }
      ?: error("This source is offline or needs access.")
    val permissions = sources.permissions()
    return catalog.scan(source, cancel, progress) { sink ->
      indexer.scan(source, permissions, cancel, sink)
      val current = sources.discover(cancel, onlyTree = id).firstOrNull { it.id == id }
      check(current?.readable == true && (source.tree != null || permissions == sources.permissions())) {
        "Storage or permission changed during the scan. Refresh the source when it is available."
      }
    }
  }

  fun playbackCachedKind(source: String, id: String) = catalog.cachedKind(source, id)

  /** Pin requested occurrences to their source even when another source has the same media ID. */
  fun playbackEntries(requests: Map<String, Set<String>>): Map<String, PlaybackSourceEntries> =
    sources.discover(treeIds = requests.keys).filter { it.id in requests }.associate { source ->
      val entries = if (source.readable) {
        catalog.sourceEntries(source.id, requests.getValue(source.id), access(listOf(source)))
          .associateBy { it.media.id }
      } else emptyMap()
      source.id to PlaybackSourceEntries(source, entries)
    }

  fun counts(discovered: List<MediaSource> = sources.discover(), permissions: MediaPermissions = sources.permissions()): Pair<Int, Int> =
    catalog.counts(access(discovered.filter { it.readable }, permissions))

  fun page(query: LibraryQuery): List<CatalogEntry> {
    val available = sources.discover(onlyTree = query.source).filter {
      it.readable && (query.source == null || it.id == query.source)
    }
    return catalog.page(query, access(available))
  }

  fun folders(source: String, parent: String, offset: Int, limit: Int): List<Folder> {
    val available = sources.discover(onlyTree = source).firstOrNull { it.id == source && it.readable }
      ?: return emptyList()
    return catalog.folders(available, parent, offset, limit, access(listOf(available)))
  }

  private fun access(available: List<MediaSource>, permissions: MediaPermissions = sources.permissions()): CatalogAccess {
    val clauses = mutableListOf<String>()
    val args = mutableListOf<String>()
    for (source in available) {
      if (source.tree != null) {
        clauses += "m.source = ?"
        args += source.id
        continue
      }
      val kinds = mutableListOf<String>()
      if (permissions.audio == Access.GRANTED) kinds += "m.kind = 'audio'"
      when (permissions.video) {
        Access.GRANTED -> kinds += "m.kind = 'video'"
        Access.PARTIAL -> {
          // Revalidate selected rows against Android on every read. A grant can change while
          // remaining 'partial'. Only numeric provider IDs are interpolated into this clause.
          val rows = runCatching { indexer.visibleVideoRows(requireNotNull(source.volume)) }.getOrDefault(emptyList())
          if (rows.isNotEmpty()) kinds += "(m.kind = 'video' AND m.row_id IN (${rows.joinToString()}))"
        }
        else -> Unit
      }
      if (kinds.isNotEmpty()) {
        clauses += "(m.source = ? AND (${kinds.joinToString(" OR ")}))"
        args += source.id
      }
    }
    return CatalogAccess(clauses.joinToString(" OR ", "(", ")").takeIf { clauses.isNotEmpty() } ?: "0",
      args.toTypedArray())
  }
}

internal data class PlaybackSourceEntries(val source: MediaSource, val entries: Map<String, CatalogEntry>)
