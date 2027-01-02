package com.tonsudrive

import org.junit.Assert.*
import org.junit.Test

class MediaSelectionTest {
  private fun eligibleInput(
    packageName: String = "com.google.android.youtube",
    ownPackageName: String = "com.tonsudrive",
    phase: SessionPhase = SessionPhase.PLAYING,
    isNonMediaAudioUsage: Boolean = false,
    hasMeaningfulMetadata: Boolean = true,
    hasTransportActions: Boolean = true,
    positionMs: Long = 10_000L,
    durationMs: Long = 180_000L,
    lastPositionUpdateTimeMs: Long = 25_000_000L,
    hasObservedPlayback: Boolean = false,
  ) = SessionEligibilityInput(
    packageName = packageName,
    ownPackageName = ownPackageName,
    phase = phase,
    isNonMediaAudioUsage = isNonMediaAudioUsage,
    hasMeaningfulMetadata = hasMeaningfulMetadata,
    hasTransportActions = hasTransportActions,
    positionMs = positionMs,
    durationMs = durationMs,
    lastPositionUpdateTimeMs = lastPositionUpdateTimeMs,
    hasObservedPlayback = hasObservedPlayback,
  )

  @Test fun excludesOwnInternalSessionFromExternalCandidates() {
    assertFalse(
      isSessionEligible(
        eligibleInput(
          packageName = "com.tonsudrive",
          ownPackageName = "com.tonsudrive",
          phase = SessionPhase.PLAYING,
        )
      )
    )
  }

  @Test fun excludesEmptyAssistantAndDisconnectedBluetoothAndTelephonySessions() {
    // Empty Google Assistant session (non-media assistant usage or empty metadata)
    assertFalse(
      isSessionEligible(
        eligibleInput(
          packageName = "com.google.android.googlequicksearchbox",
          phase = SessionPhase.STOPPED,
          isNonMediaAudioUsage = true,
          hasMeaningfulMetadata = false,
          hasTransportActions = false,
          positionMs = 0L,
          durationMs = 0L,
        )
      )
    )
    assertFalse(
      isSessionEligible(
        eligibleInput(
          packageName = "com.google.android.googlequicksearchbox",
          phase = SessionPhase.PAUSED,
          hasMeaningfulMetadata = false,
          hasTransportActions = false,
          positionMs = 0L,
          durationMs = 0L,
        )
      )
    )

    // Disconnected Bluetooth session (no metadata, no actions, stopped or error/none)
    assertFalse(
      isSessionEligible(
        eligibleInput(
          packageName = "com.android.bluetooth",
          phase = SessionPhase.STOPPED,
          hasMeaningfulMetadata = false,
          hasTransportActions = false,
          positionMs = 0L,
          durationMs = 0L,
          lastPositionUpdateTimeMs = 0L,
        )
      )
    )
    assertFalse(
      isSessionEligible(
        eligibleInput(
          packageName = "com.android.bluetooth",
          phase = SessionPhase.OTHER,
          hasMeaningfulMetadata = true,
        )
      )
    )

    // Telephony / non-media audio usage
    assertFalse(
      isSessionEligible(
        eligibleInput(
          packageName = "com.android.telecom",
          phase = SessionPhase.PLAYING,
          isNonMediaAudioUsage = true,
        )
      )
    )
  }

  @Test fun acceptsSparsePlayingAndRetainsItAfterPauseOrStop() {
    val sparse = eligibleInput(
      hasMeaningfulMetadata = false,
      hasTransportActions = false,
      positionMs = -1L,
      durationMs = 0L,
      lastPositionUpdateTimeMs = 0L,
    )
    assertTrue(isSessionEligible(sparse))
    for (phase in listOf(SessionPhase.PAUSED, SessionPhase.STOPPED)) {
      assertFalse(isSessionEligible(sparse.copy(phase = phase)))
      assertTrue(isSessionEligible(sparse.copy(phase = phase, hasObservedPlayback = true)))
    }
  }

  @Test fun acceptsStoppedYouTubeWithValidMetadataAndRecentPlaybackEvidence() {
    assertTrue(
      isSessionEligible(
        eligibleInput(
          packageName = "com.google.android.youtube",
          phase = SessionPhase.STOPPED,
          hasMeaningfulMetadata = true,
          hasTransportActions = true,
          positionMs = 55_759L,
          durationMs = 300_000L,
          lastPositionUpdateTimeMs = 25_355_604L,
          hasObservedPlayback = false,
        )
      )
    )
    // Live radio stream playing without duration metadata remains eligible
    assertTrue(
      isSessionEligible(
        eligibleInput(
          packageName = "com.example.radio",
          phase = SessionPhase.PLAYING,
          hasMeaningfulMetadata = true,
          hasTransportActions = true,
          positionMs = 0L,
          durationMs = 0L,
          lastPositionUpdateTimeMs = 25_400_000L,
        )
      )
    )
  }

  @Test fun prioritizesPlayingAndRetainsSelectedPaused() {
    val olderPaused = MediaCandidate("paused", SessionPhase.PAUSED, 24_376_458L)
    val newerStopped = MediaCandidate("youtube-stopped", SessionPhase.STOPPED, 25_355_604L)
    val playing = MediaCandidate("playing", SessionPhase.PLAYING, 10L)

    assertEquals("playing", selectMedia(listOf(olderPaused, newerStopped, playing), "paused"))
    assertEquals("paused", selectMedia(listOf(olderPaused, newerStopped), "paused"))
    assertEquals("youtube-stopped", selectMedia(listOf(olderPaused, newerStopped), null))
  }

  @Test fun preservesSelectedSessionThroughBriefBufferingAndBlocksBackgroundBufferingHijack() {
    val bufferingSelected = MediaCandidate("yt", SessionPhase.BUFFERING, 1_000L)
    val olderPaused = MediaCandidate("spotify", SessionPhase.PAUSED, 2_000L)
    assertEquals("yt", selectMedia(listOf(bufferingSelected, olderPaused), "yt"))

    val activePlaying = MediaCandidate("yt", SessionPhase.PLAYING, 1_000L)
    val bgBuffering = MediaCandidate("bg", SessionPhase.BUFFERING, 5_000L)
    assertEquals("yt", selectMedia(listOf(activePlaying, bgBuffering), "yt"))

    val currentPaused = MediaCandidate("yt", SessionPhase.PAUSED, 2_000L)
    val idleBgBuffering = MediaCandidate("bg", SessionPhase.BUFFERING, 0L)
    assertEquals("yt", selectMedia(listOf(currentPaused, idleBgBuffering), "yt"))
  }

  @Test fun switchesOnNewPlaybackAndRetainsCurrentOnTies() {
    val first = MediaCandidate("first", SessionPhase.PLAYING, 20L)
    assertEquals("new", selectMedia(listOf(first, MediaCandidate("new", SessionPhase.PLAYING, 30L)), "first"))
    val tied = MediaCandidate("other", SessionPhase.PLAYING, 20L)
    assertEquals("first", selectMedia(listOf(tied, first), "first"))
    assertEquals("other", selectMedia(listOf(tied, first), null))
  }

  @Test fun handlesEmptyAndDisappearingSessions() {
    assertNull(selectMedia(emptyList(), "gone"))
    assertEquals("remaining", selectMedia(listOf(MediaCandidate("remaining", SessionPhase.PAUSED, 10L)), "gone"))
  }

  @Test fun tracksPlaybackRecencyWithoutCountingDiscoveryOrMetadataOrPositionOnlyUpdates() {
    // Discovering an already-paused session must NOT stamp nowElapsedMs; it keeps native stateTime.
    val idleOpened = updateSessionActivity(
      previous = null,
      phase = SessionPhase.PAUSED,
      rawStateUpdateTimeMs = 0L,
      nowElapsedMs = 50_000L,
    )
    assertEquals(0L, idleOpened.lastActivityElapsedMs)
    assertFalse(idleOpened.hasObservedPlayback)

    // Discovering a stopped YouTube session after returning from background adopts its native lastPositionUpdateTime.
    val discoveredStopped = updateSessionActivity(
      previous = null,
      phase = SessionPhase.STOPPED,
      rawStateUpdateTimeMs = 25_355_604L,
      nowElapsedMs = 25_356_000L,
    )
    assertEquals(25_355_604L, discoveredStopped.lastActivityElapsedMs)

    // Identical/position-only callback on paused/stopped session does NOT bump recency.
    val repeatedStopped = updateSessionActivity(
      previous = discoveredStopped,
      phase = SessionPhase.STOPPED,
      rawStateUpdateTimeMs = 25_999_999L,
      nowElapsedMs = 26_000_000L,
    )
    assertEquals(25_355_604L, repeatedStopped.lastActivityElapsedMs)

    // Genuine PLAYING -> STOPPED transition stamps accurate playback end time.
    val startedPlaying = updateSessionActivity(
      previous = idleOpened,
      phase = SessionPhase.PLAYING,
      rawStateUpdateTimeMs = 60_000L,
      nowElapsedMs = 60_050L,
    )
    assertEquals(60_000L, startedPlaying.lastActivityElapsedMs)
    assertTrue(startedPlaying.hasObservedPlayback)
    assertEquals(60_000L, startedPlaying.lastPlayStartedElapsedMs)
    val positionUpdate = updateSessionActivity(startedPlaying, SessionPhase.PLAYING, 75_000L, 75_050L)
    assertEquals(60_000L, positionUpdate.lastPlayStartedElapsedMs)

    val stoppedAfterPlaying = updateSessionActivity(
      previous = startedPlaying,
      phase = SessionPhase.STOPPED,
      rawStateUpdateTimeMs = 95_000L,
      nowElapsedMs = 95_020L,
    )
    assertEquals(95_000L, stoppedAfterPlaying.lastActivityElapsedMs)
    assertTrue(stoppedAfterPlaying.hasObservedPlayback)
    assertEquals(60_000L, stoppedAfterPlaying.lastPlayStartedElapsedMs)

    // Old PAUSED session transitioning to STOPPED later must NOT bump recency over newer sessions.
    val oldPaused = SessionActivityRecord(
      lastPhase = SessionPhase.PAUSED,
      lastActivityElapsedMs = 24_376_458L,
      hasObservedPlayback = true,
      lastStateUpdateTimeMs = 24_376_458L,
    )
    val oldPausedNowStopped = updateSessionActivity(
      previous = oldPaused,
      phase = SessionPhase.STOPPED,
      rawStateUpdateTimeMs = 26_000_000L,
      nowElapsedMs = 26_000_100L,
    )
    assertEquals(24_376_458L, oldPausedNowStopped.lastActivityElapsedMs)

    // Reconciling after an observation gap picks up genuinely newer native PlaybackState timestamp.
    val reconciled = updateSessionActivity(
      previous = discoveredStopped,
      phase = SessionPhase.STOPPED,
      rawStateUpdateTimeMs = 27_000_000L,
      nowElapsedMs = 27_000_100L,
      reconcileAfterGap = true,
    )
    assertEquals(27_000_000L, reconciled.lastActivityElapsedMs)
  }
}
