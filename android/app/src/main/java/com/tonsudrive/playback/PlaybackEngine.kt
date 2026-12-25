package com.tonsudrive.playback

import android.content.Context
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.media3.common.C
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.ShuffleOrder
import java.util.UUID
import java.util.concurrent.Executors

/** Service-owned transport. Player and queue mutations run on the player application looper. */
@UnstableApi
internal class PlaybackEngine(
  context: Context,
  private val player: ExoPlayer,
  private val changed: () -> Unit,
) : Player.Listener {
  private val main = Handler(Looper.getMainLooper())
  private val worker = Executors.newSingleThreadExecutor()
  private val resolver = PlaybackResolver(context)
  private val store = PlaybackStore(context)
  private val queue = mutableListOf<ResolvedItem>()
  private var shuffle: ShuffleOrder = ShuffleOrder.DefaultShuffleOrder(0)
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
  private val failed = mutableSetOf<String>()
  private val current get() = queue.getOrNull(player.currentMediaItemIndex)?.takeIf {
    it.ref.id == player.currentMediaItem?.mediaId
  }
  private var recoveryPending = false
  private var checkpointTick = 0
  private val pendingReplies = mutableListOf<Pair<String, () -> Unit>>()
  private val checkpoint = object : Runnable {
    override fun run() {
      if (!player.isPlaying || closed) return
      persist()
      if (++checkpointTick % 2 == 0) verifyActive()
      main.postDelayed(this, 5_000)
    }
  }

  init {
    player.addListener(this)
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

  private fun restore(saved: PlaybackCheckpoint) {
    val selected = saved.queue.firstOrNull { it.id == saved.currentId } ?: saved.queue.first()
    resolve(saved.queue, selected.id) { results ->
      restoring = false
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
          "play" -> play()
          "pause" -> true.also { pause() }
          "toggle" -> if (togglePauses(player.playWhenReady, player.playbackState == Player.STATE_ENDED, loading)) {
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
          else -> false
        }
        Bundle().apply { putBoolean("accepted", accepted) }
      }
    }
  }

  private fun queueCommand(action: String, args: Bundle): Boolean {
    val mediaIds = args.getStringArrayList("mediaIds") ?: return false
    val sources = args.getStringArrayList("sources") ?: return false
    if (mediaIds.isEmpty() || mediaIds.size != sources.size || mediaIds.size > MAX_QUEUE ||
        (action != "replace" && (loading || editing || queue.size + mediaIds.size > MAX_QUEUE))) return false
    val index = args.getInt("startIndex")
    if (index !in mediaIds.indices) return false
    if (mediaIds.any { it.isBlank() } || sources.any { it.isBlank() }) return false
    val refs = mediaIds.indices.map {
      QueueRef(UUID.randomUUID().toString(), MediaRef(mediaIds[it], sources[it]))
    }
    if (action == "replace") {
      // An explicit replacement supersedes pending preparation. Silence the previous item first.
      cancelPending()
      restoring = false
      cancelEdit()
      player.pause()
      failed.clear()
      resolve(refs, refs[index].id) { results ->
        restoredAt = null
        restoredPlayIntent = false
        replace(results, refs[index].id, 0, emptyList(), play = true)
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
    recoveryPending = false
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
      queue.removeAt(rawIdx)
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
    val play = player.playWhenReady
    if (wasCurrent) {
      error = null
      failed.clear()
    }
    val nextOrder = shuffle.cloneAndRemove(index, index + 1)
    queue.removeAt(index)
    revision++
    player.removeMediaItem(index)
    setShuffle(nextOrder)
    if (wasCurrent && player.playbackState != Player.STATE_ENDED) {
      current?.failure?.let { fail(it, play) }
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

  private fun play(): Boolean {
    val item = current ?: return false
    if (loading) return false
    if (player.playWhenReady && player.playbackState != Player.STATE_ENDED && error == null) return true
    val duration = player.duration.takeIf { it > 0 } ?: item.media?.metadata?.duration ?: C.TIME_UNSET
    val position = resumePosition(player.currentPosition, duration,
      replayOnResume || player.playbackState == Player.STATE_ENDED)
    failed.clear()
    stopped = false
    lastActivityElapsedMs = SystemClock.elapsedRealtime()
    resolve(listOf(item.ref), item.ref.id) { results ->
      if (current?.ref?.id != item.ref.id) return@resolve
      replayOnResume = false
      updateCurrent(results.single(), position)
      prepareCurrent(true)
    }
    return true
  }

  private fun prepareCurrent(play: Boolean) {
    val item = current ?: return publish()
    val failure = item.failure
    if (failure != null) {
      fail(failure, play)
      return
    }
    error = null
    if (player.playbackState == Player.STATE_IDLE) player.prepare()
    if (play) player.play() else player.pause()
    publish()
  }

  private fun updateCurrent(item: ResolvedItem, position: Long) {
    val index = player.currentMediaItemIndex
    if (queue[index] == item && player.currentPosition == position) return
    val prior = queue[index]
    queue[index] = item
    if (prior != item) {
      revision++
      player.replaceMediaItem(index, item.item())
    }
    player.seekTo(index, position)
  }

  private fun cancelPending() {
    operation++
    loading = false
    recoveryPending = false
  }

  private fun stop() {
    cancelPending()
    error = null
    stopped = true
    replayOnResume = false
    player.pause()
    if (current != null) player.seekTo(0)
    player.stop()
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
    failed.clear()
    restoredAt = null
    restoredPlayIntent = false
    wasPlaying = false
    lastActivityElapsedMs = 0L
    revision++
    player.clearMediaItems()
    setShuffle(ShuffleOrder.DefaultShuffleOrder(0))
    publish()
  }

  private fun seek(position: Long): Boolean {
    if (loading || !player.isCurrentMediaItemSeekable) return false
    val maximum = player.duration.takeIf { it != C.TIME_UNSET } ?: Long.MAX_VALUE
    replayOnResume = false
    player.seekTo(position.coerceIn(0, maximum))
    publish()
    return true
  }

  private fun previous(): Boolean {
    if (loading || current == null) return false
    if (player.isCurrentMediaItemSeekable && player.currentPosition >= PREVIOUS_RESTART_MS) return seek(0)
    val index = player.previousMediaItemIndex
    return if (index != C.INDEX_UNSET) select(queue.getOrNull(index)?.ref?.id) else seek(0)
  }

  private fun next(): Boolean = !loading && select(queue.getOrNull(player.nextMediaItemIndex)?.ref?.id)

  private fun select(id: String?): Boolean {
    if (loading) return false
    val index = queue.indexOfFirst { it.ref.id == id }
    if (index < 0) return false
    error = null
    stopped = false
    replayOnResume = false
    failed.clear()
    if (player.playWhenReady) lastActivityElapsedMs = SystemClock.elapsedRealtime()
    player.seekToDefaultPosition(index)
    prepareCurrent(player.playWhenReady)
    return true
  }

  private fun pause() {
    cancelPending()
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
    if (loading || closed || stopped) return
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
        if (closed || generation != operation || current?.ref?.id != item.ref.id || result == null) return@post
        val failure = result.failure
        if (failure != null && failure != unknownFailure && error != failure) {
          fail(failure, player.playWhenReady)
        } else if (failure == null && error?.blocksSource == true) {
          // A reconnect restores the item and position but leaves audio paused.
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

  override fun onPlayerError(failure: PlaybackException) {
    val item = current ?: return
    val play = player.playWhenReady
    val position = player.currentPosition
    player.pause()
    recoveryPending = true
    resolve(listOf(item.ref), item.ref.id) { results ->
      recoveryPending = false
      val updated = results.single()
      if (current?.ref?.id != item.ref.id) return@resolve publish()
      if (item.failure != null && updated.failure == null) {
        updateCurrent(updated, position)
        prepareCurrent(play)
      } else fail(updated.failure ?: failure.playbackFailure(), play)
    }
  }

  private fun fail(failure: PlaybackFailure, play: Boolean) {
    val item = current
    if (item != null) failed += item.ref.id
    if (play && !failure.blocksSource && item != null) {
      val sorted = if (player.shuffleModeEnabled) shuffledIndices().map { queue[it].ref.id }
        else queue.map { it.ref.id }
      val next = nextUnfailed(sorted, item.ref.id, failed, player.repeatMode == Player.REPEAT_MODE_ALL)
      if (next != null) {
        error = null
        player.seekToDefaultPosition(queue.indexOfFirst { it.ref.id == next })
        // Prepare the next placeholder so it gets the same authorization/error path as a native transition.
        if (player.playbackState == Player.STATE_IDLE) player.prepare()
        player.play()
        publish()
        return
      }
    }
    error = failure
    player.pause()
    player.stop()
    publish()
  }

  override fun onEvents(player: Player, events: Player.Events) {
    if (closed) return
    if (events.containsAny(Player.EVENT_TRACKS_CHANGED, Player.EVENT_PLAYBACK_STATE_CHANGED) &&
        player.playbackState == Player.STATE_READY && current != null && !recoveryPending &&
        !player.currentTracks.isTypeSelected(C.TRACK_TYPE_AUDIO)) {
      val failure = if (player.currentTracks.containsType(C.TRACK_TYPE_AUDIO)) decoderFailure else noAudio
      fail(failure, player.playWhenReady)
      return
    }
    val nowPlaying = player.isPlaying && player.currentTracks.isTypeSelected(C.TRACK_TYPE_AUDIO) && error == null
    if (nowPlaying != wasPlaying) {
      wasPlaying = nowPlaying
      lastActivityElapsedMs = SystemClock.elapsedRealtime()
    }
    if (nowPlaying) failed.clear()
    if (events.contains(Player.EVENT_IS_PLAYING_CHANGED)) {
      main.removeCallbacks(checkpoint)
      if (player.isPlaying) main.postDelayed(checkpoint, 5_000)
    }
    if (events.contains(Player.EVENT_MEDIA_ITEM_TRANSITION) && !loading && error == null) verifyActive()
    if (events.containsAny(Player.EVENT_POSITION_DISCONTINUITY, Player.EVENT_PLAY_WHEN_READY_CHANGED,
        Player.EVENT_MEDIA_ITEM_TRANSITION, Player.EVENT_REPEAT_MODE_CHANGED, Player.EVENT_SHUFFLE_MODE_ENABLED_CHANGED,
        Player.EVENT_PLAYBACK_STATE_CHANGED)) persist()
    stateChanged()
  }

  fun foregroundDenied() {
    cancelPending()
    fail(PlaybackFailure("backgroundStartDenied", "Open Tonsu Drive and press Play to start background playback."), false)
  }

  fun snapshot(): Bundle {
    val active = current
    val selected = player.currentTracks.isTypeSelected(C.TRACK_TYPE_AUDIO)
    val knownAudio = player.currentTracks.containsType(C.TRACK_TYPE_AUDIO)
    val position = player.currentPosition.coerceAtLeast(0)
    val playState = player.playbackState
    val failure = error
    val status = when {
      loading -> "loading"
      failure?.blocksSource == true -> "sourceUnavailable"
      failure != null -> "error"
      active == null || stopped -> "idle"
      playState == Player.STATE_BUFFERING && player.playWhenReady -> "buffering"
      playState == Player.STATE_BUFFERING -> "loading"
      playState == Player.STATE_ENDED -> "ended"
      player.isPlaying && selected -> "playing"
      playState == Player.STATE_READY && player.playWhenReady -> "ready"
      else -> "paused"
    }
    return Bundle().apply {
      putString("status", status)
      putString("mode", "audioOnly")
      putBundle("current", active?.summary())
      putBoolean("playing", player.isPlaying && selected && failure == null)
      putBoolean("playIntent", player.playWhenReady)
      putBoolean("togglePauses", togglePauses(player.playWhenReady, playState == Player.STATE_ENDED, loading))
      putBoolean("buffering", playState == Player.STATE_BUFFERING)
      putLong("position", position)
      val duration = player.duration.takeIf { it != C.TIME_UNSET } ?: active?.media?.metadata?.duration
      if (duration != null) putLong("duration", duration)
      val effective = effectiveIndices()
      val activeRawIndex = if (active == null) -1 else player.currentMediaItemIndex
      putInt("index", activeRawIndex)
      putInt("effectiveIndex", if (activeRawIndex < 0) -1 else effective.indexOf(activeRawIndex))
      putInt("queueSize", queue.size)
      putInt("queueRevision", revision)
      putBoolean("shuffle", player.shuffleModeEnabled)
      putInt("repeat", player.repeatMode)
      putBoolean("canSeek", !loading && player.isCurrentMediaItemSeekable)
      putBoolean("hasNext", player.hasNextMediaItem())
      putBoolean("hasPrevious", player.hasPreviousMediaItem() || player.isCurrentMediaItemSeekable)
      if (knownAudio || selected) putBoolean("hasAudio", knownAudio || selected)
      else if (failure == noAudio || playState == Player.STATE_READY) putBoolean("hasAudio", false)
      putBoolean("audioSelected", selected)
      putBoolean("videoDisabled", player.trackSelectionParameters.disabledTrackTypes.contains(C.TRACK_TYPE_VIDEO))
      putBoolean("videoSelected", player.currentTracks.isTypeSelected(C.TRACK_TYPE_VIDEO))
      if (restoredAt != null) putLong("restoredAt", restoredAt!!)
      putBoolean("restoredPlayIntent", restoredPlayIntent)
      putLong("lastActivityElapsedMs", lastActivityElapsedMs)
      if (failure != null) putBundle("error", Bundle().apply {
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
    putString("title", media?.metadata?.title ?: media?.filename)
    putString("artist", media?.metadata?.artist)
    putString("album", media?.metadata?.album)
    putString("kind", media?.kind?.value)
    if (media?.metadata?.artwork != null) putBoolean("artwork", media.metadata.artwork)
  }

  fun replyWhenReady(action: String, reply: () -> Unit) {
    if (waiting(action)) pendingReplies.add(action to reply) else reply()
  }

  private fun waiting(action: String): Boolean = when (action) {
    "state", "queue" -> restoring
    "play", "replace", "toggle" -> loading
    "append", "insert" -> editing
    else -> false
  }

  private fun stateChanged() {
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
    val state = PlaybackCheckpoint(queue.map { it.ref }, current?.ref?.id, player.currentPosition.coerceAtLeast(0),
      player.shuffleModeEnabled, shuffledIndices(), player.repeatMode, 0, player.playWhenReady,
      ended = replayOnResume || player.playbackState == Player.STATE_ENDED)
    if (state == lastCheckpoint) return
    lastCheckpoint = state
    store.save(state.copy(updatedAt = System.currentTimeMillis()))
  }

  fun close() {
    persist()
    closed = true
    pendingReplies.forEach { it.second() }
    pendingReplies.clear()
    main.removeCallbacksAndMessages(null)
    player.removeListener(this)
    worker.execute { resolver.close() }
    worker.shutdown()
  }
}

private fun PlaybackException.playbackFailure(): PlaybackFailure = when (errorCode) {
  PlaybackException.ERROR_CODE_IO_NO_PERMISSION -> permissionDenied
  PlaybackException.ERROR_CODE_IO_FILE_NOT_FOUND -> missingMedia
  PlaybackException.ERROR_CODE_PARSING_CONTAINER_MALFORMED,
  PlaybackException.ERROR_CODE_PARSING_CONTAINER_UNSUPPORTED,
  PlaybackException.ERROR_CODE_DECODING_FORMAT_UNSUPPORTED -> unsupportedMedia
  PlaybackException.ERROR_CODE_DECODER_INIT_FAILED,
  PlaybackException.ERROR_CODE_DECODING_FAILED,
  PlaybackException.ERROR_CODE_DECODING_FORMAT_EXCEEDS_CAPABILITIES -> decoderFailure
  else -> unknownFailure
}
