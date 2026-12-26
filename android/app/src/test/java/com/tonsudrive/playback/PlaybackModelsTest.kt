package com.tonsudrive.playback

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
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
    val shifted = moveLinearInOrder(listOf(2, 0, 3, 1), 1, 3)
    assertTrue(validShuffleOrder(shifted, 4))
    assertEquals(listOf(1, 0, 2, 3), shifted)
    assertEquals(listOf(2, 1, 0, 3), moveWithinEffectiveOrder(listOf(2, 0, 3, 1), 3, 1))
    assertEquals(listOf(1, 0), removeIndicesFromOrder(listOf(2, 0, 3, 1), setOf(1, 3)))
  }

  @Test fun failedItemsAdvanceOnceEvenWhenRepeatingWithDuplicateMedia() {
    val occurrences = listOf("other", "first-copy", "second-copy")
    assertEquals("second-copy", nextUnfailed(occurrences, "first-copy", setOf("first-copy"), true))
    assertNull(nextUnfailed(occurrences, "second-copy", setOf("first-copy", "second-copy"), false))
    assertEquals("other", nextUnfailed(occurrences, "second-copy", setOf("first-copy", "second-copy"), true))
    assertNull(nextUnfailed(occurrences, "other", occurrences.toSet(), true))
  }

  @Test fun videoSeekAndDecoderFailuresKeepTheCurrentQueueEntry() {
    assertFalse(shouldAdvanceAfterFailure(videoDecoderFailure, play = true, seekingVideo = true))
    assertFalse(shouldAdvanceAfterFailure(videoDecoderFailure, play = true, seekingVideo = false))
    assertFalse(shouldAdvanceAfterFailure(unsupportedMedia, play = true, seekingVideo = true))
    assertFalse(shouldAdvanceAfterFailure(sourceUnavailable, play = true, seekingVideo = false))
    assertFalse(shouldAdvanceAfterFailure(decoderFailure, play = false, seekingVideo = false))
    assertTrue(shouldAdvanceAfterFailure(decoderFailure, play = true, seekingVideo = false))
  }

  @Test fun temporaryStorageAndAccessFailuresPreserveQueueAndPosition() {
    assertTrue(sourceUnavailable.blocksSource)
    assertTrue(permissionDenied.blocksSource)
    assertFalse(missingMedia.blocksSource)
    assertFalse(noAudio.blocksSource)
    assertFalse(noVideo.blocksSource)
    assertFalse(decoderFailure.blocksSource)
    assertFalse(videoDecoderFailure.blocksSource)
    assertFalse(surfaceUnavailable.blocksSource)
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

  @Test fun validatesVideoWithAudioSilentVideoAndUnsupportedVideoCodecs() {
    // 1. Video playback with compatible audio and video tracks
    assertNull(
      validateReadyTracks(
        effectiveMode = PlaybackMode.VIDEO,
        mediaKind = "video",
        hasAudio = true,
        audioSelected = true,
        hasVideo = true,
        videoSelected = true,
      ),
    )

    // 2. Silent video playback (no audio track) succeeds in video mode
    assertNull(
      validateReadyTracks(
        effectiveMode = PlaybackMode.VIDEO,
        mediaKind = "video",
        hasAudio = false,
        audioSelected = false,
        hasVideo = true,
        videoSelected = true,
      ),
    )

    // 3 & 4. Audio-only playback from audio or video requires selected audio track
    assertNull(
      validateReadyTracks(
        effectiveMode = PlaybackMode.AUDIO_ONLY,
        mediaKind = "video",
        hasAudio = true,
        audioSelected = true,
        hasVideo = true,
        videoSelected = false,
      ),
    )
    assertEquals(
      noAudio,
      validateReadyTracks(
        effectiveMode = PlaybackMode.AUDIO_ONLY,
        mediaKind = "video",
        hasAudio = false,
        audioSelected = false,
        hasVideo = true,
        videoSelected = false,
      ),
    )

    // 14. Unsupported video decoder or missing video track reports structured errors
    assertEquals(
      videoDecoderFailure,
      validateReadyTracks(
        effectiveMode = PlaybackMode.VIDEO,
        mediaKind = "video",
        hasAudio = true,
        audioSelected = true,
        hasVideo = true,
        videoSelected = false,
      ),
    )
    assertEquals(
      noVideo,
      validateReadyTracks(
        effectiveMode = PlaybackMode.VIDEO,
        mediaKind = "video",
        hasAudio = false,
        audioSelected = false,
        hasVideo = false,
        videoSelected = false,
      ),
    )
  }

  @Test fun mixedQueueAudioEntriesNeverRequireVideoSurface() {
    // 9. Mixed audio/video queue transitions
    assertEquals(
      PlaybackMode.AUDIO_ONLY,
      effectivePresentationMode(PlaybackMode.VIDEO, mediaKind = "audio", hasVideoTrack = false),
    )
    assertEquals(
      PlaybackMode.VIDEO,
      effectivePresentationMode(PlaybackMode.VIDEO, mediaKind = "video", hasVideoTrack = true),
    )
    assertEquals(
      PlaybackMode.AUDIO_ONLY,
      effectivePresentationMode(PlaybackMode.AUDIO_ONLY, mediaKind = "video", hasVideoTrack = true),
    )
    assertFalse(shouldEnableVideoTrack(PlaybackMode.AUDIO_ONLY, surfaceReady = true))
    assertFalse(shouldEnableVideoTrack(PlaybackMode.VIDEO, surfaceReady = false))
    assertTrue(shouldEnableVideoTrack(PlaybackMode.VIDEO, surfaceReady = true))
  }

  @Test fun modeSwitchCapabilitiesReflectSilentVideosAndDisconnectedSources() {
    // 15. Missing audio track disables Listen as Audio clearly
    assertFalse(canListenAsAudio(mediaKind = "video", hasAudioTrack = false, failure = null))
    assertTrue(canListenAsAudio(mediaKind = "video", hasAudioTrack = true, failure = null))
    assertTrue(canWatchVideo(mediaKind = "video", hasVideoTrack = true, failure = null))
    assertFalse(canWatchVideo(mediaKind = "audio", hasVideoTrack = false, failure = null))

    // 16. Source disconnection blocks mode switching
    assertFalse(canWatchVideo(mediaKind = "video", hasVideoTrack = true, failure = sourceUnavailable))
    assertFalse(canListenAsAudio(mediaKind = "video", hasAudioTrack = true, failure = sourceUnavailable))
  }

  @Test fun surfaceOwnershipGuardsAgainstStaleScreenDestructionRaces() {
    // 10 & 11. Surface attach, destroy, and newer screen superseding older screen
    val tracker = SurfaceOwnershipTracker()
    assertTrue(tracker.claim(1L))
    assertTrue(tracker.onSurfaceCreated(1L))
    assertTrue(tracker.surfaceReady)

    // New screen (owner 2) claims ownership before old screen (owner 1) destroys its surface
    assertTrue(tracker.claim(2L))
    assertFalse(tracker.surfaceReady)
    assertTrue(tracker.onSurfaceCreated(2L))
    assertTrue(tracker.surfaceReady)

    // Stale owner 1 surface destruction & release must NOT affect owner 2
    assertFalse(tracker.onSurfaceDestroyed(1L))
    assertFalse(tracker.release(1L))
    assertEquals(2L, tracker.activeOwnerId)
    assertTrue(tracker.surfaceReady)

    // Active owner 2 destruction clears surface readiness
    assertTrue(tracker.onSurfaceDestroyed(2L))
    assertFalse(tracker.surfaceReady)
  }

  @Test fun fitAspectRatioPreservesOriginalProportionsWithoutStretching() {
    // 16:9 video in 16:9 container
    assertEquals(1280 to 720, computeFitDimensions(1280, 720, 1920, 1080))
    // 4:3 video in 16:9 container (pillarboxed)
    assertEquals(960 to 720, computeFitDimensions(1280, 720, 640, 480))
    // 21:9 ultrawide video in 16:9 container (letterboxed)
    assertEquals(1280 to 549, computeFitDimensions(1280, 720, 2520, 1080))
    // Portrait 9:16 video in 16:9 landscape container (pillarboxed)
    assertEquals(405 to 720, computeFitDimensions(1280, 720, 1080, 1920))
    // Non-square pixel ratio (anamorphic)
    assertEquals(1280 to 720, computeFitDimensions(1280, 720, 1440, 1080, pixelWidthHeightRatio = 1.3333334f))
    // Unknown video dimensions fall back safely to container bounds
    assertEquals(1280 to 720, computeFitDimensions(1280, 720, 0, 0))
  }

  @Test fun playbackStoreCheckpointSupportsBackwardCompatibleAudioAndVideoModes() {
    val duplicateQueue = listOf(
      QueueRef("e1", MediaRef("m1", "usb-1")),
      QueueRef("e2", MediaRef("m1", "usb-1")),
    )
    // 13. Legacy M2-M5 audioOnly checkpoint remains readable with duplicate occurrence IDs
    val decodedLegacy = validateCheckpoint(
      version = 1,
      rawMode = "audioOnly",
      queue = duplicateQueue,
      currentId = "e2",
      position = 18_500L,
      shuffle = true,
      order = listOf(1, 0),
      repeat = 2,
      updatedAt = 1_700_000_000L,
      playIntent = true,
      ended = false,
    )
    assertNotNull(decodedLegacy)
    assertEquals("audioOnly", decodedLegacy!!.mode)
    assertEquals("e2", decodedLegacy.currentId)
    assertEquals(18_500L, decodedLegacy.position)
    assertEquals(listOf(1, 0), decodedLegacy.order)
    assertTrue(decodedLegacy.shuffle)
    assertEquals(2, decodedLegacy.repeat)

    // Video mode checkpoint preserves entry IDs, mixed queue, and order
    val mixedQueue = listOf(
      QueueRef("v1", MediaRef("vid-1", "primary")),
      QueueRef("a1", MediaRef("aud-1", "primary")),
    )
    val decodedVideo = validateCheckpoint(
      version = 1,
      rawMode = PlaybackMode.VIDEO.wire,
      queue = mixedQueue,
      currentId = "v1",
      position = 42_000L,
      shuffle = false,
      order = listOf(0, 1),
      repeat = 1,
      updatedAt = 1_700_001_000L,
      playIntent = true,
      ended = false,
    )
    assertNotNull(decodedVideo)
    assertEquals("video", decodedVideo!!.mode)
    assertEquals("v1", decodedVideo.currentId)
    assertEquals(42_000L, decodedVideo.position)

    // Missing mode defaults safely to audioOnly; unknown mode or unsupported schema version is rejected
    val missingMode = validateCheckpoint(
      version = 1,
      rawMode = "",
      queue = mixedQueue,
      currentId = "v1",
      position = -10L,
      shuffle = false,
      order = emptyList(),
      repeat = 0,
      updatedAt = 0L,
      playIntent = false,
      ended = false,
    )
    assertEquals("audioOnly", missingMode?.mode)
    assertEquals(0L, missingMode?.position)

    assertNull(
      validateCheckpoint(
        version = 1,
        rawMode = "unsupported",
        queue = mixedQueue,
        currentId = "v1",
        position = 0L,
        shuffle = false,
        order = emptyList(),
        repeat = 0,
        updatedAt = 0L,
        playIntent = false,
        ended = false,
      ),
    )
    assertNull(
      validateCheckpoint(
        version = 2,
        rawMode = "video",
        queue = mixedQueue,
        currentId = "v1",
        position = 0L,
        shuffle = false,
        order = emptyList(),
        repeat = 0,
        updatedAt = 0L,
        playIntent = false,
        ended = false,
      ),
    )
  }
}
