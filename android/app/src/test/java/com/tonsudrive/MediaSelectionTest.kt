package com.tonsudrive

import org.junit.Assert.*
import org.junit.Test

class MediaSelectionTest {
  @Test fun prioritizesPlayingAndKeepsPausedRelevantSession() {
    val paused = MediaCandidate("paused", false, 100)
    val playing = MediaCandidate("playing", true, 10)
    assertEquals("playing", selectMedia(listOf(paused, playing), "paused"))
    assertEquals("paused", selectMedia(listOf(paused, MediaCandidate("stale", false, 200)), "paused"))
  }
  @Test fun switchesOnNewPlaybackAndRetainsCurrentOnTies() {
    val first = MediaCandidate("first", true, 20)
    assertEquals("new", selectMedia(listOf(first, MediaCandidate("new", true, 30)), "first"))
    assertEquals("first", selectMedia(listOf(first, MediaCandidate("other", true, 20)), "first"))
  }
  @Test fun handlesEmptyAndDisappearingSessions() {
    assertNull(selectMedia(emptyList(), "gone"))
    assertEquals("remaining", selectMedia(listOf(MediaCandidate("remaining", false, 10)), "gone"))
  }
}
