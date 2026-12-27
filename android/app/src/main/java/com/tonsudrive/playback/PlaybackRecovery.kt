package com.tonsudrive.playback

import android.media.MediaCodec
import androidx.media3.common.PlaybackException
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.source.UnrecognizedInputFormatException
import java.io.FileNotFoundException
import java.io.IOException

internal val malformedMedia = PlaybackFailure("malformedMedia", "This file could not be read.")
internal val decoderInitializationFailure = PlaybackFailure("decoderInitialization", "Unable to start playback on this device.")
internal val recoverableDecoderFailure = PlaybackFailure("recoverableDecoder", "Unable to resume playback.")
internal val temporaryIoFailure = PlaybackFailure("temporaryIo", "Unable to read this file right now.")

internal data class ClassifiedFailure(val failure: PlaybackFailure, val retryable: Boolean = false)

@UnstableApi
internal fun classifyPlaybackFailure(
  code: Int,
  cause: Throwable? = null,
  video: Boolean = false,
  surfaceDecoderFailure: Boolean = false,
): ClassifiedFailure {
  val causes = generateSequence(cause) { it.cause }.take(12).toList()
  val codec = causes.filterIsInstance<MediaCodec.CodecException>().firstOrNull()
  val failure = when {
    code == PlaybackException.ERROR_CODE_IO_NO_PERMISSION || causes.any { it is SecurityException } -> permissionDenied
    code == PlaybackException.ERROR_CODE_IO_FILE_NOT_FOUND || causes.any { it is FileNotFoundException } -> missingMedia
    // ExoPlayer also uses the unsupported-container code when no extractor recognizes the bytes.
    // Those bytes can belong to either a damaged file or a container Media3 does not support.
    causes.any { it is UnrecognizedInputFormatException } -> PlaybackFailure(
      "unrecognizedMedia", "This file is damaged or uses an unsupported format.",
    )
    else -> when (code) {
      PlaybackException.ERROR_CODE_PARSING_CONTAINER_MALFORMED,
      PlaybackException.ERROR_CODE_PARSING_MANIFEST_MALFORMED -> malformedMedia
      PlaybackException.ERROR_CODE_NOT_SUPPORTED,
      PlaybackException.ERROR_CODE_PARSING_CONTAINER_UNSUPPORTED,
      PlaybackException.ERROR_CODE_PARSING_MANIFEST_UNSUPPORTED,
      PlaybackException.ERROR_CODE_DECODING_FORMAT_UNSUPPORTED,
      PlaybackException.ERROR_CODE_DECODING_FORMAT_EXCEEDS_CAPABILITIES -> unsupportedMedia
      PlaybackException.ERROR_CODE_DECODER_INIT_FAILED,
      PlaybackException.ERROR_CODE_DECODER_QUERY_FAILED -> decoderInitializationFailure
      PlaybackException.ERROR_CODE_DECODING_RESOURCES_RECLAIMED -> recoverableDecoderFailure
      PlaybackException.ERROR_CODE_DECODING_FAILED -> when {
        codec?.isRecoverable == true || codec?.isTransient == true || surfaceDecoderFailure -> recoverableDecoderFailure
        video -> videoDecoderFailure
        else -> decoderFailure
      }
      PlaybackException.ERROR_CODE_IO_UNSPECIFIED,
      PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_FAILED,
      PlaybackException.ERROR_CODE_IO_NETWORK_CONNECTION_TIMEOUT,
      PlaybackException.ERROR_CODE_TIMEOUT -> temporaryIoFailure
      else -> if (causes.any { it is IOException } &&
        code == PlaybackException.ERROR_CODE_UNSPECIFIED) temporaryIoFailure else unknownFailure
    }
  }
  return ClassifiedFailure(failure, failure == temporaryIoFailure || failure == recoverableDecoderFailure)
}

/** One retry per occurrence, and one pass over failed occurrences within an episode. */
internal class PlaybackRecovery {
  class Pending(val entryId: String, val position: Long, val play: Boolean)
  private val retried = mutableSetOf<String>()
  private val failed = mutableSetOf<String>()
  var pending: Pending? = null
    private set
  val hasFailures get() = failed.isNotEmpty() || retried.isNotEmpty()
  var hasSkipped = false
    private set

  fun begin(entryId: String, position: Long, play: Boolean) = Pending(entryId, position, play).also { pending = it }

  fun isCurrent(attempt: Pending, entryId: String?) = pending === attempt && attempt.entryId == entryId

  fun cancel() {
    pending = null
  }

  fun retry(entryId: String, failure: ClassifiedFailure, play: Boolean): Boolean =
    play && failure.retryable && entryId !in failed && retried.add(entryId)

  fun hasFailed(entryId: String) = entryId in failed

  fun next(order: List<String>, entryId: String, wrap: Boolean): String? {
    failed.add(entryId)
    return nextUnfailed(order, entryId, failed, wrap)?.also { hasSkipped = true }
  }

  fun remove(entryId: String) {
    retried.remove(entryId)
    failed.remove(entryId)
  }

  fun reset() {
    cancel()
    retried.clear()
    failed.clear()
    hasSkipped = false
  }
}
