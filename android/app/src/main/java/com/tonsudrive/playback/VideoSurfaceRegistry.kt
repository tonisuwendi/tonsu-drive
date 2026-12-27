package com.tonsudrive.playback

import android.view.Surface
import androidx.media3.common.text.Cue
import java.util.concurrent.atomic.AtomicLong

/**
 * Process-local main-looper bridge between TonsuVideoSurfaceView and the single
 * TonsuPlaybackService-owned PlaybackEngine.
 *
 * Surface ownership is kept strictly internal to the app process and is never
 * exposed through MediaSession commands to untrusted external controllers.
 */
internal object VideoSurfaceRegistry {
  internal interface Listener {
    fun videoSeekAnchor(): VideoSeekAnchor?
    fun commitVideoSeek(anchor: VideoSeekAnchor, position: Long): Boolean
    fun onSurfaceAvailable(surface: Surface)
    fun onSurfaceUnavailable(surface: Surface?, hostPaused: Boolean)
  }

  private val nextOwnerId = AtomicLong(1L)
  private val ownership = SurfaceOwnershipTracker()
  private var activeSurface: Surface? = null
  private var sizeObserver: ((width: Int, height: Int, pixelRatio: Float) -> Unit)? = null
  private var presentationObserver: ((String?, Long) -> Unit)? = null
  private var frameObscuredObserver: ((Boolean) -> Unit)? = null
  private var cueObserver: ((List<Cue>) -> Unit)? = null
  private var ownerRevoked: (() -> Unit)? = null
  private var listener: Listener? = null
  private var interactiveEntry: String? = null
  private var generation = 0L
  private var cues = emptyList<Cue>()
  private var frameObscured = false
  private var lastVideoWidth = 0
  private var lastVideoHeight = 0
  private var lastPixelRatio = 1f

  fun allocateOwnerId(): Long = nextOwnerId.getAndIncrement()

  val isSurfaceReady: Boolean
    get() = ownership.surfaceReady && activeSurface?.isValid == true

  val currentSurface: Surface?
    get() = activeSurface?.takeIf { ownership.surfaceReady && it.isValid }

  fun bindEngine(engineListener: Listener) {
    listener = engineListener
    val surface = currentSurface
    if (surface != null) {
      engineListener.onSurfaceAvailable(surface)
    }
  }

  fun unbindEngine(engineListener: Listener) {
    if (listener === engineListener) {
      listener = null
      publishPresentation(null, generation)
      publishCues(emptyList())
    }
  }

  fun claimOwner(
    ownerId: Long,
    onVideoSize: (width: Int, height: Int, pixelRatio: Float) -> Unit,
    onPresentation: (String?, Long) -> Unit,
    onCues: (List<Cue>) -> Unit,
    onFrameObscured: (Boolean) -> Unit,
    onRevoked: () -> Unit,
  ): Boolean {
    if ((ownership.activeOwnerId ?: ownerId) > ownerId) return false
    val previousSurface = activeSurface
    val changed = ownership.claim(ownerId)
    if (changed) ownerRevoked?.invoke()
    sizeObserver = onVideoSize
    presentationObserver = onPresentation
    cueObserver = onCues
    frameObscuredObserver = onFrameObscured
    ownerRevoked = onRevoked
    if (changed && previousSurface != null) {
      activeSurface = null
      listener?.onSurfaceUnavailable(previousSurface, hostPaused = false)
    }
    onVideoSize(lastVideoWidth, lastVideoHeight, lastPixelRatio)
    onPresentation(interactiveEntry.takeIf { isSurfaceReady }, generation)
    onCues(if (isSurfaceReady) cues else emptyList())
    onFrameObscured(frameObscured)
    return true
  }

  fun onSurfaceCreated(ownerId: Long, surface: Surface) {
    if (!surface.isValid) return
    if (ownership.activeOwnerId == ownerId && activeSurface === surface && isSurfaceReady) return
    if (!ownership.onSurfaceCreated(ownerId)) return
    activeSurface = surface
    listener?.onSurfaceAvailable(surface)
  }

  fun onSurfaceDestroyed(ownerId: Long, surface: Surface?) {
    val wasReady = ownership.onSurfaceDestroyed(ownerId)
    if (!wasReady) return
    val cleared = activeSurface ?: surface
    activeSurface = null
    listener?.onSurfaceUnavailable(cleared, hostPaused = false)
  }

  fun onHostPause(ownerId: Long) {
    if (ownership.activeOwnerId != ownerId) return
    val cleared = activeSurface
    ownership.onSurfaceDestroyed(ownerId)
    activeSurface = null
    listener?.onSurfaceUnavailable(cleared, hostPaused = true)
  }

  fun releaseOwner(ownerId: Long) {
    val wasActive = ownership.activeOwnerId == ownerId
    val cleared = if (wasActive) activeSurface else null
    val wasReady = ownership.release(ownerId)
    if (wasActive) {
      activeSurface = null
      sizeObserver = null
      presentationObserver = null
      cueObserver = null
      frameObscuredObserver = null
      ownerRevoked = null
      if (wasReady || cleared != null) {
        listener?.onSurfaceUnavailable(cleared, hostPaused = false)
      }
    }
  }

  fun ownsSurface(ownerId: Long) = ownership.activeOwnerId == ownerId && isSurfaceReady

  fun seekAnchor(ownerId: Long): VideoSeekAnchor? =
    if (ownsSurface(ownerId)) listener?.videoSeekAnchor() else null

  fun commitSeek(ownerId: Long, anchor: VideoSeekAnchor, position: Long): Boolean =
    ownsSurface(ownerId) &&
      listener?.commitVideoSeek(anchor, position) == true

  fun publishPresentation(entryId: String?, itemGeneration: Long) {
    if (interactiveEntry == entryId && generation == itemGeneration) return
    interactiveEntry = entryId
    generation = itemGeneration
    presentationObserver?.invoke(entryId, generation)
  }

  fun publishCues(next: List<Cue>) {
    if (cues == next) return
    cues = next
    cueObserver?.invoke(next)
  }

  fun publishFrameObscured(obscured: Boolean) {
    if (frameObscured == obscured) return
    frameObscured = obscured
    frameObscuredObserver?.invoke(obscured)
  }

  fun publishVideoSize(width: Int, height: Int, pixelRatio: Float) {
    lastVideoWidth = width
    lastVideoHeight = height
    lastPixelRatio = pixelRatio
    sizeObserver?.invoke(width, height, pixelRatio)
  }
}
