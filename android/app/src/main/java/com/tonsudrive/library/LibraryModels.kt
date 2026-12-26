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

internal data class Folder(
  val id: String,
  val parent: String?,
  val name: String,
  val videoCount: Int? = null,
)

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
  val width: Int? = null,
  val height: Int? = null,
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

internal val genericMediaTags = setOf(
  "youtube",
  "youtube video",
  "tiktok",
  "instagram",
  "facebook",
  "twitter",
  "whatsapp",
  "whatsapp video",
  "telegram",
  "snapchat",
  "vimeo",
  "dailymotion",
  "bilibili",
  "video",
  "movie",
  "clip",
  "untitled",
  "untitled video",
  "unknown",
  "<unknown>",
  "none",
  "null",
  "n/a",
  "na",
  "default",
  "media",
  "videoplayback",
  "download",
  "downloaded video",
  "screen recording",
  "camera",
  "mp4",
  "mkv",
  "webm",
  "mov",
)

private val trailingPunctuationRegex = Regex("[\\s._\\-:;!?]+$")
private val leadingPunctuationRegex = Regex("^[\\s._\\-:;!?]+")
private val genericFolderNames = setOf("movies", "videos", "video", "download", "downloads", "dcim", "camera", "music")

private fun normalizedTagKey(value: String): String =
  value.trim()
    .replace(leadingPunctuationRegex, "")
    .replace(trailingPunctuationRegex, "")
    .lowercase(Locale.ROOT)
    .replace(Regex("\\s+"), " ")

/**
 * Returns true only when [value] is an exact, uninformative platform or placeholder tag
 * (e.g. "YouTube", "TikTok", "Video", "Untitled") rather than a legitimate title that
 * happens to contain one of those words (e.g. "YouTube Rewind 2024").
 */
internal fun isGenericMetadataTag(value: String?): Boolean {
  val cleaned = cleanMetadata(value) ?: return true
  val key = normalizedTagKey(cleaned)
  if (key.isEmpty()) return true
  return key in genericMediaTags
}

internal fun filenameStem(filename: String?): String? {
  val raw = filename?.trim()?.takeIf { it.isNotEmpty() } ?: return null
  val dot = raw.lastIndexOf('.')
  val stem = if (dot > 0) raw.substring(0, dot) else raw
  return stem.trim().takeIf { it.isNotEmpty() }
}

/**
 * Resolves the stored catalog title: preserves meaningful embedded titles,
 * drops generic/uninformative tags or redundant copies of the filename stem so
 * COALESCE(title, filename) resolves cleanly to the meaningful filename.
 */
internal fun resolveStoredTitle(rawTitle: String?, filename: String?): String? {
  val cleaned = cleanMetadata(rawTitle) ?: return null
  val stem = filenameStem(filename)
  if (stem != null && cleaned.equals(stem, ignoreCase = false)) return null
  if (stem != null) {
    val key = normalizedTagKey(cleaned)
    if (key in genericMediaTags || key in genericFolderNames) return null
  } else if (isGenericMetadataTag(cleaned)) {
    return null
  }
  return cleaned
}

/**
 * Resolves the display/effective title consistently across catalog, playback state,
 * MediaSession metadata, and queue entries.
 */
internal fun resolveEffectiveTitle(rawTitle: String?, filename: String?): String? =
  resolveStoredTitle(rawTitle, filename) ?: filenameStem(filename) ?: cleanMetadata(rawTitle)

/**
 * Drops generic platform/placeholder artist tags (e.g. "YouTube" on downloaded videos)
 * while preserving real embedded artists.
 */
internal fun resolveEffectiveArtist(rawArtist: String?): String? {
  val cleaned = cleanMetadata(rawArtist) ?: return null
  return if (isGenericMetadataTag(cleaned)) null else cleaned
}

internal fun canReuseMetadata(previousSize: Long?, previousModified: Long?, entry: MediaEntry): Boolean =
  entry.size != null && entry.modified != null && previousSize == entry.size && previousModified == entry.modified
