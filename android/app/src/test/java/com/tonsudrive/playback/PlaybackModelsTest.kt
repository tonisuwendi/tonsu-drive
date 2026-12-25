package com.tonsudrive.playback

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PlaybackModelsTest {
  @Test fun shuffleCheckpointRequiresACompletePermutation() {
    assertTrue(validShuffleOrder(listOf(2, 0, 1), 3))
    assertTrue(validShuffleOrder(emptyList(), 0))
    assertFalse(validShuffleOrder(listOf(0, 0, 1), 3))
    assertFalse(validShuffleOrder(listOf(-1, 0, 1), 3))
    assertFalse(validShuffleOrder(listOf(0), 2))
  }

  @Test fun playNextKeepsTheExistingShuffleCycleAndMovesOnlyNewEntries() {
    assertEquals(listOf(4, 0, 1, 2, 3), insertAfterCurrent(listOf(2, 0, 1), 1, 2, 0))
    assertEquals(listOf(3, 0, 1, 2), insertAfterCurrent(listOf(1, 0), 0, 2, 1))
  }

  @Test fun appendToOrderAppendsPredictablyAtEndOfShuffledQueue() {
    assertEquals(listOf(2, 0, 1, 3, 4), appendToOrder(listOf(2, 0, 1), 3, 2))
    assertEquals(listOf(0, 1), appendToOrder(emptyList(), 0, 2))
  }

  @Test fun reorderHelpersPreserveValidPermutationsInLinearAndShuffledModes() {
    // Linear move: item at raw index 1 moves to raw index 3
    val shifted = moveLinearInOrder(listOf(2, 0, 3, 1), 1, 3)
    assertTrue(validShuffleOrder(shifted, 4))
    assertEquals(listOf(1, 0, 2, 3), shifted)

    // Shuffled move: effective index 3 moves to effective index 1
    assertEquals(listOf(2, 1, 0, 3), moveWithinEffectiveOrder(listOf(2, 0, 3, 1), 3, 1))

    // Removing upcoming raw indices compacts remaining shuffle order cleanly
    assertEquals(listOf(1, 0), removeIndicesFromOrder(listOf(2, 0, 3, 1), setOf(1, 3)))
  }

  @Test fun failedItemsAdvanceOnceEvenWhenRepeatingWithDuplicateMedia() {
    val occurrences = listOf("other", "first-copy", "second-copy")
    assertEquals("second-copy", nextUnfailed(occurrences, "first-copy", setOf("first-copy"), true))
    assertNull(nextUnfailed(occurrences, "second-copy", setOf("first-copy", "second-copy"), false))
    assertEquals("other", nextUnfailed(occurrences, "second-copy", setOf("first-copy", "second-copy"), true))
    assertNull(nextUnfailed(occurrences, "other", occurrences.toSet(), true))
  }

  @Test fun temporaryStorageAndAccessFailuresPreserveQueueAndPosition() {
    assertTrue(sourceUnavailable.blocksSource)
    assertTrue(permissionDenied.blocksSource)
    assertFalse(missingMedia.blocksSource)
    assertFalse(noAudio.blocksSource)
    assertFalse(decoderFailure.blocksSource)
  }

  @Test fun toggleReplaysAnEndedQueueEvenWhenMedia3RetainsPlayIntent() {
    assertFalse(togglePauses(playIntent = true, ended = true, loading = false))
    assertTrue(togglePauses(playIntent = true, ended = false, loading = false))
    assertTrue(togglePauses(playIntent = false, ended = false, loading = true))
    assertFalse(togglePauses(playIntent = false, ended = false, loading = false))
  }

  @Test fun resumedEndCheckpointRestartsEvenWhenTheRestoredPlayerReportsPaused() {
    assertEquals(0L, resumePosition(24_000, 24_000, ended = false))
    assertEquals(8500L, resumePosition(8500, 24_000, ended = false))
    assertEquals(8500L, resumePosition(8500, -1, ended = false))
  }
}
