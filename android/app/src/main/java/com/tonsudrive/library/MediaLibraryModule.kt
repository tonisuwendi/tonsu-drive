package com.tonsudrive.library

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.os.OperationCanceledException
import android.os.SystemClock
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.TimeUnit

class MediaLibraryModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val repository = lazy { MediaLibrary(context) }
  private val library by repository
  private val artwork = lazy { MediaArtwork(context) }
  private val collections = lazy { CollectionsStore(context) }
  private val reader = Executors.newSingleThreadExecutor()
  private val writer = Executors.newSingleThreadExecutor()
  private val artworkWorker = Executors.newFixedThreadPool(2)
  private val lock = Any()
  private var scan: ActiveScan? = null
  private var picker: Promise? = null
  private var listeners = 0
  private var invalidated = false

  private data class ActiveScan(val source: String, val token: String, val cancel: CancellationSignal)

  private val storageEvents = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      if (intent.action != Intent.ACTION_MEDIA_MOUNTED) {
        val current = synchronized(lock) { scan }
        if (current != null) {
          // Resolver cancellation can cross a process boundary.
          runCatching { reader.execute { current.cancel.cancel() } }
        }
      }
      if (artwork.isInitialized()) runCatching { artworkWorker.execute { artwork.value.clearMissing() } }
      emit(event("storage"))
    }
  }

  private val pickerEvents = object : BaseActivityEventListener() {
    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
      if (requestCode != PICK_FOLDER) return
      val promise = synchronized(lock) { picker.also { picker = null } } ?: return
      if (resultCode != Activity.RESULT_OK) {
        promise.resolve(null)
        return
      }
      val uri = data?.data
      if (uri == null || data.flags and Intent.FLAG_GRANT_READ_URI_PERMISSION == 0) {
        promise.reject("folder_access", "Android did not grant read access to that folder.")
        return
      }
      submit(writer, promise, "folder_access", "Unable to keep access to this folder.") {
        library.authorize(uri).toMap()
      }
    }
  }

  override fun getName() = "TonsuMediaLibrary"

  internal fun performanceSnapshot() = Bundle().apply {
    putBoolean("scanning", synchronized(lock) { scan != null })
    val cache = artwork.value.diagnostics()
    for ((key, value) in cache) putDouble(key, value.toDouble())
  }

  @ReactMethod
  fun addListener(eventName: String) {
    if (eventName != EVENT) return
    synchronized(lock) {
      if (invalidated) return
      if (listeners == 0) {
        val filter = IntentFilter().apply {
          addAction(Intent.ACTION_MEDIA_MOUNTED)
          addAction(Intent.ACTION_MEDIA_EJECT)
          addAction(Intent.ACTION_MEDIA_UNMOUNTED)
          addAction(Intent.ACTION_MEDIA_REMOVED)
          addAction(Intent.ACTION_MEDIA_BAD_REMOVAL)
          addDataScheme("file")
        }
        if (Build.VERSION.SDK_INT >= 33) context.registerReceiver(storageEvents, filter, Context.RECEIVER_EXPORTED)
        else context.registerReceiver(storageEvents, filter)
      }
      listeners++
    }
  }

  @ReactMethod
  fun removeListeners(count: Int) {
    synchronized(lock) {
      if (listeners == 0) return
      listeners = (listeners - count).coerceAtLeast(0)
      if (listeners == 0) context.unregisterReceiver(storageEvents)
    }
  }

  @ReactMethod
  fun getSources(promise: Promise) = submit(reader, promise) {
    sourceSnapshot(library.sources(), library.permissions())
  }

  @ReactMethod
  fun getSnapshot(promise: Promise) = submit(reader, promise) {
    val sources = library.sources()
    val permissions = library.permissions()
    val (audio, video) = library.counts(sources, permissions)
    sourceSnapshot(sources, permissions).apply {
      putMap("counts", Arguments.createMap().apply {
        putInt("audio", audio)
        putInt("video", video)
      })
    }
  }

  private fun sourceSnapshot(sources: List<MediaSource>, permissions: MediaPermissions) =
    Arguments.createMap().apply {
      putArray("sources", arrayOfMaps(sources.map { it.toMap() }))
      putString("audioPermission", permissions.audio.value)
      putString("videoPermission", permissions.video.value)
    }

  @ReactMethod
  fun getCounts(promise: Promise) = submit(reader, promise) {
    val (audio, video) = library.counts()
    Arguments.createMap().apply {
      putInt("audio", audio)
      putInt("video", video)
    }
  }

  @ReactMethod
  fun getFolders(source: String, parent: String, offset: Int, limit: Int, promise: Promise) = submit(reader, promise) {
    arrayOfMaps(library.folders(source, parent, offset.coerceAtLeast(0), limit.coerceIn(1, MAX_PAGE)).map {
      Arguments.createMap().apply {
        putString("id", it.id)
        putString("parent", it.parent)
        putString("name", it.name)
        if (it.videoCount != null) putInt("videoCount", it.videoCount)
      }
    })
  }

  @ReactMethod
  fun getMedia(options: ReadableMap, promise: Promise) = submit(reader, promise) {
    val query = LibraryQuery(
      options.optionalString("source"), options.optionalString("folder"),
      MediaKind.entries.firstOrNull { it.value == options.optionalString("kind") },
      options.optionalString("search").orEmpty().take(256), options.optionalString("sort").orEmpty(),
      options.getInt("offset").coerceAtLeast(0), options.getInt("limit").coerceIn(1, MAX_PAGE),
      includeSubfolders = options.optionalBoolean("includeSubfolders"),
    )
    arrayOfMaps(library.page(query).map { it.toMap() })
  }

  @ReactMethod
  fun getEntry(id: String, source: String?, promise: Promise) = submit(reader, promise) {
    library.page(LibraryQuery(source, null, null, "", "name", 0, 1, id)).firstOrNull()?.toMap()
  }

  @ReactMethod
  fun readCollections(promise: Promise) = submit(writer, promise, "collections_read", "Unable to load saved collections.") {
    collections.value.read()
  }

  @ReactMethod
  fun writeCollections(payload: String, promise: Promise) = submit(writer, promise, "collections_write", "Unable to save collections.") {
    collections.value.write(payload)
    null
  }

  @ReactMethod
  fun resolveEntries(refs: com.facebook.react.bridge.ReadableArray, promise: Promise) = submit(reader, promise) {
    val requests = linkedMapOf<String, MutableSet<String>>()
    val pairs = mutableListOf<Pair<String, String>>()
    val limit = minOf(refs.size(), 2000)
    for (i in 0 until limit) {
      val item = refs.getMap(i) ?: continue
      val mediaId = item.optionalString("mediaId") ?: continue
      val sourceId = item.optionalString("sourceId") ?: continue
      pairs += mediaId to sourceId
      requests.getOrPut(sourceId) { linkedSetOf() }.add(mediaId)
    }
    val resolvedBySource = if (requests.isNotEmpty()) library.playbackEntries(requests) else emptyMap()
    arrayOfMaps(pairs.map { (mediaId, sourceId) ->
      val bucket = resolvedBySource[sourceId]
      val entry = bucket?.entries?.get(mediaId)
      val status = when {
        entry != null -> "available"
        bucket == null || bucket.source.availability == Availability.OFFLINE -> "offline"
        !bucket.source.readable -> "offline"
        else -> "missing"
      }
      Arguments.createMap().apply {
        putString("mediaId", mediaId)
        putString("sourceId", sourceId)
        putString("status", status)
        if (entry != null) putMap("entry", entry.toMap()) else putNull("entry")
      }
    })
  }

  @ReactMethod
  fun resolveArtwork(
    id: String,
    source: String?,
    maxSize: Int,
    includePalette: Boolean,
    promise: Promise,
  ) = submit(artworkWorker, promise, "artwork_error", "Unable to load artwork.") {
    val entry = library.page(LibraryQuery(source, null, null, "", "name", 0, 1, id)).firstOrNull()
      ?: if (source != null) library.page(LibraryQuery(null, null, null, "", "name", 0, 1, id)).firstOrNull()
      else null
    val resolved = if (entry != null) {
      artwork.value.resolve(entry, maxSize.coerceIn(64, 640), includePalette)
    } else {
      ArtworkResult(null, null)
    }
    Arguments.createMap().apply {
      putString("uri", resolved.uri)
      val palette = resolved.palette
      if (palette != null) {
        putMap("palette", Arguments.createMap().apply {
          putString("primary", palette.primary)
          putString("secondary", palette.secondary)
          putString("accent", palette.accent)
          putBoolean("isNeutral", palette.isNeutral)
        })
      } else {
        putNull("palette")
      }
    }
  }

  @ReactMethod
  fun pickFolder(promise: Promise) {
    synchronized(lock) {
      if (picker != null || invalidated) {
        promise.reject("picker_busy", "A folder picker is already open.")
        return
      }
      picker = promise
    }
    UiThreadUtil.runOnUiThread {
      if (synchronized(lock) { picker !== promise }) return@runOnUiThread
      val activity = reactApplicationContext.currentActivity
      if (activity == null) {
        finishPicker(promise, "Open Tonsu Drive before choosing a folder.")
        return@runOnUiThread
      }
      val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(
        Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION,
      )
      try {
        activity.startActivityForResult(intent, PICK_FOLDER)
      } catch (_: ActivityNotFoundException) {
        finishPicker(promise, "This Android device has no system folder picker.")
      } catch (_: SecurityException) {
        finishPicker(promise, "Android blocked the system folder picker.")
      }
    }
  }

  @ReactMethod
  fun removeSource(source: String, promise: Promise) {
    cancelSource(source)
    submit(writer, promise) {
      library.remove(source)
      emit(event("catalog"))
      null
    }
  }

  @ReactMethod
  fun scanSource(source: String, token: String, promise: Promise) {
    val active = ActiveScan(source, token, CancellationSignal())
    synchronized(lock) {
      if (scan != null || invalidated) {
        promise.reject("scan_busy", "A source is already being scanned.")
        return
      }
      scan = active
    }
    submit(writer, promise, "scan_failed", "Unable to scan this source. Check its storage and access, then retry.") {
      val started = SystemClock.elapsedRealtime()
      try {
        val stats = library.scan(source, active.cancel) { progress ->
          emit(event("progress").apply {
            putString("token", token)
            putMap("stats", progress.toMap())
          })
        }
        if (artwork.isInitialized()) artwork.value.clearMissing()
        emit(event("catalog"))
        stats.toMap().apply {
          putString("status", "complete")
          putNumber("elapsedMs", SystemClock.elapsedRealtime() - started)
        }
      } catch (error: RuntimeException) {
        if (error !is OperationCanceledException && !active.cancel.isCanceled) throw error
        Arguments.createMap().apply { putString("status", "cancelled") }
      } finally {
        synchronized(lock) { if (scan === active) scan = null }
      }
    }
  }

  @ReactMethod
  fun cancelScan(token: String) {
    val current = synchronized(lock) { scan?.takeIf { it.token == token } }
    current?.cancel?.cancel()
  }

  private fun cancelSource(source: String) {
    val current = synchronized(lock) { scan?.takeIf { it.source == source } }
    current?.cancel?.cancel()
  }

  override fun initialize() {
    super.initialize()
    context.addActivityEventListener(pickerEvents)
  }

  override fun invalidate() {
    context.removeActivityEventListener(pickerEvents)
    val current = synchronized(lock) {
      invalidated = true
      if (listeners > 0) context.unregisterReceiver(storageEvents)
      listeners = 0
      picker = null
      scan
    }
    current?.cancel?.cancel()
    // Queue cleanup behind in-flight work on executors.
    artworkWorker.shutdown()
    runCatching {
      writer.execute {
        // Finish provider requests before the shared catalog closes.
        artworkWorker.awaitTermination(Long.MAX_VALUE, TimeUnit.NANOSECONDS)
        runCatching { reader.execute { if (repository.isInitialized()) library.close() } }
        reader.shutdown()
      }
    }
    writer.shutdown()
    super.invalidate()
  }

  private fun finishPicker(promise: Promise, message: String) {
    synchronized(lock) { if (picker === promise) picker = null }
    promise.reject("folder_picker", message)
  }

  private fun submit(
    executor: java.util.concurrent.ExecutorService,
    promise: Promise,
    code: String = "library_error",
    message: String = "Unable to access the media library. Try refreshing storage.",
    action: () -> Any?,
  ) {
    try {
      executor.execute {
        try {
          promise.resolve(action())
        } catch (error: Exception) {
          promise.reject(code, message, error)
        }
      }
    } catch (_: RejectedExecutionException) {
      promise.reject(code, message)
    }
  }

  private fun emit(data: WritableMap) {
    if (context.hasActiveReactInstance()) {
      context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit(EVENT, data)
    }
  }

  private companion object {
    const val PICK_FOLDER = 26322
    const val MAX_PAGE = 100
    const val EVENT = "TonsuMediaLibraryChanged"
  }
}

private fun event(type: String) = Arguments.createMap().apply { putString("type", type) }
private fun arrayOfMaps(values: List<WritableMap>) = Arguments.createArray().apply { values.forEach(::pushMap) }
private fun ReadableMap.optionalString(key: String) = if (hasKey(key)) getString(key) else null
private fun ReadableMap.optionalBoolean(key: String) = hasKey(key) && !isNull(key) && getBoolean(key)
private fun WritableMap.putNumber(key: String, value: Long?) {
  if (value == null) putNull(key) else putDouble(key, value.toDouble())
}
private fun WritableMap.putFlag(key: String, value: Boolean?) {
  if (value == null) putNull(key) else putBoolean(key, value)
}

private fun MediaSource.toMap() = Arguments.createMap().apply {
  putString("id", id)
  putString("name", name)
  putString("storageType", type)
  putString("strategy", strategy)
  putString("availability", availability.value)
  putString("access", access.value)
  putString("rootUri", tree)
  putNumber("lastScan", lastScan)
}

private fun ScanStats.toMap() = Arguments.createMap().apply {
  putInt("audio", audio)
  putInt("video", video)
  putInt("folders", folders)
  putInt("skippedFolders", skippedFolders)
}

private fun CatalogEntry.toMap() = Arguments.createMap().apply {
  putString("id", media.id)
  putString("sourceId", source)
  putString("uri", media.uri)
  putString("filename", media.filename)
  putString("kind", media.kind.value)
  putString("mime", media.mime)
  putString("folderId", media.folder)
  putNumber("size", media.size)
  putNumber("modified", media.modified)
  putString("title", media.metadata.title)
  putString("artist", media.metadata.artist)
  putString("album", media.metadata.album)
  putNumber("duration", media.metadata.duration)
  putFlag("artwork", media.metadata.artwork)
  putFlag("hasAudio", media.metadata.hasAudio)
  if (media.metadata.width != null) putInt("width", media.metadata.width) else putNull("width")
  if (media.metadata.height != null) putInt("height", media.metadata.height) else putNull("height")
}
