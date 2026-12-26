package com.tonsudrive.library

import android.content.ContentResolver
import android.media.MediaDataSource
import android.net.Uri
import android.os.CancellationSignal
import java.io.FileInputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.channels.FileChannel
import kotlin.math.max
import kotlin.math.min

/**
 * Fast, bounded reader for fragmented MP4 (fMP4) durations when MediaStore and
 * MediaMetadataRetriever report duration=0 because mvhd.duration=0 and mehd is absent
 * (common in FFmpeg/YouTube-downloaded fMP4 files that carry an mfra/tfra/mfro index).
 *
 * Reads only the small header (moov), tail (mfro/mfra), and optionally the final moof
 * header—never scans the entire media payload.
 */
internal object Mp4DurationReader {
  private const val MAX_MOOV_BYTES = 512 * 1024
  private const val MAX_MFRA_BYTES = 512 * 1024
  private const val MAX_MOOF_BYTES = 128 * 1024
  private const val MAX_HEADER_WALK_ATOMS = 16

  fun readDurationMs(resolver: ContentResolver, uri: Uri, cancel: CancellationSignal? = null): Long? {
    return try {
      val afd = resolver.openAssetFileDescriptor(uri, "r", cancel) ?: return null
      afd.use { descriptor ->
        FileInputStream(descriptor.fileDescriptor).use { stream ->
          val channel = stream.channel
          val startOffset = descriptor.startOffset.coerceAtLeast(0L)
          val fileSize = if (descriptor.declaredLength >= 0L) {
            descriptor.declaredLength
          } else {
            (channel.size() - startOffset).coerceAtLeast(0L)
          }
          if (fileSize < 32L) return null
          readDurationMs(channel, startOffset, fileSize)
        }
      }
    } catch (_: Exception) {
      null
    }
  }

  internal fun readDurationMs(channel: FileChannel, baseOffset: Long, length: Long): Long? {
    if (length < 32L) return null
    val head = readBytes(channel, baseOffset, 8) ?: return null
    if (fourCc(head, 4) != "ftyp") return null

    // 1. Check trailing mfro box (last 16 bytes) for mfra size.
    val tail = readBytes(channel, baseOffset + length - 16L, 16) ?: return null
    val mfroSize = u32(tail, 0)
    if (mfroSize != 16L || fourCc(tail, 4) != "mfro") return null
    val mfraSize = u32(tail, 12)
    if (mfraSize < 24L || mfraSize > MAX_MFRA_BYTES || mfraSize > length) return null

    // 2. Parse moov atom near start of file to collect track timescales & default sample durations.
    val trackInfo = parseMoovTrackInfo(channel, baseOffset, length) ?: return null
    if (trackInfo.isEmpty()) return null

    // 3. Parse mfra -> tfra boxes to find the last fragment time and offset per track.
    val mfraBytes = readBytes(channel, baseOffset + length - mfraSize, mfraSize.toInt()) ?: return null
    if (fourCc(mfraBytes, 4) != "mfra") return null

    val lastEntries = parseLastTfraEntries(mfraBytes)
    if (lastEntries.isEmpty()) return null

    var maxDurationMs = 0L
    for ((trackId, entry) in lastEntries) {
      val info = trackInfo[trackId] ?: continue
      if (info.timescale <= 0L) continue
      val extraTicks = if (entry.moofOffset in 0L until (length - 16L)) {
        readLastMoofTrackDurationTicks(channel, baseOffset, length, entry.moofOffset, trackId, info.defaultSampleDuration)
      } else 0L
      val totalTicks = entry.timeTicks + extraTicks
      if (totalTicks <= 0L) continue
      val ms = (totalTicks * 1000L) / info.timescale
      if (ms > maxDurationMs) maxDurationMs = ms
    }
    return maxDurationMs.takeIf { it > 0L }
  }

  /**
   * Opens a lightweight virtual [MediaDataSource] representing `[ftyp..moov][patched moof_k][mdat_k]`
   * for a single fragment near [fraction] (0.0..1.0) of a fragmented MP4 that carries an `mfra`
   * index. Android's Stagefright MediaMetadataRetriever cannot seek past fragment 0 on fMP4s
   * lacking `sidx`; splicing the header with one target fragment lets MediaMetadataRetriever
   * decode a crisp representative keyframe directly with ~4 KB RAM overhead and zero temp files.
   */
  fun openRepresentativeFragmentSlice(
    resolver: ContentResolver,
    uri: Uri,
    fraction: Double,
  ): MediaDataSource? {
    val afd = runCatching { resolver.openAssetFileDescriptor(uri, "r") }.getOrNull() ?: return null
    val stream = try {
      FileInputStream(afd.fileDescriptor)
    } catch (_: Exception) {
      runCatching { afd.close() }
      return null
    }
    try {
      val channel = stream.channel
      val baseOffset = afd.startOffset.coerceAtLeast(0L)
      val fileSize = if (afd.declaredLength >= 0L) {
        afd.declaredLength
      } else {
        (channel.size() - baseOffset).coerceAtLeast(0L)
      }
      val slice = buildFragmentSlice(channel, baseOffset, fileSize, fraction)
      if (slice == null) {
        runCatching { stream.close() }
        runCatching { afd.close() }
        return null
      }
      return object : MediaDataSource() {
        private val header = slice.headerBytes
        private val mdatStart = baseOffset + slice.mdatFileOffset
        private val totalSize = header.size.toLong() + slice.mdatSize

        override fun getSize(): Long = totalSize

        override fun readAt(position: Long, buffer: ByteArray, offset: Int, size: Int): Int {
          if (position < 0L || position >= totalSize || size <= 0) return -1
          val available = min(size.toLong(), totalSize - position).toInt()
          if (available <= 0) return -1
          var copied = 0
          var curPos = position
          var outOff = offset
          var remaining = available

          if (curPos < header.size) {
            val fromHeader = min(remaining, header.size - curPos.toInt())
            System.arraycopy(header, curPos.toInt(), buffer, outOff, fromHeader)
            copied += fromHeader
            curPos += fromHeader
            outOff += fromHeader
            remaining -= fromHeader
          }
          if (remaining > 0) {
            val filePos = mdatStart + (curPos - header.size)
            val bb = ByteBuffer.wrap(buffer, outOff, remaining)
            while (bb.hasRemaining()) {
              val n = channel.read(bb, filePos + (remaining - bb.remaining()))
              if (n <= 0) break
            }
            copied += remaining - bb.remaining()
          }
          return if (copied > 0) copied else -1
        }

        override fun close() {
          runCatching { stream.close() }
          runCatching { afd.close() }
        }
      }
    } catch (_: Exception) {
      runCatching { stream.close() }
      runCatching { afd.close() }
      return null
    }
  }

  internal data class FragmentSlice(
    val headerBytes: ByteArray,
    val mdatFileOffset: Long,
    val mdatSize: Long,
  )

  internal fun buildFragmentSlice(
    channel: FileChannel,
    baseOffset: Long,
    length: Long,
    fraction: Double,
  ): FragmentSlice? {
    if (length < 32L) return null
    val head = readBytes(channel, baseOffset, 8) ?: return null
    if (fourCc(head, 4) != "ftyp") return null

    // Find end of moov box near start of file.
    var pos = 0L
    var walked = 0
    var moovEnd = -1L
    while (pos + 8L <= length && walked < MAX_HEADER_WALK_ATOMS) {
      walked++
      val hdr = readBytes(channel, baseOffset + pos, 16) ?: return null
      val (atomSize, _) = readAtomHeader(hdr, 0, length - pos) ?: return null
      val type = fourCc(hdr, 4)
      if (type == "moov") {
        moovEnd = pos + atomSize
        break
      }
      if (type == "mdat" || type == "moof") break
      pos += atomSize
    }
    if (moovEnd <= 0L || moovEnd > MAX_MOOV_BYTES) return null

    // Read mfro + mfra at file end.
    val tail = readBytes(channel, baseOffset + length - 16L, 16) ?: return null
    if (u32(tail, 0) != 16L || fourCc(tail, 4) != "mfro") return null
    val mfraSize = u32(tail, 12)
    if (mfraSize < 24L || mfraSize > MAX_MFRA_BYTES || mfraSize > length) return null
    val mfraBytes = readBytes(channel, baseOffset + length - mfraSize, mfraSize.toInt()) ?: return null
    if (fourCc(mfraBytes, 4) != "mfra") return null

    val moofOffset = pickTfraMoofOffset(mfraBytes, fraction) ?: return null
    if (moofOffset < moovEnd || moofOffset + 16L > length) return null

    // Read moof header and body.
    val moofHdr = readBytes(channel, baseOffset + moofOffset, 16) ?: return null
    val (moofSize, moofHdrLen) = readAtomHeader(moofHdr, 0, length - moofOffset) ?: return null
    if (fourCc(moofHdr, 4) != "moof" || moofSize > MAX_MOOF_BYTES || moofSize <= moofHdrLen) return null
    val moofFull = readBytes(channel, baseOffset + moofOffset, moofSize.toInt()) ?: return null

    // Verify immediate following mdat box.
    val mdatOffset = moofOffset + moofSize
    val mdatHdr = readBytes(channel, baseOffset + mdatOffset, 16) ?: return null
    val (mdatSize, _) = readAtomHeader(mdatHdr, 0, length - mdatOffset) ?: return null
    if (fourCc(mdatHdr, 4) != "mdat" || mdatSize <= 8L) return null

    // Patch tfhd base-data-offset (if present) from original moofOffset -> new moovEnd.
    patchMoofBaseDataOffsets(moofFull, moofHdrLen, moofOffset, moovEnd)

    val initBytes = readBytes(channel, baseOffset, moovEnd.toInt()) ?: return null
    val combined = ByteArray(initBytes.size + moofFull.size)
    System.arraycopy(initBytes, 0, combined, 0, initBytes.size)
    System.arraycopy(moofFull, 0, combined, initBytes.size, moofFull.size)
    return FragmentSlice(combined, mdatOffset, mdatSize)
  }

  private fun pickTfraMoofOffset(mfra: ByteArray, fraction: Double): Long? {
    var picked: Long? = null
    walkChildren(mfra, 8, mfra.size) { type, start, end ->
      if (picked != null || type != "tfra" || end - start < 16) return@walkChildren
      val version = mfra[start].toInt() and 0xFF
      val lengths = u32(mfra, start + 8).toInt()
      val count = u32(mfra, start + 12)
      if (count <= 0L) return@walkChildren
      val lenTraf = ((lengths shr 4) and 0x3) + 1
      val lenTrun = ((lengths shr 2) and 0x3) + 1
      val lenSample = (lengths and 0x3) + 1
      val entrySize = (if (version == 1) 16 else 8) + lenTraf + lenTrun + lenSample
      val entriesStart = start + 16
      val targetIndex = ((count - 1L).toDouble() * fraction.coerceIn(0.0, 1.0)).toLong()
        .coerceIn(if (count > 1L) 1L else 0L, count - 1L)
      val entryOffset = entriesStart + targetIndex * entrySize
      if (entryOffset < entriesStart || entryOffset + entrySize > end) return@walkChildren
      val idx = entryOffset.toInt()
      picked = if (version == 1) u64(mfra, idx + 8) else u32(mfra, idx + 4)
    }
    return picked
  }

  private fun patchMoofBaseDataOffsets(
    moof: ByteArray,
    payloadStart: Int,
    oldMoofOffset: Long,
    newMoofOffset: Long,
  ) {
    walkChildren(moof, payloadStart, moof.size) { type, start, end ->
      if (type != "traf") return@walkChildren
      walkChildren(moof, start, end) { cType, cStart, cEnd ->
        if (cType != "tfhd" || cEnd - cStart < 16) return@walkChildren
        val flags = ((moof[cStart + 1].toInt() and 0xFF) shl 16) or
          ((moof[cStart + 2].toInt() and 0xFF) shl 8) or
          (moof[cStart + 3].toInt() and 0xFF)
        if (flags and 0x000001 != 0) {
          val oldBase = u64(moof, cStart + 8)
          val delta = oldBase - oldMoofOffset
          val patched = (newMoofOffset + delta).coerceAtLeast(0L)
          ByteBuffer.wrap(moof, cStart + 8, 8).order(ByteOrder.BIG_ENDIAN).putLong(patched)
        }
      }
    }
  }

  private data class TrackInfo(val timescale: Long, val defaultSampleDuration: Long)
  private data class LastTfraEntry(val timeTicks: Long, val moofOffset: Long)

  private fun parseMoovTrackInfo(
    channel: FileChannel,
    baseOffset: Long,
    length: Long,
  ): Map<Int, TrackInfo>? {
    var pos = 0L
    var walked = 0
    while (pos + 8L <= length && walked < MAX_HEADER_WALK_ATOMS) {
      walked++
      val hdr = readBytes(channel, baseOffset + pos, 16) ?: return null
      val (atomSize, headerLen) = readAtomHeader(hdr, 0, length - pos) ?: return null
      val type = fourCc(hdr, 4)
      if (type == "moov") {
        val payloadSize = atomSize - headerLen
        if (payloadSize <= 0L || payloadSize > MAX_MOOV_BYTES) return null
        val moov = readBytes(channel, baseOffset + pos + headerLen, payloadSize.toInt()) ?: return null
        return extractTrackInfoFromMoov(moov)
      }
      if (type == "mdat" || type == "moof") break
      pos += atomSize
    }
    return null
  }

  private fun extractTrackInfoFromMoov(moov: ByteArray): Map<Int, TrackInfo> {
    val timescales = mutableMapOf<Int, Long>()
    val defaults = mutableMapOf<Int, Long>()
    walkChildren(moov, 0, moov.size) { type, payloadStart, payloadEnd ->
      when (type) {
        "trak" -> {
          var trackId: Int? = null
          var timescale: Long? = null
          walkChildren(moov, payloadStart, payloadEnd) { childType, cStart, cEnd ->
            when (childType) {
              "tkhd" -> trackId = parseTkhdTrackId(moov, cStart, cEnd)
              "mdia" -> {
                walkChildren(moov, cStart, cEnd) { mType, mStart, mEnd ->
                  if (mType == "mdhd") timescale = parseMdhdTimescale(moov, mStart, mEnd)
                }
              }
            }
          }
          val id = trackId
          val ts = timescale
          if (id != null && ts != null && ts > 0L) {
            timescales[id] = ts
          }
        }
        "mvex" -> {
          walkChildren(moov, payloadStart, payloadEnd) { childType, cStart, cEnd ->
            if (childType == "trex" && cEnd - cStart >= 20) {
              val trackId = u32(moov, cStart + 4).toInt()
              val defaultDur = u32(moov, cStart + 12)
              defaults[trackId] = defaultDur
            }
          }
        }
      }
    }
    return timescales.mapValues { (id, ts) -> TrackInfo(ts, defaults[id] ?: 0L) }
  }

  private fun parseTkhdTrackId(data: ByteArray, start: Int, end: Int): Int? {
    if (end - start < 20) return null
    val version = data[start].toInt() and 0xFF
    val offset = if (version == 1) start + 20 else start + 12
    if (offset + 4 > end) return null
    return u32(data, offset).toInt()
  }

  private fun parseMdhdTimescale(data: ByteArray, start: Int, end: Int): Long? {
    if (end - start < 20) return null
    val version = data[start].toInt() and 0xFF
    val offset = if (version == 1) start + 20 else start + 12
    if (offset + 4 > end) return null
    return u32(data, offset).takeIf { it > 0L }
  }

  private fun parseLastTfraEntries(mfra: ByteArray): Map<Int, LastTfraEntry> {
    val result = mutableMapOf<Int, LastTfraEntry>()
    walkChildren(mfra, 8, mfra.size) { type, start, end ->
      if (type != "tfra" || end - start < 16) return@walkChildren
      val version = mfra[start].toInt() and 0xFF
      val trackId = u32(mfra, start + 4).toInt()
      val lengths = u32(mfra, start + 8).toInt()
      val count = u32(mfra, start + 12)
      if (count <= 0L) return@walkChildren
      val lenTraf = ((lengths shr 4) and 0x3) + 1
      val lenTrun = ((lengths shr 2) and 0x3) + 1
      val lenSample = (lengths and 0x3) + 1
      val entrySize = (if (version == 1) 16 else 8) + lenTraf + lenTrun + lenSample
      val entriesStart = start + 16
      val lastOffset = entriesStart + (count - 1L) * entrySize
      if (lastOffset < entriesStart || lastOffset + entrySize > end) return@walkChildren
      val idx = lastOffset.toInt()
      val timeTicks = if (version == 1) u64(mfra, idx) else u32(mfra, idx)
      val moofOffset = if (version == 1) u64(mfra, idx + 8) else u32(mfra, idx + 4)
      result[trackId] = LastTfraEntry(timeTicks, moofOffset)
    }
    return result
  }

  private fun readLastMoofTrackDurationTicks(
    channel: FileChannel,
    baseOffset: Long,
    fileLength: Long,
    moofOffset: Long,
    targetTrackId: Int,
    trexDefaultDuration: Long,
  ): Long {
    val hdr = readBytes(channel, baseOffset + moofOffset, 16) ?: return 0L
    val (atomSize, headerLen) = readAtomHeader(hdr, 0, fileLength - moofOffset) ?: return 0L
    if (fourCc(hdr, 4) != "moof") return 0L
    val payloadSize = atomSize - headerLen
    if (payloadSize <= 0L || payloadSize > MAX_MOOF_BYTES) return 0L
    val moof = readBytes(channel, baseOffset + moofOffset + headerLen, payloadSize.toInt()) ?: return 0L

    var totalTicks = 0L
    walkChildren(moof, 0, moof.size) { type, start, end ->
      if (type != "traf") return@walkChildren
      var trafTrackId: Int? = null
      var trafDefaultDuration = trexDefaultDuration
      val trunRanges = mutableListOf<Pair<Int, Int>>()
      walkChildren(moof, start, end) { cType, cStart, cEnd ->
        when (cType) {
          "tfhd" -> {
            if (cEnd - cStart >= 8) {
              val flags = ((moof[cStart + 1].toInt() and 0xFF) shl 16) or
                ((moof[cStart + 2].toInt() and 0xFF) shl 8) or
                (moof[cStart + 3].toInt() and 0xFF)
              trafTrackId = u32(moof, cStart + 4).toInt()
              var p = cStart + 8
              if (flags and 0x000001 != 0) p += 8 // base-data-offset
              if (flags and 0x000002 != 0) p += 4 // sample-description-index
              if (flags and 0x000008 != 0 && p + 4 <= cEnd) {
                trafDefaultDuration = u32(moof, p)
              }
            }
          }
          "trun" -> trunRanges.add(cStart to cEnd)
        }
      }
      if (trafTrackId == targetTrackId) {
        for ((tStart, tEnd) in trunRanges) {
          totalTicks += parseTrunDurationTicks(moof, tStart, tEnd, trafDefaultDuration)
        }
      }
    }
    return totalTicks
  }

  private fun parseTrunDurationTicks(
    data: ByteArray,
    start: Int,
    end: Int,
    defaultSampleDuration: Long,
  ): Long {
    if (end - start < 8) return 0L
    val flags = ((data[start + 1].toInt() and 0xFF) shl 16) or
      ((data[start + 2].toInt() and 0xFF) shl 8) or
      (data[start + 3].toInt() and 0xFF)
    val sampleCount = u32(data, start + 4)
    if (sampleCount <= 0L || sampleCount > 100_000L) return 0L
    val hasDuration = (flags and 0x000100) != 0
    if (!hasDuration) return sampleCount * defaultSampleDuration

    var p = start + 8
    if (flags and 0x000001 != 0) p += 4 // data-offset
    if (flags and 0x000004 != 0) p += 4 // first-sample-flags
    val hasSize = (flags and 0x000200) != 0
    val hasFlags = (flags and 0x000400) != 0
    val hasCto = (flags and 0x000800) != 0
    val perSampleBytes = 4 + (if (hasSize) 4 else 0) + (if (hasFlags) 4 else 0) + (if (hasCto) 4 else 0)
    var sum = 0L
    for (i in 0 until sampleCount.toInt()) {
      if (p + perSampleBytes > end) break
      sum += u32(data, p)
      p += perSampleBytes
    }
    return sum
  }

  private inline fun walkChildren(
    data: ByteArray,
    start: Int,
    end: Int,
    visitor: (type: String, payloadStart: Int, payloadEnd: Int) -> Unit,
  ) {
    var pos = start
    while (pos + 8 <= end) {
      val (atomSize, headerLen) = readAtomHeader(data, pos, (end - pos).toLong()) ?: break
      val next = min(end.toLong(), pos.toLong() + atomSize).toInt()
      if (next <= pos + headerLen) break
      visitor(fourCc(data, pos + 4), pos + headerLen, next)
      pos = next
    }
  }

  private fun readAtomHeader(data: ByteArray, offset: Int, remaining: Long): Pair<Long, Int>? {
    if (offset + 8 > data.size || remaining < 8L) return null
    val rawSize = u32(data, offset)
    return when (rawSize) {
      0L -> remaining to 8
      1L -> {
        if (offset + 16 > data.size) return null
        val extended = u64(data, offset + 8)
        if (extended < 16L || extended > remaining) null else extended to 16
      }
      else -> if (rawSize < 8L || rawSize > remaining) null else rawSize to 8
    }
  }

  private fun readBytes(channel: FileChannel, offset: Long, count: Int): ByteArray? {
    if (offset < 0L || count <= 0) return null
    val buffer = ByteBuffer.allocate(count)
    var position = offset
    while (buffer.hasRemaining()) {
      val read = channel.read(buffer, position)
      if (read <= 0) break
      position += read
    }
    val actual = buffer.position()
    if (actual < min(8, count)) return null
    return if (actual == count) buffer.array() else buffer.array().copyOf(actual)
  }

  private fun fourCc(data: ByteArray, offset: Int): String =
    String(data, offset, 4, Charsets.ISO_8859_1)

  private fun u32(data: ByteArray, offset: Int): Long =
    ByteBuffer.wrap(data, offset, 4).order(ByteOrder.BIG_ENDIAN).int.toLong() and 0xFFFF_FFFFL

  private fun u64(data: ByteArray, offset: Int): Long =
    max(0L, ByteBuffer.wrap(data, offset, 8).order(ByteOrder.BIG_ENDIAN).long)
}
