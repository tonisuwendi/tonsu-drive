package com.tonsudrive.playback

import androidx.media3.common.PlaybackException
import java.io.FileNotFoundException
import java.io.InterruptedIOException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PlaybackRecoveryTest {
  @Test fun classifiesDeterministicFailuresWithoutRetry() {
    val cases = mapOf(
      PlaybackException.ERROR_CODE_PARSING_CONTAINER_MALFORMED to malformedMedia,
      PlaybackException.ERROR_CODE_PARSING_CONTAINER_UNSUPPORTED to unsupportedMedia,
      PlaybackException.ERROR_CODE_DECODING_FORMAT_UNSUPPORTED to unsupportedMedia,
      PlaybackException.ERROR_CODE_DECODING_FORMAT_EXCEEDS_CAPABILITIES to unsupportedMedia,
      PlaybackException.ERROR_CODE_DECODER_INIT_FAILED to decoderInitializationFailure,
      PlaybackException.ERROR_CODE_DECODING_FAILED to decoderFailure,
      PlaybackException.ERROR_CODE_IO_FILE_NOT_FOUND to missingMedia,
      PlaybackException.ERROR_CODE_IO_NO_PERMISSION to permissionDenied,
      PlaybackException.ERROR_CODE_UNSPECIFIED to unknownFailure,
    )
    for ((code, failure) in cases) {
      assertEquals(ClassifiedFailure(failure), classifyPlaybackFailure(code))
    }
  }

  @Test fun classifiesNestedAccessAndTransientReadCauses() {
    assertEquals(ClassifiedFailure(permissionDenied), classifyPlaybackFailure(
      PlaybackException.ERROR_CODE_IO_UNSPECIFIED, IllegalStateException(SecurityException()),
    ))
    assertEquals(ClassifiedFailure(missingMedia), classifyPlaybackFailure(
      PlaybackException.ERROR_CODE_IO_UNSPECIFIED, FileNotFoundException(),
    ))
    assertEquals(ClassifiedFailure(temporaryIoFailure, retryable = true), classifyPlaybackFailure(
      PlaybackException.ERROR_CODE_UNSPECIFIED, InterruptedIOException(),
    ))
  }

  @Test fun transientIoAndRecoverableDecoderHaveOneRetryPerOccurrence() {
    val recovery = PlaybackRecovery()
    val io = classifyPlaybackFailure(PlaybackException.ERROR_CODE_IO_UNSPECIFIED)
    val decoder = classifyPlaybackFailure(PlaybackException.ERROR_CODE_DECODING_RESOURCES_RECLAIMED)
    assertEquals(ClassifiedFailure(recoverableDecoderFailure, retryable = true), decoder)
    assertEquals(decoder, classifyPlaybackFailure(
      PlaybackException.ERROR_CODE_DECODING_FAILED, video = true, surfaceDecoderFailure = true,
    ))
    assertFalse(recovery.retry("copy-1", io, play = false))
    assertTrue(recovery.retry("copy-1", io, play = true))
    assertFalse(recovery.retry("copy-1", decoder, play = true))
    assertFalse(recovery.retry("copy-2", ClassifiedFailure(unsupportedMedia), play = true))
    assertTrue(recovery.retry("copy-2", decoder, play = true))
    recovery.reset()
    assertTrue(recovery.retry("copy-1", io, play = true))
  }

  @Test fun cancellationAndSameOccurrenceReselectionInvalidateOldCallbacks() {
    val recovery = PlaybackRecovery()
    val attempt = recovery.begin("copy-1", 43_000, play = true)
    assertEquals(43_000L, attempt.position)
    assertTrue(recovery.isCurrent(attempt, "copy-1"))
    assertFalse(recovery.isCurrent(attempt, "copy-2"))
    recovery.cancel()
    assertFalse(recovery.isCurrent(attempt, "copy-1"))
    val next = recovery.begin("copy-1", 0, play = false)
    assertFalse(recovery.isCurrent(attempt, "copy-1"))
    assertTrue(recovery.isCurrent(next, "copy-1"))
  }

  @Test fun failureTraversalUsesEffectiveOrderAndExhaustsRepeatAll() {
    val recovery = PlaybackRecovery()
    val shuffled = listOf("copy-2", "other", "copy-1")
    assertEquals("copy-2", recovery.next(shuffled, "copy-1", wrap = true))
    assertEquals("other", recovery.next(shuffled, "copy-2", wrap = true))
    assertNull(recovery.next(shuffled, "other", wrap = true))
    assertTrue(recovery.hasFailed("copy-2"))
    recovery.reset()
    assertFalse(recovery.hasFailed("copy-2"))
    // Repeat One uses the same forward-only failure traversal as Repeat Off.
    assertEquals("other", recovery.next(shuffled, "copy-2", wrap = false))
    assertNull(recovery.next(shuffled, "copy-1", wrap = false))
  }
}
