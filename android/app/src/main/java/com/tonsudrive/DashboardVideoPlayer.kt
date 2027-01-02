package com.tonsudrive

import android.content.Context
import android.net.Uri
import androidx.annotation.RawRes
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.trackselection.DefaultTrackSelector

@UnstableApi
internal fun dashboardVideoPlayer(context: Context, wakeStartup: Boolean = false): ExoPlayer {
  val tracks = DefaultTrackSelector(context).apply {
    parameters = buildUponParameters()
      .setTrackTypeDisabled(C.TRACK_TYPE_AUDIO, true)
      .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true)
      .build()
  }
  // Only the packaged wake clip starts with a smaller buffer.
  val initialBufferMs = if (wakeStartup) 100 else 250
  val buffers = DefaultLoadControl.Builder()
    .setBufferDurationsMs(1_500, 3_000, initialBufferMs, 500)
    .setTargetBufferBytes(4 * 1024 * 1024)
    .setPrioritizeTimeOverSizeThresholds(false)
    .build()
  return ExoPlayer.Builder(context)
    .setTrackSelector(tracks)
    .setLoadControl(buffers)
    .setAudioAttributes(AudioAttributes.DEFAULT, /* handleAudioFocus = */ false)
    .setHandleAudioBecomingNoisy(false)
    .build()
    .apply { volume = 0f }
}

internal fun rawVideo(context: Context, @RawRes resource: Int): MediaItem =
  MediaItem.fromUri(Uri.parse("android.resource://${context.packageName}/$resource"))
