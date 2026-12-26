package com.tonsudrive.playback

import android.view.Surface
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
    fun onSurfaceAvailable(surface: Surface)
    fun onSurfaceUnavailable(surface: Surface?, hostPaused: Boolean)
  }

  private val nextOwnerId = AtomicLong(1L)
  private val ownership = SurfaceOwnershipTracker()
  private var activeSurface: Surface? = null
  private var sizeObserver: ((width: Int, height: Int, pixelRatio: Float) -> Unit)? = null
  private var listener: Listener? = null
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
    }
  }

  fun claimOwner(
    ownerId: Long,
    onVideoSize: (width: Int, height: Int, pixelRatio: Float) -> Unit,
  ) {
    val previousSurface = activeSurface
    val changed = ownership.claim(ownerId)
    sizeObserver = onVideoSize
    if (changed && previousSurface != null) {
      activeSurface = null
      listener?.onSurfaceUnavailable(previousSurface, hostPaused = false)
    }
    if (lastVideoWidth > 0 && lastVideoHeight > 0) {
      onVideoSize(lastVideoWidth, lastVideoHeight, lastPixelRatio)
    }
  }

  fun onSurfaceCreated(ownerId: Long, surface: Surface) {
    if (!surface.isValid) return
    if (!ownership.onSurfaceCreated(ownerId)) return
    activeSurface = surface
    listener?.onSurfaceAvailable(surface)
  }

  fun onSurfaceDestroyed(ownerId: Long, surface: Surface?) {
    val wasReady = ownership.onSurfaceDestroyed(ownerId)
    if (!wasReady && activeSurface !== surface) return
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
      if (wasReady || cleared != null) {
        listener?.onSurfaceUnavailable(cleared, hostPaused = false)
      }
    }
  }

  fun publishVideoSize(width: Int, height: Int, pixelRatio: Float) {
    lastVideoWidth = width
    lastVideoHeight = height
    lastPixelRatio = pixelRatio
    sizeObserver?.invoke(width, height, pixelRatio)
  }
}
