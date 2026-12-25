package com.tonsudrive.library

import android.Manifest.permission
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.CancellationSignal
import android.os.OperationCanceledException
import android.os.storage.StorageManager
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import android.provider.MediaStore
import java.util.Locale

internal class MediaSources(private val context: Context, private val catalog: MediaCatalog) {
  private val resolver get() = context.contentResolver
  private val storage get() = context.getSystemService(StorageManager::class.java)

  fun permissions(): MediaPermissions {
    fun granted(name: String) = context.checkSelfPermission(name) == PackageManager.PERMISSION_GRANTED
    if (Build.VERSION.SDK_INT < 33) {
      val legacy = if (granted(permission.READ_EXTERNAL_STORAGE)) Access.GRANTED else Access.DENIED
      return MediaPermissions(legacy, legacy)
    }
    val audio = if (granted(permission.READ_MEDIA_AUDIO)) Access.GRANTED else Access.DENIED
    val video = when {
      granted(permission.READ_MEDIA_VIDEO) -> Access.GRANTED
      Build.VERSION.SDK_INT >= 34 && granted(permission.READ_MEDIA_VISUAL_USER_SELECTED) -> Access.PARTIAL
      else -> Access.DENIED
    }
    return MediaPermissions(audio, video)
  }

  fun discover(cancel: CancellationSignal? = null, onlyTree: String? = null, treeIds: Set<String>? = onlyTree?.let(::setOf)): List<MediaSource> {
    val volumes = storage.storageVolumes
    val mounted = if (Build.VERSION.SDK_INT >= 29) MediaStore.getExternalVolumeNames(context)
      else setOf(LEGACY_VOLUME)
    val permissions = permissions()
    val access = when {
      permissions.audio == Access.GRANTED && permissions.video == Access.GRANTED -> Access.GRANTED
      permissions.audio == Access.DENIED && permissions.video == Access.DENIED -> Access.DENIED
      else -> Access.PARTIAL
    }
    val saved = catalog.savedSources()
    val detected = LinkedHashMap<String, MediaSource>()
    for (volume in volumes) {
      val name = when {
        Build.VERSION.SDK_INT >= 30 && volume.mediaStoreVolumeName != null -> volume.mediaStoreVolumeName
        Build.VERSION.SDK_INT >= 29 && volume.isPrimary -> MediaStore.VOLUME_EXTERNAL_PRIMARY
        Build.VERSION.SDK_INT >= 29 -> volume.uuid?.lowercase(Locale.ROOT)
        volume.isPrimary -> LEGACY_VOLUME
        else -> null
      }
      val online = volume.state == Environment.MEDIA_MOUNTED || volume.state == Environment.MEDIA_MOUNTED_READ_ONLY
      val id = when {
        name != null -> libraryId("volume", name)
        volume.uuid != null -> libraryId("unindexed", volume.uuid!!)
        else -> libraryId("unindexed", volume.getDescription(context))
      }
      val indexed = name != null && name in mounted
      detected[id] = MediaSource(id, volume.getDescription(context),
        if (volume.isPrimary) "primary" else if (volume.isRemovable) "removable" else "shared",
        if (indexed || name != null) "mediaStore" else "unsupported",
        when {
          !online -> Availability.OFFLINE
          !indexed -> Availability.UNAVAILABLE
          else -> Availability.AVAILABLE
        }, if (indexed) access else Access.UNSUPPORTED, volume = name, lastScan = saved[id]?.lastScan)
    }
    for (name in mounted) {
      val id = libraryId("volume", name)
      if (id !in detected) {
        val primary = name == "external_primary" || name == LEGACY_VOLUME
        detected[id] = MediaSource(id, if (primary) "Shared device media" else "Shared storage ($name)",
          if (primary) "primary" else "shared", "mediaStore", Availability.AVAILABLE, access,
          volume = name, lastScan = saved[id]?.lastScan)
      }
    }
    val grants = resolver.persistedUriPermissions.filter { it.isReadPermission }.map { it.uri }.toHashSet()
    for (source in saved.values) {
      if (source.tree == null) {
        detected.putIfAbsent(source.id, source.copy(availability = Availability.OFFLINE, access = access))
        continue
      }
      cancel?.throwIfCanceled()
      val tree = Uri.parse(source.tree)
      val documentId = DocumentsContract.getTreeDocumentId(tree)
      val volumeKey = documentId.substringBefore(':')
      val physical = tree.authority == EXTERNAL_DOCUMENTS && volumeKey != "primary" &&
        (volumeKey.matches(Regex("[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}")) ||
          saved.values.any { it.volume.equals(volumeKey, ignoreCase = true) } ||
          volumes.any { it.uuid.equals(volumeKey, ignoreCase = true) })
      val offline = physical && volumes.none {
        it.uuid.equals(volumeKey, ignoreCase = true) &&
          (it.state == Environment.MEDIA_MOUNTED || it.state == Environment.MEDIA_MOUNTED_READ_ONLY)
      } && mounted.none { it.equals(volumeKey, ignoreCase = true) }
      val status = when {
        tree !in grants -> Availability.UNAVAILABLE to Access.REVOKED
        treeIds != null && source.id !in treeIds -> Availability.UNAVAILABLE to Access.GRANTED
        else -> checkTree(tree, documentId, cancel).let {
          if (offline && it.first != Availability.AVAILABLE) Availability.OFFLINE to Access.GRANTED else it
        }
      }
      detected[source.id] = source.copy(availability = status.first, access = status.second)
    }
    return detected.values.toList()
  }

  private fun checkTree(tree: Uri, id: String, cancel: CancellationSignal?): Pair<Availability, Access> {
    return try {
      val document = DocumentsContract.buildDocumentUriUsingTree(tree, id)
      val online = resolver.query(document, arrayOf(Document.COLUMN_MIME_TYPE), null, null, null, cancel)
        ?.use { it.moveToFirst() && it.getString(0) == Document.MIME_TYPE_DIR } == true
      (if (online) Availability.AVAILABLE else Availability.OFFLINE) to Access.GRANTED
    } catch (error: OperationCanceledException) {
      throw error
    } catch (_: SecurityException) {
      Availability.UNAVAILABLE to Access.REVOKED
    } catch (_: IllegalArgumentException) {
      Availability.UNAVAILABLE to Access.UNSUPPORTED
    } catch (_: RuntimeException) {
      Availability.OFFLINE to Access.GRANTED
    }
  }

  fun authorize(tree: Uri): MediaSource {
    require(tree.scheme == "content" && DocumentsContract.isTreeUri(tree))
    val id = DocumentsContract.getTreeDocumentId(tree)
    val sourceId = libraryId("tree", requireNotNull(tree.authority), id)
    val hadGrant = resolver.persistedUriPermissions.any { it.uri == tree && it.isReadPermission }
    resolver.takePersistableUriPermission(tree, Intent.FLAG_GRANT_READ_URI_PERMISSION)
    try {
      val document = DocumentsContract.buildDocumentUriUsingTree(tree, id)
      val name = resolver.query(document, arrayOf(Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE),
        null, null, null)?.use {
        if (it.moveToFirst() && it.getString(1) == Document.MIME_TYPE_DIR) it.getString(0) else null
      } ?: error("The selected folder is unavailable.")
      val previous = catalog.savedSources()[sourceId]
      val source = MediaSource(sourceId, name, "folder", "saf",
        Availability.AVAILABLE, Access.GRANTED, tree.toString(), lastScan = previous?.lastScan)
      catalog.saveSource(source)
      if (previous?.tree != null && previous.tree != source.tree) releaseGrant(previous.tree)
      return source
    } catch (error: Exception) {
      if (!hadGrant) releaseGrant(tree.toString())
      throw error
    }
  }

  fun remove(id: String) {
    val tree = catalog.savedSources()[id]?.tree ?: return
    catalog.removeSource(id)
    releaseGrant(tree)
  }

  private fun releaseGrant(tree: String) {
    try {
      resolver.releasePersistableUriPermission(Uri.parse(tree), Intent.FLAG_GRANT_READ_URI_PERMISSION)
    } catch (_: SecurityException) {
      // Revoked or provider removed.
    }
  }
}
