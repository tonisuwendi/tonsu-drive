package com.tonsudrive.library

import java.util.Locale

internal enum class MediaKind(val value: String) { AUDIO("audio"), VIDEO("video") }
internal enum class Access(val value: String) {
  GRANTED("granted"), PARTIAL("partial"), DENIED("denied"), REVOKED("revoked"), UNSUPPORTED("unsupported")
}
internal enum class Availability(val value: String) {
  AVAILABLE("available"), OFFLINE("offline"), UNAVAILABLE("unavailable")
}

internal data class MediaPermissions(val audio: Access, val video: Access)
internal data class MediaSource(
  val id: String,
  val name: String,
  val type: String,
  val strategy: String,
  val availability: Availability,
  val access: Access,
  val tree: String? = null,
  val volume: String? = null,
  val lastScan: Long? = null,
) {
  val readable get() = availability == Availability.AVAILABLE &&
    (access == Access.GRANTED || access == Access.PARTIAL)
}

internal data class Folder(val id: String, val parent: String?, val name: String)

internal data class MediaEntry(
  val id: String,
  val uri: String,
  val filename: String,
  val kind: MediaKind,
  val mime: String?,
  val size: Long?,
  val modified: Long?,
  val folder: String,
  val rowId: Long? = null,
  val metadata: MediaMetadata = MediaMetadata(),
)

internal data class MediaMetadata(
  val title: String? = null,
  val artist: String? = null,
  val album: String? = null,
  val duration: Long? = null,
  val artwork: Boolean? = null,
  val hasAudio: Boolean? = null,
)

internal data class LibraryQuery(
  val source: String?,
  val folder: String?,
  val kind: MediaKind?,
  val search: String,
  val sort: String,
  val offset: Int,
  val limit: Int,
  val id: String? = null,
  val includeSubfolders: Boolean = false,
)

internal data class ScanStats(val audio: Int, val video: Int, val folders: Int, val skippedFolders: Int)

internal const val EXTERNAL_DOCUMENTS = "com.android.externalstorage.documents"
internal const val LEGACY_VOLUME = "external"

private val audioExtensions = setOf("mp3", "m4a", "aac", "wav", "flac", "ogg", "opus", "oga", "amr", "aiff")
private val videoExtensions = setOf("mp4", "mkv", "webm", "avi", "mov", "3gp", "3g2", "mpeg", "mpg", "m4v", "ts")

internal fun classifyMedia(mime: String?, name: String): MediaKind? {
  val normalized = mime?.lowercase(Locale.ROOT)?.substringBefore(';')?.trim()
  return when {
    normalized?.startsWith("audio/") == true -> MediaKind.AUDIO
    normalized?.startsWith("video/") == true -> MediaKind.VIDEO
    normalized in setOf(null, "", "application/octet-stream", "application/ogg",
      "application/x-matroska", "application/mp4") -> when (name.substringAfterLast('.', "").lowercase(Locale.ROOT)) {
      in audioExtensions -> MediaKind.AUDIO
      in videoExtensions -> MediaKind.VIDEO
      else -> null
    }
    else -> null
  }
}

// Length prefixes keep opaque provider IDs and names unambiguous even when they contain separators.
internal fun libraryId(namespace: String, vararg parts: String): String =
  namespace + parts.joinToString("") { "${it.length}:$it" }

internal fun sharedPathId(volume: String, path: String): String? {
  if (path.split('/').any { it.isEmpty() || it == "." || it == ".." }) return null
  return libraryId("path", volume.lowercase(Locale.ROOT), path)
}

internal fun documentIdentity(authority: String, documentId: String): String {
  if (authority == EXTERNAL_DOCUMENTS && ':' in documentId) {
    val volume = documentId.substringBefore(':').let {
      if (it == "primary") "external_primary" else it
    }
    sharedPathId(volume, documentId.substringAfter(':'))?.let { return it }
  }
  return libraryId("document", authority, documentId)
}

internal fun parentPath(path: String): String = path.substringBeforeLast('/', "")
internal fun cleanMetadata(value: String?): String? =
  value?.trim()?.takeUnless { it.isEmpty() || it == "<unknown>" }

internal fun canReuseMetadata(previousSize: Long?, previousModified: Long?, entry: MediaEntry): Boolean =
  entry.size != null && entry.modified != null && previousSize == entry.size && previousModified == entry.modified
