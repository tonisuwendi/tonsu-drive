package com.tonsudrive.library

import org.junit.Assert.*
import org.junit.Test

class LibraryModelsTest {
  @Test fun classifiesMixedCandidatesUsingMimeAndCaseInsensitiveExtension() {
    assertEquals(MediaKind.AUDIO, classifyMedia("audio/mp4", "recording"))
    assertEquals(MediaKind.AUDIO, classifyMedia("application/ogg", "recording.OPUS"))
    assertEquals(MediaKind.VIDEO, classifyMedia("video/webm", "untitled"))
    assertEquals(MediaKind.VIDEO, classifyMedia("application/octet-stream", "recording.MKV"))
    assertEquals(MediaKind.VIDEO, classifyMedia(null, "recording.3GP"))
  }

  @Test fun filtersUnrelatedMimeTypesEvenWithMediaExtensions() {
    assertNull(classifyMedia("image/jpeg", "photo.mp3"))
    assertNull(classifyMedia("text/plain", "notes.mov"))
    assertNull(classifyMedia("vnd.android.document/directory", "folder.wav"))
    assertNull(classifyMedia("application/octet-stream", "archive.zip"))
  }

  @Test fun overlapsHaveAnExactVolumeAndPathIdentity() {
    val primary = documentIdentity(EXTERNAL_DOCUMENTS, "primary:Music/live/recording.mp3")
    assertEquals(primary, sharedPathId("external_primary", "Music/live/recording.mp3"))
    val usb = documentIdentity(EXTERNAL_DOCUMENTS, "ABCD-1234:Music/live/recording.mp3")
    assertEquals(usb, sharedPathId("abcd-1234", "Music/live/recording.mp3"))
    assertNotEquals(primary, usb)
    assertNotEquals(primary, sharedPathId("external_primary", "Music/other/recording.mp3"))
    assertNotEquals(primary, sharedPathId("external_primary", "Music/live/Recording.mp3"))
    assertNotEquals(primary, documentIdentity("other.provider", "primary:Music/live/recording.mp3"))
    assertNotEquals(libraryId("document", "a", "b:c"), libraryId("document", "a:b", "c"))
    assertNull(sharedPathId("external_primary", "Music/../recording.mp3"))
  }

  @Test fun nestedPathTerminatesAtSourceRoot() {
    assertEquals("Music/Live", parentPath("Music/Live/Rehearsal"))
    assertEquals("Music", parentPath("Music/Live"))
    assertEquals("", parentPath("Music"))
  }

  @Test fun unknownMetadataAndCorruptFileFingerprintStayExplicit() {
    assertNull(cleanMetadata("  "))
    assertNull(cleanMetadata("<unknown>"))
    assertEquals("Tag", cleanMetadata("  Tag "))
    val empty = MediaMetadata()
    assertNull(empty.duration)
    assertNull(empty.hasAudio)
    assertNull(empty.artwork)
    val file = MediaEntry("file", "content://example/file", "broken.mp3", MediaKind.AUDIO,
      "audio/mpeg", 0, 123, "")
    assertTrue(canReuseMetadata(0, 123, file))
    assertFalse(canReuseMetadata(0, 124, file))
    assertFalse(canReuseMetadata(1, 123, file))
    assertFalse(canReuseMetadata(0, null, file.copy(modified = null)))
  }
}
