package com.tonsudrive.playback

import android.content.Context
import android.content.SharedPreferences
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.Surface
import androidx.media3.common.C
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.VideoSize
import androidx.media3.common.Tracks
import androidx.media3.common.MediaItem
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlaybackException
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.ShuffleOrder
import com.tonsudrive.BuildConfig
import com.tonsudrive.library.resolveEffectiveArtist
import com.tonsudrive.library.resolveEffectiveTitle
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.Executors

private val uriScheme = Regex("^[A-Za-z][A-Za-z0-9+.-]*:")

/** Service-owned transport. Player and queue mutations run on the player application looper. */
@UnstableApi
internal class PlaybackEngine(
  context: Context,
  private val player: ExoPlayer,
  private val changed: () -> Unit,
) : Player.Listener, VideoSurfaceRegistry.Listener {
  private val main = Handler(Looper.getMainLooper())
  private val worker = Executors.newSingleThreadExecutor()
  private val resolver = PlaybackResolver(context)
  private val store = PlaybackStore(context)
  private val preferences = context.getSharedPreferences("launcher", Context.MODE_PRIVATE)
  private var backgroundPlayback = readBackgroundPlayback()
  private var confirmedAudioEntryId: String? = null
  private val preferenceListener = SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
    if (key == "preferences.v1" || key == null) {
      val enabled = readBackgroundPlayback()
      if (enabled != backgroundPlayback && !closed) {
        backgroundPlayback = enabled
        if (!enabled && effectiveMode() == PlaybackMode.VIDEO && !VideoSurfaceRegistry.isSurfaceReady) {
          pause()
        } else stateChanged()
      }
    }
  }
  private val queue = mutableListOf<ResolvedItem>()
  private var shuffle: ShuffleOrder = ShuffleOrder.DefaultShuffleOrder(0)
  private var requestedMode: PlaybackMode = PlaybackMode.AUDIO_ONLY
  private var attachedSurface: Surface? = null
  private var pendingTrackReevaluation = false
  private var pendingVideoResumeOnSurface = false
  private var videoSpeed = 1f
  private var itemGeneration = 0L
  private var surfaceGeneration = 0L
  private var detachedVideoEntryId: String? = null
  private var reopenedVideoEntryId: String? = null
  private data class VideoSeek(val entryId: String, val targetMs: Long)
  private var videoSeek: VideoSeek? = null
  private var optionEntryId: String? = null
  private var subtitlesEnabled = false
  private var detailsTracks: Tracks? = null
  private var detailsEntryId: String? = null
  private var detailsVersion = 0
  private var details: Bundle? = null
  private var videoWidth = 0
  private var videoHeight = 0
  private var loading = true
  private var restoring = true
  private var closed = false
  private var operation = 0L
  private var queueEdit = 0L
  private var editing = false
  private var verifying = false
  private var verifyAgain = false
  private var error: PlaybackFailure? = null
  private var stopped = false
  private var restoredAt: Long? = null
  private var restoredPlayIntent = false
  private var replayOnResume = false
  private var lastActivityElapsedMs = 0L
  private var wasPlaying = false
  private var revision = 0
  private var lastCheckpoint: PlaybackCheckpoint? = null
  private val recovery = PlaybackRecovery()
  private val playIntent get() = recovery.pending?.play ?: player.playWhenReady
  private var exhausted = false
  private data class SkipNotice(val id: String, val title: String?, val code: String, val count: Int = 1)
  private var skipNotice: SkipNotice? = null
  private var playingFromPosition = 0L
  private val current get() = queue.getOrNull(player.currentMediaItemIndex)?.takeIf {
    it.ref.id == player.currentMediaItem?.mediaId
  }
  private var checkpointTick = 0
  private val pendingReplies = mutableListOf<Pair<String, () -> Unit>>()
  private val checkpoint = object : Runnable {
    override fun run() {
      if (!player.isPlaying || closed) return
      if (recovery.hasFailures && wasPlaying && player.currentPosition - playingFromPosition >= 1_000) {
        recovery.reset()
      }
      persist()
      if (++checkpointTick % 2 == 0) verifyActive()
      main.postDelayed(this, 5_000)
    }
  }

  init {
    preferences.registerOnSharedPreferenceChangeListener(preferenceListener)
    player.addListener(this)
    VideoSurfaceRegistry.bindEngine(this)
    val generation = operation
    store.load { saved ->
      main.post {
        if (closed || operation != generation) return@post
        if (saved == null || saved.queue.isEmpty()) {
          loading = false
          restoring = false
          stateChanged()
        } else restore(saved)
      }
    }
  }

  private fun readBackgroundPlayback(): Boolean = runCatching {
    val saved = preferences.getString("preferences.v1", null) ?: return true
    (JSONObject(saved).opt("videoBackgroundPlayback") as? Boolean) ?: true
  }.getOrDefault(true)

  private fun canPlayVideoInBackground(): Boolean = backgroundPlayback &&
    current?.let { it.ref.id == confirmedAudioEntryId && it.failure == null } == true

  private fun canPrepareHiddenVideo(): Boolean = backgroundPlayback &&
    (canPlayVideoInBackground() || current?.media?.metadata?.hasAudio != false)

  private fun currentHasVideoHint(): Boolean? {
    val tracks = player.currentTracks
    val ready = player.playbackState == Player.STATE_READY
    return when {
      tracks.containsType(C.TRACK_TYPE_VIDEO) -> true
      ready && tracks.groups.isNotEmpty() -> false
      else -> null
    }
  }

  private fun currentHasAudioHint(): Boolean? {
    val tracks = player.currentTracks
    val ready = player.playbackState == Player.STATE_READY
    return when {
      tracks.containsType(C.TRACK_TYPE_AUDIO) -> true
      ready && tracks.groups.isNotEmpty() -> false
      else -> null
    }
  }

  private fun effectiveMode(): PlaybackMode =
    effectivePresentationMode(requestedMode, current?.media?.kind?.value, currentHasVideoHint())

  private fun applyTrackAndSurfacePolicy() {
    val effective = effectiveMode()
    val speed = scopedPlaybackSpeed(effective, videoSpeed)
    if (player.playbackParameters.speed != speed) player.setPlaybackSpeed(speed)
    val surface = VideoSurfaceRegistry.currentSurface
    val enableVideo = shouldEnableVideoTrack(effective, surface != null) &&
      !stopped && error == null && recovery.pending == null

    if (enableVideo && surface != null) {
      if (attachedSurface !== surface) {
        player.setVideoSurface(surface)
        attachedSurface = surface
      }
    }

    val parameters = player.trackSelectionParameters
    val videoDisabled = !enableVideo
    val textDisabled = !enableVideo || !subtitlesEnabled
    val videoChanged = parameters.disabledTrackTypes.contains(C.TRACK_TYPE_VIDEO) != videoDisabled
    if (videoChanged) {
      val tracks = player.currentTracks
      if (tracks.groups.isEmpty() || tracks.containsType(C.TRACK_TYPE_VIDEO)) {
        pendingTrackReevaluation = true
      }
    }
    val next = parameters.buildUpon()
      .setTrackTypeDisabled(C.TRACK_TYPE_VIDEO, videoDisabled)
      .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, textDisabled)
    if (optionEntryId != player.currentMediaItem?.mediaId) {
      optionEntryId = player.currentMediaItem?.mediaId
      subtitlesEnabled = false
      next.clearOverridesOfType(C.TRACK_TYPE_AUDIO)
        .clearOverridesOfType(C.TRACK_TYPE_TEXT)
        .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true)
    }
    val selection = next.build()
    if (selection != parameters) player.trackSelectionParameters = selection
    if (!enableVideo && attachedSurface != null) {
      player.clearVideoSurface(attachedSurface)
      attachedSurface = null
    }
    if (selection.disabledTrackTypes.contains(C.TRACK_TYPE_TEXT)) VideoSurfaceRegistry.publishCues(emptyList())
  }

  private fun visibleVideoEntry(): String? =
    current?.ref?.id?.takeIf {
      effectiveMode() == PlaybackMode.VIDEO && attachedSurface != null &&
        VideoSurfaceRegistry.isSurfaceReady && !stopped && error == null && recovery.pending == null &&
        player.playbackState != Player.STATE_IDLE
    }

  override fun videoSeekAnchor(): VideoSeekAnchor? {
    val entry = visibleVideoEntry() ?: return null
    if (loading || !player.isCurrentMediaItemSeekable ||
      player.playbackSuppressionReason != Player.PLAYBACK_SUPPRESSION_REASON_NONE) return null
    return VideoSeekAnchor.fromPlayback(
      entry, itemGeneration, player.currentPosition, player.duration, current?.media?.metadata?.duration,
    )
  }

  override fun commitVideoSeek(anchor: VideoSeekAnchor, position: Long): Boolean {
    val active = videoSeekAnchor()
    return active != null && anchor.matches(active) && seek(active.clamp(position))
  }

  private fun setVideoSpeed(args: Bundle): Boolean {
    val entryId = visibleVideoEntry() ?: return false
    val speed = args.getFloat("speed", 1f)
    if (loading || speed !in videoSpeeds || entryId != args.getString("entryId")) return false
    videoSpeed = speed
    applyTrackAndSurfacePolicy()
    stateChanged()
    return true
  }

  private fun selectVideoTrack(args: Bundle): Boolean {
    val entryId = visibleVideoEntry() ?: return false
    if (loading || args.getString("entryId") != entryId) return false
    val type = when (args.getString("type")) {
      "audio" -> C.TRACK_TYPE_AUDIO
      "text" -> C.TRACK_TYPE_TEXT
      else -> return false
    }
    val tracks = player.currentTracks
    if (videoDetails(entryId, tracks) == null) return false
    val selection = resolveVideoTrack(videoTrackChoices(tracks, type), type, args.getString("trackId"),
      args.getInt("version", -1), detailsVersion, VideoTrackChoice::id) ?: return false
    val selected = selection.choice
    if (selected?.selected == true || (selected == null && !subtitlesEnabled)) return true

    val parameters = player.trackSelectionParameters.buildUpon().clearOverridesOfType(type)
    if (selected != null) parameters.addOverride(selected.override())
    if (type == C.TRACK_TYPE_TEXT) {
      subtitlesEnabled = selected != null
      parameters.setTrackTypeDisabled(type, !subtitlesEnabled)
      VideoSurfaceRegistry.publishCues(emptyList())
    }
    player.trackSelectionParameters = parameters.build()
    return true
  }

  private fun videoDetails(entryId: String, tracks: Tracks): Bundle? {
    if (tracks.groups.isEmpty()) return null
    if (entryId != detailsEntryId || tracks != detailsTracks) {
      detailsEntryId = entryId
      detailsTracks = tracks
      detailsVersion++
      details = (tracks.selectedVideoFormat()?.videoDetails() ?: Bundle()).apply {
        putInt("version", detailsVersion)
        putParcelableArrayList("audio", ArrayList(videoTrackChoices(tracks, C.TRACK_TYPE_AUDIO).map { it.summary() }))
        putParcelableArrayList("text", ArrayList(videoTrackChoices(tracks, C.TRACK_TYPE_TEXT).map { it.summary() }))
      }
    }
    return details
  }

  private fun invalidateVideoGesture() {
    itemGeneration++
    VideoSurfaceRegistry.publishPresentation(visibleVideoEntry(), itemGeneration)
  }

  override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
    recovery.pending?.let { if (it.entryId != mediaItem?.mediaId) cancelRecovery() }
    publishVideoSize(VideoSize.UNKNOWN)
    invalidateVideoGesture()
    VideoSurfaceRegistry.publishCues(emptyList())
  }

  override fun onPlaybackSuppressionReasonChanged(playbackSuppressionReason: Int) {
    if (playbackSuppressionReason != Player.PLAYBACK_SUPPRESSION_REASON_NONE) {
      if (recovery.pending != null) pause()
      invalidateVideoGesture()
    }
  }

  override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) {
    if (!playWhenReady && (reason == Player.PLAY_WHEN_READY_CHANGE_REASON_AUDIO_FOCUS_LOSS ||
        reason == Player.PLAY_WHEN_READY_CHANGE_REASON_AUDIO_BECOMING_NOISY)) {
      cancelRecovery()
      invalidateVideoGesture()
    }
  }

  override fun onSurfaceAvailable(surface: Surface) {
    if (closed) return
    if (effectiveMode() == PlaybackMode.VIDEO && recovery.pending != null) pause()
    detachedVideoEntryId = null
    val video = effectiveMode() == PlaybackMode.VIDEO
    reopenedVideoEntryId = if (video) current?.ref?.id else null
    if (video && error == surfaceUnavailable) {
      // A new presentation can prepare the same item at the saved position.
      // Clear the old surface's error before emitting a surface-ready snapshot.
      error = null
    }
    applyTrackAndSurfacePolicy()
    if (video && !loading) {
      val active = current
      if (active != null && active.failure == null && error == null && !stopped) {
        if (player.playbackState == Player.STATE_IDLE) {
          player.prepare()
        }
        if (pendingVideoResumeOnSurface) {
          pendingVideoResumeOnSurface = false
          lastActivityElapsedMs = SystemClock.elapsedRealtime()
          player.play()
        }
      }
    }
    stateChanged()
  }

  override fun onSurfaceUnavailable(surface: Surface?, hostPaused: Boolean) {
    if (closed) return
    surfaceGeneration++
    videoSeek = null
    pendingVideoResumeOnSurface = false
    if (effectiveMode() == PlaybackMode.VIDEO) {
      if (recovery.pending != null) pause()
      if (attachedSurface != null) detachedVideoEntryId = current?.ref?.id
      // Disable video selection before detaching the output surface.
      if (!canPlayVideoInBackground()) player.pause()
      applyTrackAndSurfacePolicy()
      persist()
    }
    stateChanged()
  }

  private fun restore(saved: PlaybackCheckpoint) {
    val selected = saved.queue.firstOrNull { it.id == saved.currentId } ?: saved.queue.first()
    resolve(saved.queue, selected.id) { results ->
      restoring = false
      requestedMode = PlaybackMode.fromWire(saved.mode) ?: PlaybackMode.AUDIO_ONLY
      player.shuffleModeEnabled = saved.shuffle
      player.repeatMode = saved.repeat
      restoredAt = saved.updatedAt
      restoredPlayIntent = saved.playIntent
      replace(results, selected.id, saved.position.takeIf { selected.id == saved.currentId } ?: 0,
        saved.order, play = false, ended = saved.ended && selected.id == saved.currentId)
    }
  }

  fun command(args: Bundle): Bundle {
    val name = args.getString("action")
    return when (name) {
      "state" -> snapshot()
      "queue" -> queuePage(args.getInt("offset"), args.getBoolean("effective", false))
      else -> {
        val accepted = if (restoring && name !in setOf("replace", "clear")) false else when (name) {
          "replace", "append", "insert" -> queueCommand(name, args)
          "setMode" -> setMode(args.getString("mode"))
          "suspendVideo" -> suspendVideo()
          "setVideoSpeed" -> setVideoSpeed(args)
          "selectVideoTrack" -> selectVideoTrack(args)
          "play" -> play()
          "playVisibleVideo" -> playVisibleVideo(args)
          "pause" -> true.also { pause() }
          "toggle" -> if (togglePauses(playIntent, player.playbackState == Player.STATE_ENDED, loading)) {
            pause(); true
          } else play()
          "stop" -> true.also { stop() }
          "clear" -> true.also { clear() }
          "clearUpcoming" -> clearUpcoming()
          "seek" -> seek(args.getLong("position"))
          "previous" -> previous()
          "next" -> next()
          "shuffle" -> true.also { player.shuffleModeEnabled = args.getBoolean("enabled"); publish() }
          "repeat" -> args.getInt("mode", -1).takeIf { it in 0..2 }?.let {
            player.repeatMode = it; publish(); true
          } ?: false
          "remove" -> remove(args.getString("entryId"))
          "move" -> move(args.getString("entryId"), args.getInt("toIndex", -1))
          "select" -> select(args.getString("entryId"))
          "selectFromDashboard" -> selectFromDashboard(args)
          else -> false
        }
        Bundle().apply { putBoolean("accepted", accepted) }
      }
    }
  }

  private fun setMode(rawMode: String?): Boolean {
    if (loading || editing) return false
    val target = PlaybackMode.fromWire(rawMode) ?: return false
    val item = current
    if (target == requestedMode) {
      if (target == PlaybackMode.VIDEO && VideoSurfaceRegistry.isSurfaceReady && error == surfaceUnavailable) {
        error = null
      }
      applyTrackAndSurfacePolicy()
      publish()
      return true
    }

    if (item == null) {
      requestedMode = target
      applyTrackAndSurfacePolicy()
      publish()
      return true
    }

    if (target == PlaybackMode.VIDEO) {
      if (!canWatchVideo(item.media?.kind?.value, currentHasVideoHint(), error)) return false
      if (recovery.pending != null) pause()
      val wasPlayIntent = player.playWhenReady && player.playbackState != Player.STATE_ENDED &&
        (error == null || error == noAudio)
      val position = player.currentPosition.coerceAtLeast(0)
      requestedMode = PlaybackMode.VIDEO
      if (error == noAudio || error == surfaceUnavailable) {
        error = null
      }
      applyTrackAndSurfacePolicy()
      val surfaceReady = VideoSurfaceRegistry.isSurfaceReady
      if (!surfaceReady) {
        player.pause()
        pendingVideoResumeOnSurface = wasPlayIntent
        if (wasPlayIntent) error = surfaceUnavailable
      } else {
        pendingVideoResumeOnSurface = false
        if (player.playbackState == Player.STATE_IDLE) {
          player.prepare()
          player.seekTo(position)
        }
        if (wasPlayIntent) {
          lastActivityElapsedMs = SystemClock.elapsedRealtime()
          player.play()
        } else {
          player.pause()
        }
      }
      publish()
      return true
    }

    // Switching video -> audioOnly ("Listen as Audio")
    val hasAudio = currentHasAudioHint()
    if (hasAudio == false) {
      // Silent video has no playable audio track; do not pretend the transition succeeded.
      return false
    }
    if (recovery.pending != null) pause()
    val wasPlayIntent = player.playWhenReady && player.playbackState != Player.STATE_ENDED && error == null
    val position = player.currentPosition.coerceAtLeast(0)
    requestedMode = PlaybackMode.AUDIO_ONLY
    videoSeek = null
    pendingVideoResumeOnSurface = false
    if (error == noVideo || error == videoDecoderFailure || error == surfaceUnavailable) {
      error = null
    }
    applyTrackAndSurfacePolicy()
    if (player.playbackState == Player.STATE_IDLE) {
      player.prepare()
      player.seekTo(position)
    }
    if (wasPlayIntent) {
      lastActivityElapsedMs = SystemClock.elapsedRealtime()
      player.play()
    } else {
      player.pause()
    }
    publish()
    return true
  }

  private fun suspendVideo(): Boolean {
    if (effectiveMode() != PlaybackMode.VIDEO) return true
    cancelRecovery()
    pendingVideoResumeOnSurface = false
    player.pause()
    if (attachedSurface != null) {
      player.clearVideoSurface(attachedSurface)
      attachedSurface = null
    }
    VideoSurfaceRegistry.publishCues(emptyList())
    val disabled = player.trackSelectionParameters.disabledTrackTypes.contains(C.TRACK_TYPE_VIDEO)
    if (!disabled) {
      pendingTrackReevaluation = true
      player.trackSelectionParameters = player.trackSelectionParameters.buildUpon()
        .setTrackTypeDisabled(C.TRACK_TYPE_VIDEO, true)
        .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true)
        .build()
    }
    publish()
    return true
  }

  private fun queueCommand(action: String, args: Bundle): Boolean {
    val mediaIds = args.getStringArrayList("mediaIds") ?: return false
    val sources = args.getStringArrayList("sources") ?: return false
    if (mediaIds.isEmpty() || mediaIds.size != sources.size || mediaIds.size > MAX_QUEUE ||
        (action != "replace" && (loading || editing || queue.size + mediaIds.size > MAX_QUEUE))) return false
    val index = args.getInt("startIndex")
    if (index !in mediaIds.indices) return false
    if (mediaIds.any { it.isBlank() } || sources.any { it.isBlank() }) return false
    val requested = if (action == "replace") {
      val raw = args.getString("mode")
      if (raw == null) PlaybackMode.AUDIO_ONLY else PlaybackMode.fromWire(raw) ?: return false
    } else null
    val refs = mediaIds.indices.map {
      QueueRef(UUID.randomUUID().toString(), MediaRef(mediaIds[it], sources[it]))
    }
    if (action == "replace") {
      // An explicit replacement supersedes pending preparation. Silence the previous item first.
      cancelPending()
      restoring = false
      cancelEdit()
      player.pause()
      resetRecovery()
      val targetMode = requested ?: PlaybackMode.AUDIO_ONLY
      val presentationGeneration = surfaceGeneration
      resolve(refs, refs[index].id) { results ->
        restoredAt = null
        restoredPlayIntent = false
        requestedMode = targetMode
        val play = targetMode == PlaybackMode.AUDIO_ONLY || presentationGeneration == surfaceGeneration
        replace(results, refs[index].id, 0, emptyList(), play = play)
      }
    } else {
      val generation = ++queueEdit
      editing = true
      worker.execute {
        val results = resolveOnWorker(refs, null)
        main.post {
          if (closed || generation != queueEdit) return@post
          editing = false
          insert(results, action == "insert")
        }
      }
    }
    return true
  }

  private fun replace(items: List<ResolvedItem>, selected: String, position: Long, order: List<Int>,
    play: Boolean, ended: Boolean = false) {
    val index = items.indexOfFirst { it.ref.id == selected }
    if (index < 0) return
    error = null
    stopped = false
    replayOnResume = ended
    videoWidth = 0
    videoHeight = 0
    if (play) lastActivityElapsedMs = SystemClock.elapsedRealtime()
    queue.clear()
    queue.addAll(items)
    revision++
    player.pause()
    player.setMediaItems(items.map(ResolvedItem::item), index, position)
    setShuffle(if (validShuffleOrder(order, items.size)) {
      ShuffleOrder.DefaultShuffleOrder(order.toIntArray(), System.nanoTime())
    } else ShuffleOrder.DefaultShuffleOrder(items.size))
    prepareCurrent(play)
  }

  private fun insert(items: List<ResolvedItem>, next: Boolean) {
    val wasEmpty = queue.isEmpty()
    val currentIndex = if (wasEmpty) -1 else player.currentMediaItemIndex
    val index = if (next && currentIndex >= 0) currentIndex + 1 else queue.size
    val nextOrder = if (next && currentIndex >= 0) {
      val order = insertAfterCurrent(shuffledIndices(), index, items.size, currentIndex)
      ShuffleOrder.DefaultShuffleOrder(order.toIntArray(), System.nanoTime())
    } else {
      val order = appendToOrder(shuffledIndices(), index, items.size)
      ShuffleOrder.DefaultShuffleOrder(order.toIntArray(), System.nanoTime())
    }
    queue.addAll(index, items)
    revision++
    player.addMediaItems(index, items.map(ResolvedItem::item))
    setShuffle(nextOrder)
    if (wasEmpty) {
      // Queueing into an empty session prepares the first entry paused without autoplaying.
      stopped = false
      prepareCurrent(play = false)
    } else {
      publish()
    }
  }

  private fun move(entryId: String?, toEffectiveIndex: Int): Boolean {
    if (loading || editing || entryId.isNullOrBlank()) return false
    val rawFrom = queue.indexOfFirst { it.ref.id == entryId }
    if (rawFrom < 0 || toEffectiveIndex !in queue.indices) return false
    if (player.shuffleModeEnabled) {
      val order = shuffledIndices()
      val fromEffective = order.indexOf(rawFrom)
      if (fromEffective < 0 || fromEffective == toEffectiveIndex) return true
      val nextOrder = moveWithinEffectiveOrder(order, fromEffective, toEffectiveIndex)
      revision++
      setShuffle(ShuffleOrder.DefaultShuffleOrder(nextOrder.toIntArray(), System.nanoTime()))
      publish()
      return true
    } else {
      val rawTo = toEffectiveIndex.coerceIn(0, queue.lastIndex)
      if (rawFrom == rawTo) return true
      val moved = queue.removeAt(rawFrom)
      queue.add(rawTo, moved)
      val nextOrder = moveLinearInOrder(shuffledIndices(), rawFrom, rawTo)
      revision++
      player.moveMediaItem(rawFrom, rawTo)
      setShuffle(ShuffleOrder.DefaultShuffleOrder(nextOrder.toIntArray(), System.nanoTime()))
      publish()
      return true
    }
  }

  private fun clearUpcoming(): Boolean {
    if (loading || editing) return false
    val active = current ?: return false
    val currentRaw = queue.indexOfFirst { it.ref.id == active.ref.id }
    if (currentRaw < 0) return false
    val effective = effectiveIndices()
    val currentEff = effective.indexOf(currentRaw)
    if (currentEff < 0 || currentEff >= effective.lastIndex) return true
    val toRemove = effective.drop(currentEff + 1).toSet()
    val remainingShuffle = removeIndicesFromOrder(shuffledIndices(), toRemove)
    for (rawIdx in toRemove.sortedDescending()) {
      recovery.remove(queue.removeAt(rawIdx).ref.id)
      player.removeMediaItem(rawIdx)
    }
    revision++
    setShuffle(ShuffleOrder.DefaultShuffleOrder(remainingShuffle.toIntArray(), System.nanoTime()))
    publish()
    return true
  }

  private fun effectiveIndices(): List<Int> =
    if (player.shuffleModeEnabled) shuffledIndices() else queue.indices.toList()

  private fun remove(id: String?): Boolean {
    if (loading || editing) return false
    val index = queue.indexOfFirst { it.ref.id == id }
    if (index < 0) return false
    if (queue.size == 1) {
      clear()
      return true
    }
    val wasCurrent = current?.ref?.id == id
    val play = playIntent
    if (wasCurrent) {
      resetRecovery()
      pendingVideoResumeOnSurface = false
      error = null
      videoWidth = 0
      videoHeight = 0
    }
    val nextOrder = shuffle.cloneAndRemove(index, index + 1)
    recovery.remove(queue.removeAt(index).ref.id)
    revision++
    player.removeMediaItem(index)
    setShuffle(nextOrder)
    if (wasCurrent && player.playbackState != Player.STATE_ENDED) {
      applyTrackAndSurfacePolicy()
      if (player.playbackState == Player.STATE_IDLE) {
        prepareCurrent(play, allowBackground = true)
      } else current?.failure?.let { handleFailure(ClassifiedFailure(it, it == temporaryIoFailure), play) }
    }
    publish()
    return true
  }

  private fun setShuffle(order: ShuffleOrder) {
    shuffle = order
    player.setShuffleOrder(order)
  }

  private fun shuffledIndices(): List<Int> = buildList {
    var index = shuffle.firstIndex
    while (index != C.INDEX_UNSET && size < queue.size) {
      add(index)
      index = shuffle.getNextIndex(index)
    }
  }

  private fun playVisibleVideo(args: Bundle): Boolean {
    if (!VideoSurfaceRegistry.isSurfaceReady) return false
    val active = current ?: return false
    if (active.ref.id != args.getString("currentEntryId") || requestedMode != PlaybackMode.VIDEO) return false
    return effectiveMode() == PlaybackMode.VIDEO && play()
  }

  private fun selectFromDashboard(args: Bundle): Boolean {
    if (requestedMode != PlaybackMode.fromWire(args.getString("mode"))) return false
    val item = queue.firstOrNull { it.ref.id == args.getString("entryId") } ?: return false
    val video = effectivePresentationMode(requestedMode, item.media?.kind?.value, null) == PlaybackMode.VIDEO
    if (video && (!backgroundPlayback || item.media?.metadata?.hasAudio == false)) return false
    return select(item.ref.id, play = true)
  }

  private fun play(): Boolean {
    val item = current ?: return false
    if (loading) return false
    val video = effectiveMode() == PlaybackMode.VIDEO
    val videoSurface = if (video) VideoSurfaceRegistry.currentSurface else null
    val playInBackground = video && videoSurface == null && canPlayVideoInBackground()
    if (video && videoSurface == null && !playInBackground) {
      error = surfaceUnavailable
      publish()
      return false
    }
    if (player.playWhenReady && player.playbackState != Player.STATE_ENDED && error == null &&
      player.playerError == null && recovery.pending == null) return true
    val currentPosition = player.currentPosition
    val duration = player.duration.takeIf { it > 0 } ?: item.media?.metadata?.duration ?: C.TIME_UNSET
    val position = resumePosition(currentPosition, duration,
      replayOnResume || player.playbackState == Player.STATE_ENDED)
    // Resume a healthy prepared item directly. Cold starts and failed items
    // still re-resolve their URI; prepared items retain listener-based verification.
    if (!stopped && !replayOnResume && position == currentPosition && item.failure == null && error == null &&
      player.playerError == null && !recovery.hasFailures && recovery.pending == null &&
      (player.playbackState == Player.STATE_READY || player.playbackState == Player.STATE_BUFFERING)) {
      lastActivityElapsedMs = SystemClock.elapsedRealtime()
      player.play()
      publish()
      return true
    }
    val generation = surfaceGeneration
    resetRecovery()
    stopped = false
    lastActivityElapsedMs = SystemClock.elapsedRealtime()
    resolve(listOf(item.ref), item.ref.id) { results ->
      if (current?.ref?.id != item.ref.id) return@resolve
      if (videoSurface != null &&
        (generation != surfaceGeneration || VideoSurfaceRegistry.currentSurface !== videoSurface)) {
        publish()
        return@resolve
      }
      replayOnResume = false
      updateCurrent(results.single(), position)
      prepareCurrent(true, allowBackground = playInBackground)
    }
    return true
  }

  private fun prepareCurrent(play: Boolean, allowBackground: Boolean = false) {
    val item = current ?: return publish()
    val failure = item.failure
    if (failure != null) {
      handleFailure(ClassifiedFailure(failure, failure == temporaryIoFailure), play,
        allowBackground = allowBackground)
      return
    }
    error = null
    exhausted = false
    applyTrackAndSurfacePolicy()
    val effective = effectiveMode()
    if (effective == PlaybackMode.VIDEO && !VideoSurfaceRegistry.isSurfaceReady &&
      !(allowBackground && canPrepareHiddenVideo())) {
      // A new visible play request waits for its surface. Known silent items remain paused.
      player.pause()
      pendingVideoResumeOnSurface = play && !allowBackground
      if (play && !allowBackground) error = surfaceUnavailable
      publish()
      return
    }
    pendingVideoResumeOnSurface = false
    if (player.playbackState == Player.STATE_IDLE) player.prepare()
    if (play) player.play() else player.pause()
    publish()
  }

  private fun updateCurrent(item: ResolvedItem, position: Long) {
    val index = player.currentMediaItemIndex
    if (queue[index] == item && player.currentPosition == position) return
    val prior = queue[index]
    val updated = if (item.failure != null && item.media == null) item.copy(media = prior.media) else item
    queue[index] = updated
    if (prior != updated) {
      revision++
      player.replaceMediaItem(index, updated.item())
    }
    player.seekTo(index, position)
  }

  private fun cancelRecovery() {
    recovery.pending?.let { main.removeCallbacksAndMessages(it) }
    recovery.cancel()
  }

  private fun resetRecovery() {
    cancelRecovery()
    recovery.reset()
    exhausted = false
    skipNotice = null
  }

  private fun cancelPending() {
    cancelRecovery()
    operation++
    loading = false
  }

  private fun stop() {
    cancelPending()
    videoSeek = null
    pendingVideoResumeOnSurface = false
    skipNotice = null
    error = null
    stopped = true
    replayOnResume = false
    player.pause()
    if (current != null) player.seekTo(0)
    player.stop()
    applyTrackAndSurfacePolicy()
    publish()
  }

  private fun cancelEdit() {
    queueEdit++
    editing = false
  }

  private fun clear() {
    restoring = false
    cancelEdit()
    stop()
    queue.clear()
    resetRecovery()
    restoredAt = null
    restoredPlayIntent = false
    wasPlaying = false
    lastActivityElapsedMs = 0L
    videoWidth = 0
    videoHeight = 0
    pendingTrackReevaluation = false
    pendingVideoResumeOnSurface = false
    requestedMode = PlaybackMode.AUDIO_ONLY
    applyTrackAndSurfacePolicy()
    revision++
    player.clearMediaItems()
    setShuffle(ShuffleOrder.DefaultShuffleOrder(0))
    publish()
  }

  private fun seek(position: Long): Boolean {
    if (loading || recovery.pending != null || !player.isCurrentMediaItemSeekable) return false
    val maximum = player.duration.takeIf { it != C.TIME_UNSET && it > 0L } ?: Long.MAX_VALUE
    val target = position.coerceIn(0, maximum)
    val item = current
    if (item != null && effectiveMode() == PlaybackMode.VIDEO && VideoSurfaceRegistry.isSurfaceReady) {
      videoSeek = VideoSeek(item.ref.id, target)
    }
    replayOnResume = false
    player.seekTo(target)
    publish()
    return true
  }

  private fun previous(): Boolean {
    if (loading || current == null) return false
    if (recovery.pending == null && player.isCurrentMediaItemSeekable && player.currentPosition >= PREVIOUS_RESTART_MS) return seek(0)
    val index = player.previousMediaItemIndex
    return if (index != C.INDEX_UNSET) select(queue.getOrNull(index)?.ref?.id) else seek(0)
  }

  private fun next(): Boolean = !loading && select(queue.getOrNull(player.nextMediaItemIndex)?.ref?.id)

  private fun select(id: String?, play: Boolean = playIntent): Boolean {
    if (loading) return false
    val index = queue.indexOfFirst { it.ref.id == id }
    if (index < 0) return false
    error = null
    stopped = false
    replayOnResume = false
    videoWidth = 0
    videoHeight = 0
    cancelPending()
    resetRecovery()
    pendingVideoResumeOnSurface = false
    if (play) lastActivityElapsedMs = SystemClock.elapsedRealtime()
    player.seekToDefaultPosition(index)
    prepareCurrent(play, allowBackground = backgroundPlayback && !VideoSurfaceRegistry.isSurfaceReady)
    return true
  }

  private fun pause() {
    cancelPending()
    pendingVideoResumeOnSurface = false
    player.pause()
    publish()
  }

  fun systemPlayIntent(play: Boolean) {
    if (restoring) return
    if (play) play() else pause()
  }

  fun systemStop() {
    if (!restoring) stop()
  }

  fun systemSkip(previous: Boolean) {
    if (previous) previous() else next()
  }

  fun verifyActive() {
    val item = current ?: return
    if (loading || closed || stopped || recovery.pending != null) return
    if (verifying) {
      verifyAgain = true
      return
    }
    val generation = operation
    verifying = true
    worker.execute {
      val result = runCatching { resolver.resolve(listOf(item.ref), item.ref.id).single() }.getOrNull()
      main.post {
        verifying = false
        if (verifyAgain) {
          verifyAgain = false
          if (!closed) main.post { verifyActive() }
        }
        if (closed || generation != operation || recovery.pending != null ||
          current?.ref?.id != item.ref.id || result == null) return@post
        val failure = result.failure
        if (failure != null && failure != unknownFailure && failure != temporaryIoFailure && error != failure) {
          handleFailure(ClassifiedFailure(failure), player.playWhenReady)
        } else if (failure == null && error?.blocksSource == true) {
          // A reconnect restores the item and position but leaves playback paused.
          updateCurrent(result, player.currentPosition)
          prepareCurrent(false)
        }
      }
    }
  }

  private fun resolveOnWorker(refs: List<QueueRef>, verifyId: String?): List<ResolvedItem> =
    runCatching { resolver.resolve(refs, verifyId) }
      .getOrElse { refs.map { ResolvedItem(it, null, unknownFailure) } }

  private fun resolve(refs: List<QueueRef>, verifyId: String?, apply: (List<ResolvedItem>) -> Unit) {
    val generation = ++operation
    loading = true
    stateChanged()
    worker.execute {
      val results = resolveOnWorker(refs, verifyId)
      main.post {
        if (closed || generation != operation) return@post
        loading = false
        apply(results)
      }
    }
  }

  private fun publishVideoSize(videoSize: VideoSize) {
    videoWidth = videoSize.width.coerceAtLeast(0)
    videoHeight = videoSize.height.coerceAtLeast(0)
    val ratio = if (videoSize.pixelWidthHeightRatio.isFinite() && videoSize.pixelWidthHeightRatio > 0f) {
      videoSize.pixelWidthHeightRatio
    } else 1f
    VideoSurfaceRegistry.publishVideoSize(videoWidth, videoHeight, ratio)
  }

  override fun onVideoSizeChanged(videoSize: VideoSize) {
    if (closed || stopped || error != null || recovery.pending != null) return
    publishVideoSize(videoSize)
    stateChanged()
  }

  override fun onRenderedFirstFrame() {
    if (recovery.pending == null) videoSeek = null
    reopenedVideoEntryId = null
    val size = player.videoSize
    if (visibleVideoEntry() != null) {
      VideoSurfaceRegistry.publishFrameObscured(false)
      if (size.width != videoWidth || size.height != videoHeight) {
        publishVideoSize(size)
        stateChanged()
      }
    }
  }

  override fun onPlayerError(failure: PlaybackException) {
    val item = current ?: return
    if (closed || stopped || loading || player.playerError !== failure) return
    val rendererMime = (failure as? ExoPlaybackException)?.rendererFormat?.sampleMimeType
    val video = rendererMime?.let(MimeTypes::isVideo) ?: (effectiveMode() == PlaybackMode.VIDEO)
    val decoderError = video && failure.errorCode == PlaybackException.ERROR_CODE_DECODING_FAILED
    val detached = decoderError && detachedVideoEntryId == item.ref.id && !VideoSurfaceRegistry.isSurfaceReady
    if (detached && !canPlayVideoInBackground()) {
      // The old surface was released. A future presentation can prepare this paused item.
      player.pause()
      publish()
      return
    }
    val seek = videoSeek?.takeIf { it.entryId == item.ref.id }
    val reopening = reopenedVideoEntryId == item.ref.id
    reopenedVideoEntryId = null
    detachedVideoEntryId = null
    val classified = classifyPlaybackFailure(failure.errorCode, failure.cause, video,
      surfaceDecoderFailure = decoderError && (detached || seek != null || reopening))
    if (BuildConfig.DEBUG) {
      Log.d("TonsuPlayback", "${failure.errorCodeName} -> ${classified.failure.code}", failure)
    }
    handleFailure(classified, player.playWhenReady &&
      player.playbackSuppressionReason == Player.PLAYBACK_SUPPRESSION_REASON_NONE,
      seek?.targetMs ?: player.currentPosition, verify = true)
  }

  private fun handleFailure(
    classified: ClassifiedFailure,
    play: Boolean,
    position: Long = player.currentPosition,
    verify: Boolean = false,
    allowBackground: Boolean = player.playWhenReady && !VideoSurfaceRegistry.isSurfaceReady,
  ) {
    val item = current ?: return
    cancelRecovery()
    operation++
    val attempt = recovery.begin(item.ref.id, position.coerceAtLeast(0), play)
    if (!verify && player.playbackState != Player.STATE_IDLE) player.stop()
    if (attachedSurface != null) {
      player.clearVideoSurface(attachedSurface)
      attachedSurface = null
    }
    videoSeek = null
    stateChanged()
    val earliestRetry = SystemClock.uptimeMillis() + 300
    main.postAtTime({
      if (recovery.isCurrent(attempt, current?.ref?.id)) {
        cancelRecovery()
        finishFailure(temporaryIoFailure, exhaustedQueue = false)
      }
    }, attempt, SystemClock.uptimeMillis() + 5_000)

    fun complete(updated: ResolvedItem?) {
      if (closed || !recovery.isCurrent(attempt, current?.ref?.id)) return
      val checked = updated?.failure
      if (checked == unknownFailure) {
        cancelRecovery()
        finishFailure(temporaryIoFailure, exhaustedQueue = false)
        return
      }
      val result = when {
        checked == null -> classified
        checked == temporaryIoFailure && !classified.retryable -> classified
        else -> ClassifiedFailure(checked, checked == temporaryIoFailure)
      }
      val shouldPlay = attempt.play &&
        player.playbackSuppressionReason == Player.PLAYBACK_SUPPRESSION_REASON_NONE
      if (recovery.retry(item.ref.id, result, shouldPlay)) {
        main.postAtTime({
          if (recovery.isCurrent(attempt, current?.ref?.id)) {
            cancelRecovery()
            updateCurrent(updated?.takeIf { it.failure == null } ?: item, attempt.position)
            val resume = shouldPlay && player.playbackSuppressionReason == Player.PLAYBACK_SUPPRESSION_REASON_NONE
            if (item.failure != null && updated?.failure != null) {
              fail(result.failure, resume, allowBackground)
            } else if (resume) prepareCurrent(play = true, allowBackground = allowBackground)
            else finishFailure(result.failure, exhaustedQueue = false)
          }
        }, attempt, earliestRetry)
      } else {
        cancelRecovery()
        fail(result.failure, shouldPlay, allowBackground)
      }
    }

    if (verify || classified.retryable) {
      worker.execute {
        val updated = resolveOnWorker(listOf(item.ref), item.ref.id).single()
        main.post { complete(updated) }
      }
    } else {
      // Leave Media3's listener dispatch before changing its playlist or playback state.
      main.post { complete(null) }
    }
  }

  private fun fail(
    failure: PlaybackFailure,
    play: Boolean,
    allowBackground: Boolean = player.playWhenReady && !VideoSurfaceRegistry.isSurfaceReady,
  ) {
    val item = current
    if (item != null && play && !failure.blocksSource && failure != surfaceUnavailable) {
      val sorted = effectiveIndices().map { queue[it].ref.id }
      val alreadySkipped = recovery.hasSkipped
      val next = recovery.next(sorted, item.ref.id, player.repeatMode == Player.REPEAT_MODE_ALL)
      if (next != null) {
        skipNotice = if (alreadySkipped) {
          skipNotice?.let { it.copy(count = it.count + 1) }
        } else {
          val media = item.media
          val title = resolveEffectiveTitle(media?.metadata?.title, media?.filename)
            ?.takeUnless { '/' in it || '\\' in it || uriScheme.containsMatchIn(it) }
            ?: resolveEffectiveTitle(null, media?.filename?.substringAfterLast('/')?.substringAfterLast('\\'))
              ?.takeUnless { uriScheme.containsMatchIn(it) }
          SkipNotice(UUID.randomUUID().toString(), title?.take(200), failure.code)
        }
        error = null
        publishVideoSize(VideoSize.UNKNOWN)
        player.seekToDefaultPosition(queue.indexOfFirst { it.ref.id == next })
        prepareCurrent(play = true, allowBackground = allowBackground)
        return
      }
      finishFailure(failure, exhaustedQueue = queue.size > 1)
      return
    }
    finishFailure(failure, exhaustedQueue = false)
  }

  private fun finishFailure(failure: PlaybackFailure, exhaustedQueue: Boolean) {
    skipNotice = null
    exhausted = exhaustedQueue
    error = failure
    if (effectiveMode() == PlaybackMode.VIDEO) {
      // The SurfaceView still owns its last buffer after the renderer detaches.
      // Keep it covered until the current presentation actually renders again.
      VideoSurfaceRegistry.publishFrameObscured(true)
    }
    pendingVideoResumeOnSurface = false
    player.pause()
    player.stop()
    publishVideoSize(VideoSize.UNKNOWN)
    applyTrackAndSurfacePolicy()
    publish()
  }

  override fun onEvents(player: Player, events: Player.Events) {
    if (closed) return

    if (events.contains(Player.EVENT_MEDIA_ITEM_TRANSITION)) {
      if (videoSeek?.entryId != current?.ref?.id) videoSeek = null
      applyTrackAndSurfacePolicy()
      if (effectiveMode() == PlaybackMode.VIDEO && !VideoSurfaceRegistry.isSurfaceReady &&
        player.playWhenReady && !canPrepareHiddenVideo()) {
        player.pause()
        publish()
        return
      }
      val active = current
      if (!loading && player.playWhenReady && active != null && recovery.hasFailed(active.ref.id)) {
        fail(unknownFailure, play = true)
        return
      }
      if (!loading && error == null) verifyActive()
    }

    if (events.contains(Player.EVENT_TRACKS_CHANGED)) {
      pendingTrackReevaluation = false
    }

    val effective = effectiveMode()
    val surfaceReady = VideoSurfaceRegistry.isSurfaceReady
    val tracks = player.currentTracks
    val audioSelected = tracks.isTypeSelected(C.TRACK_TYPE_AUDIO)
    val videoSelected = tracks.isTypeSelected(C.TRACK_TYPE_VIDEO)
    val hiddenVideo = effective == PlaybackMode.VIDEO && !surfaceReady

    if (events.containsAny(Player.EVENT_TRACKS_CHANGED, Player.EVENT_PLAYBACK_STATE_CHANGED) &&
      player.playbackState == Player.STATE_READY) {
      confirmedAudioEntryId = current?.ref?.id?.takeIf { audioSelected }
    }
    if (hiddenVideo && player.playWhenReady && player.playbackState == Player.STATE_READY &&
      (!backgroundPlayback || !audioSelected)) {
      player.pause()
      publish()
      return
    }

    if (events.containsAny(
          Player.EVENT_TRACKS_CHANGED,
          Player.EVENT_PLAYBACK_STATE_CHANGED,
        ) &&
        player.playbackState == Player.STATE_READY && current != null && recovery.pending == null &&
        !pendingTrackReevaluation) {
      val expectingVideo = shouldEnableVideoTrack(effective, surfaceReady)
      val shouldValidate = effective == PlaybackMode.AUDIO_ONLY || expectingVideo
      if (shouldValidate) {
        val failure = validateReadyTracks(
          effectiveMode = effective,
          mediaKind = current?.media?.kind?.value,
          hasAudio = tracks.containsType(C.TRACK_TYPE_AUDIO),
          audioSelected = audioSelected,
          hasVideo = tracks.containsType(C.TRACK_TYPE_VIDEO),
          videoSelected = videoSelected,
        )
        if (failure != null) {
          handleFailure(ClassifiedFailure(failure), player.playWhenReady)
          return
        }
      }
    }

    val nowPlaying = player.isPlaying && error == null && recovery.pending == null &&
      if (effective == PlaybackMode.VIDEO) (videoSelected && surfaceReady) ||
        (backgroundPlayback && audioSelected) else audioSelected
    if ((!wasPlaying && nowPlaying) || events.containsAny(
        Player.EVENT_MEDIA_ITEM_TRANSITION, Player.EVENT_POSITION_DISCONTINUITY)) {
      playingFromPosition = player.currentPosition
    }
    if (nowPlaying != wasPlaying) {
      wasPlaying = nowPlaying
      lastActivityElapsedMs = SystemClock.elapsedRealtime()
    }
    if (events.contains(Player.EVENT_IS_PLAYING_CHANGED)) {
      main.removeCallbacks(checkpoint)
      if (player.isPlaying) main.postDelayed(checkpoint, 5_000)
    }
    if (events.containsAny(Player.EVENT_POSITION_DISCONTINUITY, Player.EVENT_PLAY_WHEN_READY_CHANGED,
        Player.EVENT_MEDIA_ITEM_TRANSITION, Player.EVENT_REPEAT_MODE_CHANGED, Player.EVENT_SHUFFLE_MODE_ENABLED_CHANGED,
        Player.EVENT_PLAYBACK_STATE_CHANGED)) persist()
    stateChanged()
  }

  fun foregroundDenied() {
    cancelPending()
    fail(PlaybackFailure("backgroundStartDenied", "Open Tonsu Drive and press Play to start background playback."), false)
  }

  val isRecoveringWithPlayIntent get() = recovery.pending?.play == true

  fun sessionFailureMessage(): String? =
    error?.let { if (exhausted) "No playable media remaining." else it.message }

  fun progressSample(): Bundle? {
    val item = current ?: return null
    if (!player.isPlaying || loading || error != null || recovery.pending != null || player.currentMediaItem?.mediaId != item.ref.id) return null
    return Bundle().apply {
      putString("progressEntryId", item.ref.id)
      putLong("progressPosition", player.currentPosition.coerceAtLeast(0))
    }
  }

  fun snapshot(): Bundle {
    val active = current
    val tracks = player.currentTracks
    val audioSelected = tracks.isTypeSelected(C.TRACK_TYPE_AUDIO)
    val knownAudio = tracks.containsType(C.TRACK_TYPE_AUDIO)
    val videoSelected = tracks.isTypeSelected(C.TRACK_TYPE_VIDEO)
    val knownVideo = tracks.containsType(C.TRACK_TYPE_VIDEO)
    val surfaceReady = VideoSurfaceRegistry.isSurfaceReady
    val effective = effectiveMode()
    val playerMatchesActive = active != null && player.currentMediaItem?.mediaId == active.ref.id
    val position = when {
      !playerMatchesActive -> 0L
      recovery.pending != null -> recovery.pending?.position ?: 0L
      loading -> 0L
      else -> player.currentPosition.coerceAtLeast(0)
    }
    val playState = player.playbackState
    val failure = error
    val playingNow = player.isPlaying && failure == null && recovery.pending == null &&
      if (effective == PlaybackMode.VIDEO) (videoSelected && surfaceReady) ||
        (backgroundPlayback && audioSelected) else audioSelected
    val status = when {
      loading -> "loading"
      failure?.blocksSource == true -> "sourceUnavailable"
      failure != null -> "error"
      recovery.pending != null -> if (playIntent) "buffering" else "paused"
      active == null || stopped -> "idle"
      playState == Player.STATE_BUFFERING && player.playWhenReady -> "buffering"
      playState == Player.STATE_BUFFERING -> "loading"
      playState == Player.STATE_ENDED -> "ended"
      playingNow -> "playing"
      playState == Player.STATE_READY && player.playWhenReady &&
        (effective == PlaybackMode.AUDIO_ONLY || surfaceReady) -> "ready"
      else -> "paused"
    }
    val hasAudioValue: Boolean? = when {
      knownAudio || audioSelected -> true
      failure == noAudio || (playState == Player.STATE_READY && tracks.groups.isNotEmpty()) -> false
      else -> null
    }
    val hasVideoValue: Boolean? = when {
      knownVideo || videoSelected -> true
      failure == noVideo || (playState == Player.STATE_READY && tracks.groups.isNotEmpty()) -> false
      else -> null
    }

    return Bundle().apply {
      putString("status", status)
      putString("mode", effective.wire)
      putString("requestedMode", requestedMode.wire)
      putBoolean("surfaceReady", surfaceReady)
      putBoolean("canPlayVideoInBackground", effective == PlaybackMode.VIDEO && canPlayVideoInBackground())
      putBundle("current", active?.summary())
      putBoolean("playing", playingNow)
      putBoolean("playIntent", playIntent)
      putBoolean("togglePauses", togglePauses(playIntent, playState == Player.STATE_ENDED, loading))
      putBoolean("buffering", (recovery.pending != null && playIntent) ||
        (failure == null && playState == Player.STATE_BUFFERING))
      putLong("position", position)
      val playerDuration = if (playerMatchesActive && playState != Player.STATE_IDLE && !loading) {
        player.duration
      } else null
      val duration = knownPlaybackDuration(playerDuration, active?.media?.metadata?.duration)
      if (duration != null) putLong("duration", duration)
      val effectiveList = effectiveIndices()
      val activeRawIndex = if (active == null) -1 else player.currentMediaItemIndex
      putInt("index", activeRawIndex)
      putInt("effectiveIndex", if (activeRawIndex < 0) -1 else effectiveList.indexOf(activeRawIndex))
      putInt("queueSize", queue.size)
      putInt("queueRevision", revision)
      putBoolean("shuffle", player.shuffleModeEnabled)
      putInt("repeat", player.repeatMode)
      putBoolean("canSeek", !loading && failure == null && recovery.pending == null && player.isCurrentMediaItemSeekable)
      putDouble("speed", player.playbackParameters.speed.toDouble())
      if (effective == PlaybackMode.VIDEO && playerMatchesActive && !loading) {
        putBundle("videoDetails", videoDetails(active.ref.id, tracks))
      }
      putBoolean("hasNext", player.hasNextMediaItem())
      putBoolean("hasPrevious", player.hasPreviousMediaItem() || player.isCurrentMediaItemSeekable)
      if (hasAudioValue != null) putBoolean("hasAudio", hasAudioValue)
      if (hasVideoValue != null) putBoolean("hasVideo", hasVideoValue)
      putBoolean("audioSelected", audioSelected)
      putBoolean("videoDisabled", player.trackSelectionParameters.disabledTrackTypes.contains(C.TRACK_TYPE_VIDEO))
      putBoolean("videoSelected", videoSelected)
      if (videoWidth > 0) putInt("videoWidth", videoWidth)
      if (videoHeight > 0) putInt("videoHeight", videoHeight)
      putBoolean("canWatchVideo", active != null && canWatchVideo(active.media?.kind?.value, hasVideoValue, failure))
      putBoolean("canListenAsAudio", active != null && canListenAsAudio(active.media?.kind?.value, hasAudioValue, failure))
      if (restoredAt != null) putLong("restoredAt", restoredAt!!)
      putBoolean("restoredPlayIntent", restoredPlayIntent)
      putLong("lastActivityElapsedMs", lastActivityElapsedMs)
      if (failure == null) skipNotice?.let { notice ->
        putBundle("skipNotice", Bundle().apply {
          putString("id", notice.id)
          putString("title", notice.title)
          putString("code", notice.code)
          putInt("count", notice.count)
        })
      }
      if (failure != null) putBundle("error", Bundle().apply {
        if (exhausted) putBoolean("exhausted", true)
        putString("code", failure.code)
        putString("message", failure.message)
      })
    }
  }

  private fun queuePage(offset: Int, effective: Boolean): Bundle = Bundle().apply {
    putInt("revision", revision)
    val ordered = if (effective) effectiveIndices().mapNotNull { queue.getOrNull(it) } else queue
    val start = offset.coerceIn(0, ordered.size)
    putInt("total", ordered.size)
    putParcelableArrayList(
      "entries",
      ArrayList(ordered.subList(start, minOf(start + 60, ordered.size)).map { it.summary() }),
    )
  }

  private fun ResolvedItem.summary() = Bundle().apply {
    putString("entryId", ref.id)
    putString("mediaId", ref.media.mediaId)
    putString("sourceId", ref.media.sourceId)
    putString("filename", media?.filename)
    putString("title", resolveEffectiveTitle(media?.metadata?.title, media?.filename))
    putString("artist", resolveEffectiveArtist(media?.metadata?.artist))
    putString("album", media?.metadata?.album)
    putString("kind", media?.kind?.value)
    if (media?.kind?.value == "video") {
      putString("mime", media.mime)
      media.size?.takeIf { it > 0L }?.let { putLong("size", it) }
    }
    val dur = media?.metadata?.duration?.takeIf { it > 0L }
    if (dur != null) putLong("duration", dur)
    if (media?.metadata?.artwork != null) putBoolean("artwork", media.metadata.artwork)
  }

  fun replyWhenReady(action: String, reply: () -> Unit) {
    if (waiting(action)) pendingReplies.add(action to reply) else reply()
  }

  private fun waiting(action: String): Boolean = when (action) {
    "state", "queue" -> restoring
    "play", "playVisibleVideo", "replace", "toggle" -> loading
    "append", "insert" -> editing
    else -> false
  }

  private fun stateChanged() {
    val visible = visibleVideoEntry()
    VideoSurfaceRegistry.publishPresentation(visible, itemGeneration)
    val cues = if (visible != null && subtitlesEnabled &&
      player.currentTracks.isTypeSelected(C.TRACK_TYPE_TEXT)) player.currentCues.cues else emptyList()
    VideoSurfaceRegistry.publishCues(cues)
    val ready = pendingReplies.filterNot { waiting(it.first) }
    pendingReplies.removeAll(ready.toSet())
    ready.forEach { it.second() }
    changed()
  }

  private fun publish() {
    persist()
    stateChanged()
  }

  fun persist() {
    if (loading || closed) return
    val state = PlaybackCheckpoint(
      queue = queue.map { it.ref },
      currentId = current?.ref?.id,
      position = player.currentPosition.coerceAtLeast(0),
      shuffle = player.shuffleModeEnabled,
      order = shuffledIndices(),
      repeat = player.repeatMode,
      updatedAt = 0,
      playIntent = player.playWhenReady,
      mode = requestedMode.wire,
      ended = replayOnResume || player.playbackState == Player.STATE_ENDED,
    )
    if (state == lastCheckpoint) return
    lastCheckpoint = state
    store.save(state.copy(updatedAt = System.currentTimeMillis()))
  }

  fun close() {
    persist()
    closed = true
    preferences.unregisterOnSharedPreferenceChangeListener(preferenceListener)
    VideoSurfaceRegistry.unbindEngine(this)
    if (attachedSurface != null) {
      player.clearVideoSurface(attachedSurface)
      attachedSurface = null
    }
    pendingReplies.forEach { it.second() }
    pendingReplies.clear()
    main.removeCallbacksAndMessages(null)
    player.removeListener(this)
    worker.execute { resolver.close() }
    worker.shutdown()
  }
}
