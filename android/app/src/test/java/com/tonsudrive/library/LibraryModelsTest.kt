package com.tonsudrive.library

import org.junit.Assert.*
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
import java.io.File
import java.io.RandomAccessFile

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

  @Test fun genericMetadataTagsFallBackToMeaningfulFilenamesWhilePreservingRealTitles() {
    // Generic platform tags fall back to null for storage -> filename stem for display
    assertNull(resolveStoredTitle("YouTube", "yung kai - blue.mp4"))
    assertNull(resolveStoredTitle("  youtube  ", "SLUKU SLUKU BATHOK - NING UMI LAILA.mp4"))
    assertNull(resolveStoredTitle("TikTok", "dance_clip.mp4"))
    assertNull(resolveStoredTitle("Video", "Road Trip 4K.mkv"))
    assertEquals("yung kai - blue", resolveEffectiveTitle("YouTube", "yung kai - blue.mp4"))
    assertEquals("東京ライブ_2025", resolveEffectiveTitle("YouTube", "東京ライブ_2025.mp4"))

    // Legitimate titles containing "YouTube" are preserved verbatim
    assertEquals("YouTube Rewind 2024", resolveStoredTitle("YouTube Rewind 2024", "clip01.mp4"))
    assertEquals("How YouTube Changed Music", resolveEffectiveTitle("How YouTube Changed Music", "doc.mp4"))

    // Meaningful embedded titles and Unicode titles are preserved
    assertEquals("Acoustic Night Live", resolveEffectiveTitle("Acoustic Night Live", "raw_001.mp4"))
    assertEquals("星降る夜に", resolveEffectiveTitle("星降る夜に", "01.mp4"))

    // Generic artist tags are dropped, real artists preserved
    assertNull(resolveEffectiveArtist("YouTube"))
    assertNull(resolveEffectiveArtist("<unknown>"))
    assertEquals("Denny Caknan", resolveEffectiveArtist("Denny Caknan"))
  }

  @Test fun artworkKeySeparatesRepresentationsAndChangedSourceMetadata() {
    val video = MediaEntry("clip", "content://media/clip", "clip.mp4", MediaKind.VIDEO,
      "video/mp4", 4000, 123, "", metadata = MediaMetadata(duration = 3000))
    val entry = CatalogEntry("volume", video)
    val key = artworkCacheKey(entry, artworkSizeBucket(160))
    assertEquals(key, artworkCacheKey(entry.copy(media = video.copy(filename = "renamed.mp4")), 240))
    assertNotEquals(key, artworkCacheKey(entry, 512))
    assertNotEquals(key, artworkCacheKey(entry.copy(source = "tree"), 240))
    assertNotEquals(key, artworkCacheKey(entry.copy(media = video.copy(uri = "content://other/clip")), 240))
    assertNotEquals(key, artworkCacheKey(entry.copy(media = video.copy(modified = 124)), 240))
    assertNotEquals(key, artworkCacheKey(entry.copy(media = video.copy(size = 6000)), 240))
    assertNotEquals(key, artworkCacheKey(entry.copy(media = video.copy(metadata = MediaMetadata(duration = 5000))), 240))
  }

  @Test fun videoThumbnailSamplingBucketsAndLuminanceScoringBehaveDeterministically() {
    assertEquals(240, artworkSizeBucket(160))
    assertEquals(240, artworkSizeBucket(240))
    assertEquals(512, artworkSizeBucket(480))
    assertEquals(512, artworkSizeBucket(512))
    assertEquals(640, artworkSizeBucket(640))

    val longCandidates = videoThumbnailCandidateTimesUs(221_000L)
    assertEquals(3, longCandidates.size)
    assertTrue(longCandidates.all { it >= 1_500_000L })

    val shortCandidates = videoThumbnailCandidateTimesUs(2_000L)
    assertEquals(listOf(1_000_000L, 0L), shortCandidates)

    val unknownCandidates = videoThumbnailCandidateTimesUs(null)
    assertEquals(3, unknownCandidates.size)

    val pureBlack = FrameLumaStats(mean = 0.0, max = 2.0, spread = 2.0)
    assertFalse(pureBlack.isClearlyUsable)
    assertFalse(pureBlack.isNotPureBlack)

    val dimScene = FrameLumaStats(mean = 11.0, max = 32.0, spread = 24.0)
    assertFalse(dimScene.isClearlyUsable)
    assertTrue(dimScene.isNotPureBlack)

    val brightScene = FrameLumaStats(mean = 96.0, max = 210.0, spread = 160.0)
    assertTrue(brightScene.isClearlyUsable)
    assertTrue(brightScene.isNotPureBlack)
  }

  @Test fun fragmentedMp4DurationReaderParsesMfraTfraAndLastMoof() {
    fun box(type: String, payload: ByteArray): ByteArray {
      val out = ByteArrayOutputStream()
      DataOutputStream(out).apply {
        writeInt(payload.size + 8)
        writeBytes(type)
        write(payload)
      }
      return out.toByteArray()
    }

    val ftyp = box("ftyp", ByteArray(12))
    val tkhdPayload = ByteArray(20).apply { this[15] = 1 } // version=0, trackId=1
    val mdhdPayload = ByteArray(20).apply {
      // version=0, timescale=1000 at offset 12
      this[14] = 0x03
      this[15] = 0xE8.toByte()
    }
    val mdia = box("mdia", box("mdhd", mdhdPayload))
    val trak = box("trak", box("tkhd", tkhdPayload) + mdia)
    val trexPayload = ByteArray(20).apply {
      this[7] = 1 // trackId=1
      // defaultSampleDuration=500 at offset 12
      this[14] = 0x01
      this[15] = 0xF4.toByte()
    }
    val mvex = box("mvex", box("trex", trexPayload))
    val moov = box("moov", trak + mvex)

    val moofOffset = (ftyp.size + moov.size).toLong()
    // Last moof: tfhd trackId=1, trun sampleCount=4 (using trex defaultSampleDuration=500 -> +2000ms)
    val tfhd = box("tfhd", ByteArray(8).apply { this[7] = 1 })
    val trun = box("trun", ByteArray(8).apply { this[7] = 4 })
    val moof = box("moof", box("traf", tfhd + trun))

    // tfra version=1, trackId=1, lens=(1,1,1), count=1, time=200_000 ticks (200s), moofOffset
    val tfraOut = ByteArrayOutputStream()
    DataOutputStream(tfraOut).apply {
      writeInt(0x01000000) // version 1
      writeInt(1) // trackId
      writeInt(0) // lens 1,1,1
      writeInt(1) // 1 entry
      writeLong(200_000L) // time ticks (200s @ timescale 1000)
      writeLong(moofOffset)
      writeByte(1); writeByte(1); writeByte(1)
    }
    val tfra = box("tfra", tfraOut.toByteArray())
    val mfraSize = 8 + tfra.size + 16
    val mfroPayload = ByteArrayOutputStream().also {
      DataOutputStream(it).apply {
        writeInt(0)
        writeInt(mfraSize)
      }
    }.toByteArray()
    val mfra = box("mfra", tfra + box("mfro", mfroPayload))

    val tmp = File.createTempFile("fmp4_test", ".mp4")
    try {
      tmp.writeBytes(ftyp + moov + moof + mfra)
      RandomAccessFile(tmp, "r").use { raf ->
        val duration = Mp4DurationReader.readDurationMs(raf.channel, 0L, tmp.length())
        assertEquals(202_000L, duration)
      }
    } finally {
      tmp.delete()
    }
  }
}
