package com.tonsudrive.library

import android.content.ContentResolver
import android.content.ContentUris
import android.content.Context
import android.database.Cursor
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.os.CancellationSignal
import android.os.OperationCanceledException
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import android.provider.MediaStore

internal class MediaIndexer(private val context: Context) {
  private val resolver get() = context.contentResolver

  fun scan(source: MediaSource, permissions: MediaPermissions, cancel: CancellationSignal, sink: ScanSink) {
    if (source.tree != null) scanTree(Uri.parse(source.tree), cancel, sink)
    else scanMediaStore(requireNotNull(source.volume), permissions, cancel, sink)
  }

  fun visibleVideoRows(volume: String): List<Long> =
    resolver.requireCursor(collection(volume, MediaKind.VIDEO), arrayOf("_id")).use {
      buildList { while (it.moveToNext()) add(it.getLong(0)) }
    }

  private fun scanMediaStore(volume: String, permissions: MediaPermissions, cancel: CancellationSignal, sink: ScanSink) {
    sink.folder(Folder("", null, ""))
    val folders = hashSetOf("")
    val version = if (Build.VERSION.SDK_INT >= 30) MediaStore.getVersion(context, volume)
      else if (Build.VERSION.SDK_INT >= 29) MediaStore.getVersion(context) else ""
    for (kind in MediaKind.entries) {
      if ((if (kind == MediaKind.AUDIO) permissions.audio else permissions.video) == Access.DENIED) continue
      val collection = collection(volume, kind)
      val projection = mutableListOf("_id", "_display_name", "mime_type", "_size",
        "date_modified", "title", "artist", "album", "duration")
      if (Build.VERSION.SDK_INT >= 29) projection.add("relative_path")
      resolver.requireCursor(collection, projection.toTypedArray(), cancel).use { rows ->
        while (rows.moveToNext()) {
          cancel.throwIfCanceled()
          val filename = rows.string(1) ?: continue
          val mime = rows.string(2)
          if (classifyMedia(mime, filename) != kind) continue
          val rowId = rows.getLong(0)
          val folder = if (Build.VERSION.SDK_INT >= 29) {
            // NULL means the provider did not supply a path. It cannot establish cross-provider identity.
            rows.string(9)?.trimEnd('/')
          } else null
          var current = folder.orEmpty()
          while (folders.add(current)) {
            val parent = parentPath(current)
            sink.folder(Folder(current, parent, current.substringAfterLast('/')))
            current = parent
          }
          val uri = ContentUris.withAppendedId(collection, rowId)
          val id = folder?.let { sharedPathId(volume, if (it.isEmpty()) filename else "$it/$filename") }
            ?: libraryId("mediaStore", volume, version.orEmpty(), kind.value, rowId.toString())
          val metadata = MediaMetadata(
            title = cleanMetadata(rows.string(5))?.takeUnless { it == filename.substringBeforeLast('.') },
            artist = cleanMetadata(rows.string(6)),
            album = cleanMetadata(rows.string(7)),
            duration = rows.positive(8),
          )
          val entry = MediaEntry(id, uri.toString(), filename, kind, mime, rows.number(3),
            rows.positive(4)?.times(1000), folder.orEmpty(), rowId, metadata)
          sink.media(if (metadata.duration == null) enrich(entry, cancel, sink) else entry)
        }
      }
    }
  }

  private fun scanTree(tree: Uri, cancel: CancellationSignal, sink: ScanSink) {
    val root = DocumentsContract.getTreeDocumentId(tree)
    val authority = requireNotNull(tree.authority)
    val projection = arrayOf(Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME,
      Document.COLUMN_MIME_TYPE, Document.COLUMN_SIZE, Document.COLUMN_LAST_MODIFIED, Document.COLUMN_FLAGS)
    val pending = ArrayDeque<String>()
    val visited = hashSetOf(root)
    sink.folder(Folder("", null, ""))
    pending.add(root)
    while (pending.isNotEmpty()) {
      cancel.throwIfCanceled()
      val parent = pending.removeLast()
      val folder = if (parent == root) "" else parent
      val children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, parent)
      val cursor = try {
        resolver.requireCursor(children, projection, cancel)
      } catch (error: OperationCanceledException) {
        throw error
      } catch (error: RuntimeException) {
        if (parent == root) throw error
        sink.skipFolder()
        continue
      }
      cursor.use { rows ->
        while (rows.moveToNext()) {
          cancel.throwIfCanceled()
          val id = rows.string(0) ?: continue
          val filename = rows.string(1) ?: continue
          val mime = rows.string(2)
          if (mime == Document.MIME_TYPE_DIR) {
            if (visited.add(id)) {
              sink.folder(Folder(id, folder, filename))
              pending.add(id)
            }
            continue
          }
          if (rows.getInt(5) and Document.FLAG_VIRTUAL_DOCUMENT != 0) continue
          val kind = classifyMedia(mime, filename) ?: continue
          val uri = DocumentsContract.buildDocumentUriUsingTree(tree, id)
          val entry = MediaEntry(documentIdentity(authority, id), uri.toString(), filename, kind, mime,
            rows.number(3), rows.positive(4), folder)
          sink.media(enrich(entry, cancel, sink))
        }
      }
    }
  }

  private fun enrich(entry: MediaEntry, cancel: CancellationSignal, sink: ScanSink): MediaEntry {
    val extra = sink.cachedMetadata(entry) ?: readMetadata(entry.uri, cancel)
    val metadata = entry.metadata
    return entry.copy(metadata = extra.copy(
      title = metadata.title ?: extra.title,
      artist = metadata.artist ?: extra.artist,
      album = metadata.album ?: extra.album,
      duration = metadata.duration ?: extra.duration,
    ))
  }

  private fun readMetadata(value: String, cancel: CancellationSignal): MediaMetadata {
    val uri = Uri.parse(value)
    val retriever = MediaMetadataRetriever()
    return try {
      val descriptor = resolver.openAssetFileDescriptor(uri, "r", cancel) ?: return MediaMetadata()
      descriptor.use {
        if (it.declaredLength >= 0) {
          retriever.setDataSource(it.fileDescriptor, it.startOffset, it.declaredLength)
        } else {
          retriever.setDataSource(it.fileDescriptor)
        }
      }
      cancel.throwIfCanceled()
      fun tag(key: Int) = cleanMetadata(retriever.extractMetadata(key))
      val hasAudio = when (tag(MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO)) {
        "yes" -> true
        "no" -> false
        else -> null
      }
      MediaMetadata(
        title = tag(MediaMetadataRetriever.METADATA_KEY_TITLE),
        artist = tag(MediaMetadataRetriever.METADATA_KEY_ARTIST),
        album = tag(MediaMetadataRetriever.METADATA_KEY_ALBUM),
        duration = tag(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()?.takeIf { it > 0 },
        hasAudio = hasAudio,
      )
    } catch (error: OperationCanceledException) {
      throw error
    } catch (_: Exception) {
      MediaMetadata()
    } finally {
      runCatching { retriever.release() }
    }
  }

  private fun collection(volume: String, kind: MediaKind): Uri =
    if (kind == MediaKind.AUDIO) MediaStore.Audio.Media.getContentUri(volume)
    else MediaStore.Video.Media.getContentUri(volume)
}

internal fun ContentResolver.requireCursor(uri: Uri, columns: Array<String>, cancel: CancellationSignal? = null): Cursor =
  checkNotNull(query(uri, columns, null, null, null, cancel)) { "Storage provider returned no results." }

internal fun Cursor.string(index: Int): String? = if (isNull(index)) null else getString(index)
internal fun Cursor.number(index: Int): Long? = if (isNull(index)) null else getLong(index)
internal fun Cursor.positive(index: Int): Long? = number(index)?.takeIf { it > 0 }
