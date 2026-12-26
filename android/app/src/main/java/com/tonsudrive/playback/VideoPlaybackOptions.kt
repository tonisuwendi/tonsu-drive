package com.tonsudrive.playback

import android.os.Bundle
import androidx.media3.common.C
import androidx.media3.common.Format
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.Tracks
import java.util.Locale

internal data class VideoTrackChoice(val id: String, val group: Tracks.Group, val index: Int) {
  val format: Format get() = group.getTrackFormat(index)
  val selected: Boolean get() = group.isTrackSelected(index)
  fun override() = TrackSelectionOverride(group.mediaTrackGroup, index)
}

internal fun videoTrackChoices(tracks: Tracks, type: Int): List<VideoTrackChoice> =
  tracks.groups.flatMapIndexed { groupIndex, group ->
    if (group.type != type) emptyList()
    else (0 until group.length).filter { group.isTrackSupported(it) }.map { trackIndex ->
      VideoTrackChoice("$groupIndex:$trackIndex", group, trackIndex)
    }
  }

internal data class VideoTrackSelection<T>(val choice: T?)

internal fun <T> resolveVideoTrack(
  candidates: List<T>,
  type: Int,
  id: String?,
  requestedVersion: Int,
  activeVersion: Int,
  trackId: (T) -> String,
): VideoTrackSelection<T>? {
  if (requestedVersion != activeVersion) return null
  if (id == null && type == C.TRACK_TYPE_TEXT) return VideoTrackSelection(null)
  return candidates.firstOrNull { trackId(it) == id }?.let(::VideoTrackSelection)
}

internal fun VideoTrackChoice.summary() = Bundle().apply {
  val format = format
  putString("id", id)
  putBoolean("selected", selected)
  putString("label", format.label?.trim()?.takeIf(String::isNotBlank))
  putString("language", format.language?.trim()?.takeUnless { it.isBlank() || it.equals("und", ignoreCase = true) }?.let {
    Locale.forLanguageTag(it.replace('_', '-')).displayLanguage.takeIf(String::isNotBlank) ?: it
  })
  putString("codec", format.codecs ?: format.sampleMimeType)
}

internal fun Format.videoDetails() = Bundle().apply {
  putString("videoCodec", codecs ?: sampleMimeType)
  putString("container", containerMimeType)
  if (frameRate.isFinite() && frameRate > 0f) putDouble("frameRate", frameRate.toDouble())
}

internal fun Tracks.selectedVideoFormat(): Format? {
  for (group in groups) {
    if (group.type != C.TRACK_TYPE_VIDEO) continue
    for (index in 0 until group.length) if (group.isTrackSelected(index)) return group.getTrackFormat(index)
  }
  return null
}
