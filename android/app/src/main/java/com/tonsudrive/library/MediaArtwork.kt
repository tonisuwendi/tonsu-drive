package com.tonsudrive.library

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.util.LruCache
import android.util.Size
import com.tonsudrive.BuildConfig
import java.io.File
import java.io.FileOutputStream
import java.io.RandomAccessFile
import java.security.MessageDigest
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

internal data class AmbientPalette(
  val primary: String,
  val secondary: String,
  val accent: String,
  val isNeutral: Boolean,
)

internal data class ArtworkResult(
  val uri: String?,
  val palette: AmbientPalette?,
)

internal data class FrameLumaStats(
  val mean: Double,
  val max: Double,
  val spread: Double,
) {
  /** Clearly visible, non-black frame suitable as a representative thumbnail immediately. */
  val isClearlyUsable: Boolean get() = mean >= 16.0 || spread >= 26.0
  /** Distinguishes genuinely dark scenes from pure-black/blank uninitialized frames. */
  val isNotPureBlack: Boolean get() = max >= 14.0 || spread >= 10.0
  /** Comparative quality score when selecting the best frame among bounded candidates. */
  val score: Double get() = mean * 0.45 + spread * 0.85 + max * 0.20
}

/**
 * Computes bounded representative timestamp candidates (in microseconds) for video
 * thumbnail extraction instead of blindly sampling frame 0 (often a black fade-in).
 */
internal fun videoThumbnailCandidateTimesUs(durationMs: Long?): List<Long> {
  if (durationMs == null || durationMs <= 0L) {
    return listOf(5_000_000L, 15_000_000L, 1_500_000L)
  }
  if (durationMs < 4_000L) {
    return listOf((durationMs * 500L).coerceAtLeast(0L), 0L).distinct()
  }
  if (durationMs < 15_000L) {
    val t1 = (durationMs * 200L).coerceIn(1_500_000L, (durationMs - 500L) * 1_000L)
    val t2 = (durationMs * 500L).coerceIn(2_000_000L, (durationMs - 500L) * 1_000L)
    val t3 = 1_000_000L
    return listOf(t1, t2, t3).distinct()
  }
  val t1 = (durationMs * 120L).coerceIn(3_000_000L, 18_000_000L)
  val t2 = (durationMs * 250L).coerceIn(8_000_000L, 45_000_000L)
  val t3 = (durationMs * 50L).coerceIn(1_500_000L, 8_000_000L)
  return listOf(t1, t2, t3).distinct()
}

internal fun artworkSizeBucket(maxSize: Int): Int = when {
  maxSize <= 240 -> 240
  maxSize <= 540 -> 512
  else -> 640
}

internal fun artworkCacheKey(entry: CatalogEntry, bucket: Int): String {
  val media = entry.media
  val raw = libraryId("v4", entry.source, media.uri, media.id, media.modified.toString(),
    media.size.toString(), media.metadata.duration.toString(), bucket.toString())
  val digest = MessageDigest.getInstance("SHA-256").digest(raw.toByteArray())
  return digest.copyOf(16).joinToString("") { (it.toInt() and 255).toString(16).padStart(2, '0') }
}

internal class MediaArtwork(private val context: Context) {
  private val cacheDir = File(context.cacheDir, "tonsu-artwork")
  private val memoryCache = LruCache<String, ArtworkResult>(160)
  private val inFlight = ConcurrentHashMap<String, CompletableFuture<ArtworkResult>>()
  private val cacheLock = Any()
  private val disk = linkedMapOf<String, Long>()
  private var diskIndexed = false
  private var diskBytes = 0L
  private var hits = 0L
  private var misses = 0L

  fun resolve(entry: CatalogEntry, maxSize: Int, includePalette: Boolean): ArtworkResult {
    val bucket = artworkSizeBucket(maxSize)
    val key = artworkCacheKey(entry, bucket)
    val mine = CompletableFuture<ArtworkResult>()
    val existing = inFlight.putIfAbsent(key, mine)
    if (existing != null) {
      val shared = runCatching { existing.get() }.getOrNull() ?: ArtworkResult(null, null)
      if (includePalette && shared.uri != null && shared.palette == null) {
        // Compute a sidecar from the shared JPEG without extracting another frame.
        synchronized(cacheLock) {
          val image = File(cacheDir, "$key.jpg")
          val sidecar = File(cacheDir, "$key.pal")
          val palette = readPalette(sidecar) ?: computePaletteFromFile(image)?.also {
            writePalette(sidecar, it)
            recordDisk(key)
          }
          return shared.copy(palette = palette)
        }
      }
      return shared
    }

    return try {
      resolveOwned(entry, bucket, key, includePalette).also { mine.complete(it) }
    } catch (_: Exception) {
      ArtworkResult(null, null).also { mine.complete(it) }
    } finally {
      inFlight.remove(key, mine)
      mine.complete(ArtworkResult(null, null))
    }
  }

  private fun resolveOwned(entry: CatalogEntry, bucket: Int, key: String, includePalette: Boolean): ArtworkResult {
    val image = File(cacheDir, "$key.jpg")
    val sidecar = File(cacheDir, "$key.pal")
    val cached = synchronized(cacheLock) {
      indexDisk()
      val known = memoryCache.get(key)
      val present = image.isFile && image.length() > 0
      val fileHit = present && (known?.uri != null || isCompleteJpeg(image))
      if (BuildConfig.DEBUG) {
        if (fileHit || known != null && known.uri == null) hits++ else misses++
      }
      if (fileHit) {
        image.setLastModified(System.currentTimeMillis())
        disk.remove(key)?.let { disk[key] = it }
        val uri = Uri.fromFile(image).toString()
        val palette = if (includePalette) {
          known?.palette ?: readPalette(sidecar) ?: computePaletteFromFile(image)?.also {
            writePalette(sidecar, it)
            recordDisk(key)
          }
        } else known?.palette
        ArtworkResult(uri, palette)
      } else {
        if (image.exists() || key in disk) removeDisk(key)
        known?.takeIf { it.uri == null }
      }
    }
    if (cached != null) return cached.also {
      synchronized(cacheLock) { memoryCache.put(key, it) }
    }

    val bitmap = extractBitmap(entry.media, bucket)
    val result = if (bitmap == null) ArtworkResult(null, null) else try {
      val palette = if (includePalette) extractAmbientPalette(bitmap) else null
      val savedUri = saveBitmap(image, bitmap, key, sidecar, palette)
      ArtworkResult(savedUri, palette.takeIf { savedUri != null })
    } finally {
      bitmap.recycle()
    }
    // Storage and catalog events clear negative records. Failed writes are retried.
    if (bitmap == null || result.uri != null) synchronized(cacheLock) { memoryCache.put(key, result) }
    return result
  }

  fun clearMissing() = synchronized(cacheLock) {
    memoryCache.snapshot().filterValues { it.uri == null }.keys.forEach { memoryCache.remove(it) }
  }

  fun diagnostics(): Map<String, Number> = synchronized(cacheLock) {
    indexDisk()
    mapOf("diskBytes" to diskBytes, "memoryEntries" to memoryCache.size(),
      "hits" to hits, "misses" to misses, "pending" to inFlight.size)
  }

  private fun isCompleteJpeg(file: File): Boolean = runCatching {
    RandomAccessFile(file, "r").use {
      if (it.length() < 4 || it.readUnsignedShort() != 0xffd8) return@use false
      it.seek(it.length() - 2)
      it.readUnsignedShort() == 0xffd9
    }
  }.getOrDefault(false)

  private fun extractBitmap(media: MediaEntry, targetPx: Int): Bitmap? {
    val uri = Uri.parse(media.uri)
    return if (media.kind == MediaKind.VIDEO) {
      // Prefer bounded representative frame sampling over Android's cached MediaStore thumbnail,
      // which frequently serves blurry low-resolution or solid-black frame-0 thumbnails.
      extractRepresentativeVideoFrame(media, uri, targetPx)
        ?: loadProviderThumbnail(uri, targetPx)?.takeIf { frame ->
          val stats = analyzeFrameLuminance(frame)
          if (stats.isNotPureBlack) true else { frame.recycle(); false }
        }
    } else {
      extractEmbeddedPicture(uri, targetPx) ?: loadProviderThumbnail(uri, targetPx)
    }
  }

  private fun loadProviderThumbnail(uri: Uri, targetPx: Int): Bitmap? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return null
    return runCatching {
      context.contentResolver.loadThumbnail(uri, Size(targetPx, targetPx), null)
    }.getOrNull()?.let { downscaleIfNeeded(it, targetPx) }
  }

  private fun extractEmbeddedPicture(uri: Uri, targetPx: Int): Bitmap? {
    val retriever = MediaMetadataRetriever()
    return try {
      val descriptor = context.contentResolver.openAssetFileDescriptor(uri, "r") ?: return null
      descriptor.use {
        if (it.declaredLength >= 0) retriever.setDataSource(it.fileDescriptor, it.startOffset, it.declaredLength)
        else retriever.setDataSource(it.fileDescriptor)
      }
      val bytes = retriever.embeddedPicture ?: return null
      decodeBounded(bytes, targetPx)
    } catch (_: Exception) {
      null
    } finally {
      runCatching { retriever.release() }
    }
  }

  private fun extractRepresentativeVideoFrame(media: MediaEntry, uri: Uri, targetPx: Int): Bitmap? {
    val retriever = MediaMetadataRetriever()
    var bestBitmap: Bitmap? = null
    var bestStats: FrameLumaStats? = null
    return try {
      val descriptor = context.contentResolver.openAssetFileDescriptor(uri, "r") ?: return null
      descriptor.use {
        if (it.declaredLength >= 0) retriever.setDataSource(it.fileDescriptor, it.startOffset, it.declaredLength)
        else retriever.setDataSource(it.fileDescriptor)
      }
      val durationMs = media.metadata.duration
        ?: retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()?.takeIf { it > 0L }
      val candidates = videoThumbnailCandidateTimesUs(durationMs)

      for (timeUs in candidates) {
        val frame = decodeFrameAt(retriever, timeUs, targetPx) ?: continue
        val stats = analyzeFrameLuminance(frame)
        if (stats.isClearlyUsable) {
          bestBitmap?.recycle()
          bestBitmap = null
          return frame
        }
        if (bestBitmap == null || (bestStats != null && stats.score > bestStats.score)) {
          bestBitmap?.recycle()
          bestBitmap = frame
          bestStats = stats
        } else {
          frame.recycle()
        }
      }

      // If no candidate succeeded at specific timestamps, try default keyframe once,
      // then fall back to virtual fMP4 fragment slicing if frame 0 is black or unreadable.
      if (bestBitmap == null) {
        val fallback = decodeFrameAt(retriever, -1L, targetPx)
        if (fallback != null) {
          val stats = analyzeFrameLuminance(fallback)
          if (stats.isNotPureBlack) return fallback
          fallback.recycle()
        }
        return extractFragmentedMp4Frame(uri, targetPx)
      }

      val chosen = bestBitmap
      val stats = bestStats
      if (stats != null && stats.isNotPureBlack) {
        bestBitmap = null
        chosen
      } else {
        bestBitmap.recycle()
        bestBitmap = null
        // Fragmented MP4s without sidx cause Stagefright to stay on frame 0 (often black fade-in).
        // Fall back to bounded virtual fragment slicing via mfra to decode a crisp keyframe inside.
        extractFragmentedMp4Frame(uri, targetPx)
      }
    } catch (_: Exception) {
      bestBitmap?.recycle()
      bestBitmap = null
      extractFragmentedMp4Frame(uri, targetPx)
    } finally {
      bestBitmap?.recycle()
      runCatching { retriever.release() }
    }
  }

  private fun extractFragmentedMp4Frame(uri: Uri, targetPx: Int): Bitmap? {
    val fractions = doubleArrayOf(0.15, 0.32, 0.07)
    var bestBitmap: Bitmap? = null
    var bestStats: FrameLumaStats? = null
    try {
      for (fraction in fractions) {
        val dataSource = Mp4DurationReader.openRepresentativeFragmentSlice(
          context.contentResolver,
          uri,
          fraction,
        ) ?: return null
        val retriever = MediaMetadataRetriever()
        val frame = try {
          retriever.setDataSource(dataSource)
          decodeFrameAt(retriever, -1L, targetPx)
        } catch (_: Exception) {
          null
        } finally {
          runCatching { retriever.release() }
          runCatching { dataSource.close() }
        }
        if (frame == null) continue
        val stats = analyzeFrameLuminance(frame)
        if (stats.isClearlyUsable) {
          bestBitmap?.recycle()
          bestBitmap = null
          return frame
        }
        if (bestBitmap == null || (bestStats != null && stats.score > bestStats.score)) {
          bestBitmap?.recycle()
          bestBitmap = frame
          bestStats = stats
        } else {
          frame.recycle()
        }
      }
      val chosen = bestBitmap
      val stats = bestStats
      return if (chosen != null && stats != null && stats.isNotPureBlack) {
        bestBitmap = null
        chosen
      } else {
        bestBitmap?.recycle()
        bestBitmap = null
        null
      }
    } finally {
      bestBitmap?.recycle()
    }
  }

  private fun decodeFrameAt(retriever: MediaMetadataRetriever, timeUs: Long, targetPx: Int): Bitmap? {
    val raw = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      retriever.getScaledFrameAtTime(
        timeUs,
        MediaMetadataRetriever.OPTION_CLOSEST_SYNC,
        targetPx,
        targetPx,
      )
    } else {
      retriever.getFrameAtTime(timeUs, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
    }
    return raw?.let { downscaleIfNeeded(it, targetPx) }
  }

  private fun analyzeFrameLuminance(bitmap: Bitmap): FrameLumaStats {
    val w = bitmap.width
    val h = bitmap.height
    if (w <= 0 || h <= 0) return FrameLumaStats(0.0, 0.0, 0.0)
    val cols = min(16, w)
    val rows = min(12, h)
    var sum = 0.0
    var minLum = 255.0
    var maxLum = 0.0
    var count = 0
    for (r in 0 until rows) {
      val y = ((r + 0.5) * h / rows).toInt().coerceIn(0, h - 1)
      for (c in 0 until cols) {
        val x = ((c + 0.5) * w / cols).toInt().coerceIn(0, w - 1)
        val px = bitmap.getPixel(x, y)
        val lum = 0.2126 * Color.red(px) + 0.7152 * Color.green(px) + 0.0722 * Color.blue(px)
        sum += lum
        if (lum < minLum) minLum = lum
        if (lum > maxLum) maxLum = lum
        count++
      }
    }
    if (count == 0) return FrameLumaStats(0.0, 0.0, 0.0)
    return FrameLumaStats(
      mean = sum / count,
      max = maxLum,
      spread = maxLum - minLum,
    )
  }

  private fun decodeBounded(bytes: ByteArray, targetPx: Int): Bitmap? {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
    var sample = 1
    while (max(bounds.outWidth, bounds.outHeight) / sample / 2 >= targetPx) {
      sample *= 2
    }
    val options = BitmapFactory.Options().apply {
      inSampleSize = sample
      inPreferredConfig = Bitmap.Config.ARGB_8888
    }
    val decoded = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options) ?: return null
    return downscaleIfNeeded(decoded, targetPx)
  }

  private fun downscaleIfNeeded(source: Bitmap, targetPx: Int): Bitmap {
    val longest = max(source.width, source.height)
    if (longest <= targetPx) return source
    val scale = targetPx.toFloat() / longest.toFloat()
    val width = max(1, (source.width * scale).toInt())
    val height = max(1, (source.height * scale).toInt())
    val scaled = Bitmap.createScaledBitmap(source, width, height, true)
    if (scaled !== source) source.recycle()
    return scaled
  }

  private fun saveBitmap(target: File, bitmap: Bitmap, key: String, sidecar: File, palette: AmbientPalette?): String? {
    val temp = File(cacheDir, "${target.name}.tmp")
    return runCatching {
      cacheDir.mkdirs()
      FileOutputStream(temp).use { out -> check(bitmap.compress(Bitmap.CompressFormat.JPEG, 88, out)) }
      synchronized(cacheLock) {
        check(temp.renameTo(target))
        if (palette != null) writePalette(sidecar, palette)
        recordDisk(key)
        pruneDiskCache()
      }
      Uri.fromFile(target).toString()
    }.getOrNull().also { temp.delete() }
  }

  // Called under cacheLock. Scan once, then account for writes and hits directly.
  private fun indexDisk() {
    if (diskIndexed) return
    diskIndexed = true
    val files = cacheDir.listFiles() ?: return
    files.filter { it.extension == "jpg" }.sortedBy { it.lastModified() }
      .forEach { recordDisk(it.nameWithoutExtension) }
    files.filter { it.extension == "tmp" || it.extension == "pal" && it.nameWithoutExtension !in disk }
      .forEach { it.delete() }
    pruneDiskCache()
  }

  private fun recordDisk(key: String) {
    val bytes = File(cacheDir, "$key.jpg").length() + File(cacheDir, "$key.pal").length()
    diskBytes += bytes - (disk.remove(key) ?: 0L)
    disk[key] = bytes
  }

  private fun removeDisk(key: String): Boolean {
    val image = File(cacheDir, "$key.jpg")
    if (image.exists() && !image.delete()) return false
    File(cacheDir, "$key.pal").delete()
    diskBytes -= disk.remove(key) ?: 0L
    memoryCache.remove(key)
    return true
  }

  private fun pruneDiskCache() {
    if (disk.size <= MAX_DISK_FILES && diskBytes <= MAX_DISK_BYTES) return
    for (key in disk.keys.toList()) {
      if (disk.size <= MAX_DISK_FILES * 7 / 8 && diskBytes <= MAX_DISK_BYTES * 7 / 8) break
      removeDisk(key)
    }
  }

  private fun computePaletteFromFile(file: File): AmbientPalette? {
    val options = BitmapFactory.Options().apply { inSampleSize = 4 }
    val bitmap = runCatching { BitmapFactory.decodeFile(file.absolutePath, options) }.getOrNull() ?: return null
    return try {
      extractAmbientPalette(bitmap)
    } finally {
      bitmap.recycle()
    }
  }

  private fun readPalette(file: File): AmbientPalette? {
    if (!file.exists() || file.length() > 64) return null
    val parts = runCatching { file.readText().trim().split(',') }.getOrNull() ?: return null
    if (parts.size != 4 || parts.take(3).any { it.length != 7 || !it.startsWith("#") || it.drop(1).toIntOrNull(16) == null }) return null
    return AmbientPalette(parts[0], parts[1], parts[2], parts[3] == "1")
  }

  private fun writePalette(file: File, palette: AmbientPalette) {
    runCatching {
      file.writeText("${palette.primary},${palette.secondary},${palette.accent},${if (palette.isNeutral) "1" else "0"}")
    }
  }

  private companion object {
    const val MAX_DISK_FILES = 1536
    const val MAX_DISK_BYTES = 64L * 1024L * 1024L
  }
}

internal fun extractAmbientPalette(bitmap: Bitmap): AmbientPalette {
  val sample = Bitmap.createScaledBitmap(bitmap, 28, 28, true)
  val pixels = IntArray(sample.width * sample.height)
  sample.getPixels(pixels, 0, sample.width, 0, 0, sample.width, sample.height)
  if (sample !== bitmap) sample.recycle()

  val bins = 24
  val weights = FloatArray(bins)
  val sumR = FloatArray(bins)
  val sumG = FloatArray(bins)
  val sumB = FloatArray(bins)
  var totalR = 0f
  var totalG = 0f
  var totalB = 0f
  var totalCount = 0f
  val hsv = FloatArray(3)

  for (pixel in pixels) {
    val r = Color.red(pixel)
    val g = Color.green(pixel)
    val b = Color.blue(pixel)
    totalR += r
    totalG += g
    totalB += b
    totalCount += 1f
    Color.RGBToHSV(r, g, b, hsv)
    val sat = hsv[1]
    val value = hsv[2]
    if (sat < 0.14f || value < 0.12f || value > 0.96f) continue
    val bin = ((hsv[0] / 360f) * bins).toInt().coerceIn(0, bins - 1)
    val vibrancy = (0.35f + sat * 1.15f) * (1f - abs(value - 0.56f) * 0.75f)
    weights[bin] += vibrancy
    sumR[bin] += r * vibrancy
    sumG[bin] += g * vibrancy
    sumB[bin] += b * vibrancy
  }

  val ranked = (0 until bins).filter { weights[it] > 0f }.sortedByDescending { weights[it] }
  if (ranked.isEmpty() || weights[ranked.first()] < 4.5f) {
    val avg = if (totalCount > 0f) Color.rgb(
      (totalR / totalCount).toInt().coerceIn(0, 255),
      (totalG / totalCount).toInt().coerceIn(0, 255),
      (totalB / totalCount).toInt().coerceIn(0, 255),
    ) else 0xFF3A4B63.toInt()
    val hex = toHex(avg)
    return AmbientPalette(hex, hex, hex, isNeutral = true)
  }

  val primaryBin = ranked.first()
  val primaryColor = binColor(primaryBin, weights, sumR, sumG, sumB)
  val secondaryBin = ranked.drop(1).firstOrNull { circularDistance(it, primaryBin, bins) >= 3 }
    ?: ranked.getOrNull(1)
    ?: primaryBin
  val secondaryColor = binColor(secondaryBin, weights, sumR, sumG, sumB)

  // Accent picks a vibrant representative from top bins
  val accentColor = boostAccent(primaryColor)
  return AmbientPalette(
    primary = toHex(primaryColor),
    secondary = toHex(secondaryColor),
    accent = toHex(accentColor),
    isNeutral = false,
  )
}

private fun binColor(bin: Int, weights: FloatArray, r: FloatArray, g: FloatArray, b: FloatArray): Int {
  val w = weights[bin].coerceAtLeast(0.001f)
  return Color.rgb(
    (r[bin] / w).toInt().coerceIn(0, 255),
    (g[bin] / w).toInt().coerceIn(0, 255),
    (b[bin] / w).toInt().coerceIn(0, 255),
  )
}

private fun boostAccent(color: Int): Int {
  val hsv = FloatArray(3)
  Color.colorToHSV(color, hsv)
  hsv[1] = hsv[1].coerceIn(0.32f, 0.72f)
  hsv[2] = hsv[2].coerceIn(0.55f, 0.88f)
  return Color.HSVToColor(hsv)
}

private fun circularDistance(a: Int, b: Int, mod: Int): Int {
  val diff = abs(a - b)
  return min(diff, mod - diff)
}

private fun toHex(color: Int): String = "#%06X".format(color and 0xFFFFFF)
