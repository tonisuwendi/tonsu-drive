package com.tonsudrive.playback

import android.content.Context
import android.net.Uri
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import com.tonsudrive.library.Access
import com.tonsudrive.library.Availability
import com.tonsudrive.library.MediaEntry
import com.tonsudrive.library.MediaLibrary
import com.tonsudrive.library.resolveEffectiveArtist
import com.tonsudrive.library.resolveEffectiveTitle
import java.io.FileNotFoundException
import java.io.IOException

internal data class ResolvedItem(val ref: QueueRef, val media: MediaEntry?, val failure: PlaybackFailure?) {
  fun item(): MediaItem = MediaItem.Builder().setMediaId(ref.id)
    .setUri(media?.uri?.takeIf { failure == null } ?: "tonsu-unavailable://queue/${ref.id}")
    .setMediaMetadata(MediaMetadata.Builder()
      .setTitle(resolveEffectiveTitle(media?.metadata?.title, media?.filename))
      .setArtist(resolveEffectiveArtist(media?.metadata?.artist))
      .setAlbumTitle(media?.metadata?.album)
      .build())
    .build()
}

internal class PlaybackResolver(private val context: Context) : AutoCloseable {
  private val library = MediaLibrary(context)

  fun resolve(refs: List<QueueRef>, verifyId: String?): List<ResolvedItem> {
    val requested = refs.groupBy { it.media.sourceId }
      .mapValues { (_, entries) -> entries.map { it.media.mediaId }.toSet() }
    val sources = library.playbackEntries(requested)
    val permissions = library.permissions()
    return refs.map { ref ->
      val result = sources[ref.media.sourceId]
      val source = result?.source
      val media = result?.entries?.get(ref.media.mediaId)?.media
      val failure = when {
        source == null || source.availability == Availability.OFFLINE -> sourceUnavailable
        source.access == Access.DENIED || source.access == Access.REVOKED -> permissionDenied
        !source.readable -> sourceUnavailable
        media == null && source.strategy == "mediaStore" &&
          (permissions.audio != Access.GRANTED || permissions.video != Access.GRANTED) -> {
          // A partial grant can hide the catalog row without removing it from the database.
          library.playbackCachedKind(ref.media.sourceId, ref.media.mediaId)?.let { kind ->
            val access = if (kind.value == "audio") permissions.audio else permissions.video
            if (access != Access.GRANTED) permissionDenied else null
          } ?: missingMedia
        }
        media == null -> missingMedia
        Uri.parse(media.uri).scheme != "content" -> unsupportedMedia
        ref.id == verifyId -> verifyUri(Uri.parse(media.uri))
        else -> null
      }
      ResolvedItem(ref, media, failure)
    }
  }

  private fun verifyUri(uri: Uri): PlaybackFailure? = try {
    val descriptor = context.contentResolver.openAssetFileDescriptor(uri, "r")
    if (descriptor == null) missingMedia else descriptor.use { null }
  } catch (_: SecurityException) {
    permissionDenied
  } catch (_: FileNotFoundException) {
    missingMedia
  } catch (_: IOException) {
    temporaryIoFailure
  } catch (_: RuntimeException) {
    unknownFailure
  }

  override fun close() = library.close()
}
