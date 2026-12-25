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
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest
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

internal class MediaArtwork(private val context: Context) {
  private val cacheDir = File(context.cacheDir, "tonsu-artwork")
  private val memoryCache = LruCache<String, ArtworkResult>(160)
  private val cacheLock = Any()

  fun resolve(entry: CatalogEntry, maxSize: Int, includePalette: Boolean): ArtworkResult {
    val bucket = if (maxSize <= 180) 160 else 512
    val key = cacheKey(entry, bucket)
    synchronized(cacheLock) {
      val cached = memoryCache.get(key)
      if (cached != null) {
        val fileStillExists = cached.uri == null || File(Uri.parse(cached.uri).path.orEmpty()).exists()
        if (fileStillExists && (!includePalette || cached.uri == null || cached.palette != null)) {
          return cached
        }
      }
    }

    val imageFile = File(cacheDir, "$key.jpg")
    val paletteFile = File(cacheDir, "$key.pal")

    if (imageFile.exists() && imageFile.length() > 0) {
      imageFile.setLastModified(System.currentTimeMillis())
      val uri = Uri.fromFile(imageFile).toString()
      val palette = if (includePalette) {
        readPalette(paletteFile) ?: computePaletteFromFile(imageFile)?.also { writePalette(paletteFile, it) }
      } else null
      val result = ArtworkResult(uri, palette)
      synchronized(cacheLock) { memoryCache.put(key, result) }
      return result
    }

    val bitmap = extractBitmap(entry.media, bucket)
    if (bitmap == null) {
      val empty = ArtworkResult(null, null)
      synchronized(cacheLock) { memoryCache.put(key, empty) }
      return empty
    }

    return try {
      val palette = if (includePalette) extractAmbientPalette(bitmap) else null
      val savedUri = saveBitmap(imageFile, bitmap)
      if (savedUri != null && palette != null) writePalette(paletteFile, palette)
      val result = ArtworkResult(savedUri, if (savedUri != null) palette else null)
      synchronized(cacheLock) { memoryCache.put(key, result) }
      result
    } finally {
      bitmap.recycle()
    }
  }

  private fun extractBitmap(media: MediaEntry, targetPx: Int): Bitmap? {
    val uri = Uri.parse(media.uri)
    return if (media.kind == MediaKind.VIDEO) {
      loadProviderThumbnail(uri, targetPx) ?: extractVideoFrame(uri, targetPx)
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

  private fun extractVideoFrame(uri: Uri, targetPx: Int): Bitmap? {
    val retriever = MediaMetadataRetriever()
    return try {
      val descriptor = context.contentResolver.openAssetFileDescriptor(uri, "r") ?: return null
      descriptor.use {
        if (it.declaredLength >= 0) retriever.setDataSource(it.fileDescriptor, it.startOffset, it.declaredLength)
        else retriever.setDataSource(it.fileDescriptor)
      }
      val raw = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
        retriever.getScaledFrameAtTime(
          -1L,
          MediaMetadataRetriever.OPTION_CLOSEST_SYNC,
          targetPx,
          targetPx,
        )
      } else {
        retriever.getFrameAtTime(-1L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
      }
      raw?.let { downscaleIfNeeded(it, targetPx) }
    } catch (_: Exception) {
      null
    } finally {
      runCatching { retriever.release() }
    }
  }

  private fun decodeBounded(bytes: ByteArray, targetPx: Int): Bitmap? {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
    var sample = 1
    while (bounds.outWidth / (sample * 2) >= targetPx && bounds.outHeight / (sample * 2) >= targetPx) {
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

  private fun saveBitmap(target: File, bitmap: Bitmap): String? {
    return runCatching {
      synchronized(cacheLock) {
        if (!cacheDir.exists()) cacheDir.mkdirs()
      }
      val temp = File(cacheDir, "${target.name}.tmp")
      FileOutputStream(temp).use { out ->
        bitmap.compress(Bitmap.CompressFormat.JPEG, 86, out)
      }
      if (!temp.renameTo(target)) {
        temp.copyTo(target, overwrite = true)
        temp.delete()
      }
      pruneDiskCache()
      Uri.fromFile(target).toString()
    }.getOrNull()
  }

  private fun pruneDiskCache() {
    val files = cacheDir.listFiles { file -> file.extension == "jpg" } ?: return
    if (files.size <= MAX_DISK_FILES && files.sumOf { it.length() } <= MAX_DISK_BYTES) return
    val sorted = files.sortedBy { it.lastModified() }
    var totalBytes = sorted.sumOf { it.length() }
    var remaining = sorted.size
    for (file in sorted) {
      if (remaining <= MAX_DISK_FILES * 3 / 4 && totalBytes <= MAX_DISK_BYTES * 3 / 4) break
      totalBytes -= file.length()
      remaining--
      file.delete()
      File(cacheDir, "${file.nameWithoutExtension}.pal").delete()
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
    if (!file.exists()) return null
    val parts = runCatching { file.readText().trim().split(',') }.getOrNull() ?: return null
    if (parts.size != 4) return null
    return AmbientPalette(parts[0], parts[1], parts[2], parts[3] == "1")
  }

  private fun writePalette(file: File, palette: AmbientPalette) {
    runCatching {
      file.writeText("${palette.primary},${palette.secondary},${palette.accent},${if (palette.isNeutral) "1" else "0"}")
    }
  }

  private fun cacheKey(entry: CatalogEntry, bucket: Int): String {
    val raw = "${entry.source}|${entry.media.id}|${entry.media.modified ?: 0}|${entry.media.size ?: 0}|$bucket"
    val digest = MessageDigest.getInstance("SHA-256").digest(raw.toByteArray())
    return digest.take(16).joinToString("") { "%02x".format(it) }
  }

  private companion object {
    const val MAX_DISK_FILES = 240
    const val MAX_DISK_BYTES = 24L * 1024L * 1024L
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
