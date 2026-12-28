package com.tonsudrive.playback

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.Process
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.ForwardingSimpleBasePlayer
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.ContentDataSource
import androidx.media3.datasource.DataSource
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.mediacodec.MediaCodecSelector
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy
import androidx.media3.exoplayer.upstream.LoadErrorHandlingPolicy
import androidx.media3.extractor.DefaultExtractorsFactory
import androidx.media3.extractor.mp4.FragmentedMp4Extractor
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionCommands
import androidx.media3.session.SessionResult
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import com.google.common.util.concurrent.SettableFuture
import com.tonsudrive.MusicActivity
import com.tonsudrive.VideoActivity
import com.tonsudrive.BuildConfig
import com.tonsudrive.PerformanceDiagnostics

internal val playbackCommand = SessionCommand("com.tonsudrive.playback.COMMAND", Bundle.EMPTY)
internal val playbackSnapshot = SessionCommand("com.tonsudrive.playback.SNAPSHOT", Bundle.EMPTY)

@UnstableApi
class TonsuPlaybackService : MediaSessionService() {
  private val main = Handler(Looper.getMainLooper())
  private var session: MediaSession? = null
  private var sessionRoute: String? = null
  private lateinit var engine: PlaybackEngine
  private lateinit var player: ExoPlayer
  private val observers = mutableSetOf<MediaSession.ControllerInfo>()
  private val progress = Runnable { broadcastProgress() }
  private var refreshSessionRecovery: (() -> Unit)? = null
  private val update = Runnable {
    refreshSessionRecovery?.invoke()
    broadcast()
  }
  private val storage = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = engine.verifyActive()
  }

  override fun onCreate() {
    super.onCreate()
    // Enable mfra/sidx seek-map parsing so fragmented local MP4 files (e.g. FFmpeg/YouTube fMP4
    // with mvhd.duration=0 and trailing mfra tables) report accurate runtime duration and seeking.
    val extractors = DefaultExtractorsFactory()
      .setFragmentedMp4ExtractorFlags(
        FragmentedMp4Extractor.FLAG_READ_MFRA_FOR_SEEK_MAP or
          FragmentedMp4Extractor.FLAG_MERGE_FRAGMENTED_SIDX,
      )
    val renderers = DefaultRenderersFactory(this).setEnableDecoderFallback(true)
    if (Build.HARDWARE in listOf("ranchu", "goldfish")) {
      // The emulator's Goldfish AVC decoder can fail while flushing after seeks.
      // Prefer Android's software decoder for ordinary AVC on the emulator.
      renderers.setMediaCodecSelector { mimeType, secure, tunneling ->
        val decoders = MediaCodecSelector.DEFAULT.getDecoderInfos(mimeType, secure, tunneling)
        if (mimeType == MimeTypes.VIDEO_H264 && !secure && !tunneling) {
          decoders.sortedBy { !it.softwareOnly }
        } else decoders
      }
    }
    player = ExoPlayer.Builder(this, renderers)
      .setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA)
        .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(), true)
      .setHandleAudioBecomingNoisy(true)
      .setMaxSeekToPreviousPositionMs(PREVIOUS_RESTART_MS)
      .setWakeMode(C.WAKE_MODE_LOCAL)
      // This engine serves only catalog content URIs. Even an internal bug cannot open an HTTP URL.
      .setMediaSourceFactory(DefaultMediaSourceFactory(DataSource.Factory { ContentDataSource(this) }, extractors)
        .setLoadErrorHandlingPolicy(object : DefaultLoadErrorHandlingPolicy(0) {
          // Catalog content is local. Route failed reads to the occurrence-level retry budget.
          override fun getRetryDelayMsFor(loadErrorInfo: LoadErrorHandlingPolicy.LoadErrorInfo) = C.TIME_UNSET
        }))
      .build()
    player.trackSelectionParameters = player.trackSelectionParameters.buildUpon()
      .setTrackTypeDisabled(C.TRACK_TYPE_VIDEO, true)
      .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true)
      .build()
    engine = PlaybackEngine(applicationContext, player) {
      main.removeCallbacks(update)
      main.post(update)
    }
    val initialRoute = engine.snapshot().getString("requestedMode") ?: "audioOnly"
    sessionRoute = initialRoute
    val activity = mediaActivityIntent(initialRoute)
    val transport = object : ForwardingSimpleBasePlayer(player) {
      private var publishedFailure: PlaybackException? = null
      private var publishedRecovery = false

      override fun getState(): State {
        val state = super.getState()
        val failure = engine.sessionFailureMessage()
        if (publishedFailure?.message != failure) {
          publishedFailure = failure?.let { PlaybackException(it, null, PlaybackException.ERROR_CODE_UNSPECIFIED) }
        }
        publishedRecovery = engine.isRecoveringWithPlayIntent
        if (publishedRecovery) {
          return state.buildUpon().setPlayerError(null)
            .setPlaybackState(Player.STATE_BUFFERING)
            .setPlayWhenReady(true, Player.PLAY_WHEN_READY_CHANGE_REASON_USER_REQUEST)
            .build()
        }
        if (state.playbackState != Player.STATE_IDLE || (state.playerError == null && publishedFailure == null)) {
          return state
        }
        // Keep transport commands available and publish only the engine's settled, safe message.
        return state.buildUpon().setPlayerError(publishedFailure).build()
      }

      fun refreshRecovery() {
        if (publishedFailure?.message != engine.sessionFailureMessage() ||
          publishedRecovery != engine.isRecoveringWithPlayIntent) invalidateState()
      }

      override fun handleSetPlayWhenReady(playWhenReady: Boolean): ListenableFuture<*> {
        engine.systemPlayIntent(playWhenReady)
        return Futures.immediateVoidFuture()
      }

      override fun handleStop(): ListenableFuture<*> {
        engine.systemStop()
        return Futures.immediateVoidFuture()
      }

      override fun handleSeek(mediaItemIndex: Int, positionMs: Long, seekCommand: Int): ListenableFuture<*> {
        when (seekCommand) {
          Player.COMMAND_SEEK_TO_PREVIOUS, Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM -> engine.systemSkip(true)
          Player.COMMAND_SEEK_TO_NEXT, Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM -> engine.systemSkip(false)
          else -> return super.handleSeek(mediaItemIndex, positionMs, seekCommand)
        }
        return Futures.immediateVoidFuture()
      }
    }
    refreshSessionRecovery = transport::refreshRecovery
    session = MediaSession.Builder(this, transport).setId("tonsudrive-local-playback")
      .setSessionActivity(activity).setCallback(callback).build()
    if (BuildConfig.DEBUG) PerformanceDiagnostics.playback = {
      val state = engine.snapshot()
      Bundle().apply {
        putBoolean("service", true)
        putInt("players", 1)
        putBoolean("session", session != null)
        val item = state.getBundle("current")
        putString("mediaKind", item?.getString("kind"))
        putString("mediaSource", when {
          item?.getString("sourceId")?.startsWith("volume") == true -> "Android shared storage"
          item?.getString("sourceId")?.startsWith("tree") == true -> "Authorized folder"
          else -> null
        })
        putString("mode", state.getString("mode"))
        putString("status", state.getString("status"))
        putBoolean("surface", VideoSurfaceRegistry.currentSurface != null)
        putBoolean("videoSelected", state.getBoolean("videoSelected"))
        putBoolean("videoEnabled", !state.getBoolean("videoDisabled"))
        putBoolean("audioSelected", state.getBoolean("audioSelected"))
        putInt("queue", state.getInt("queueSize"))
      }
    }
    setListener(object : Listener {
      override fun onForegroundServiceStartNotAllowedException() {
        engine.foregroundDenied()
      }
    })
    val filter = IntentFilter().apply {
      addAction(Intent.ACTION_MEDIA_MOUNTED)
      addAction(Intent.ACTION_MEDIA_UNMOUNTED)
      addAction(Intent.ACTION_MEDIA_EJECT)
      addAction(Intent.ACTION_MEDIA_REMOVED)
      addAction(Intent.ACTION_MEDIA_BAD_REMOVAL)
      addDataScheme("file")
    }
    if (Build.VERSION.SDK_INT >= 33) registerReceiver(storage, filter, Context.RECEIVER_EXPORTED)
    else registerReceiver(storage, filter)
  }

  override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? =
    session?.takeIf { allowed(it, controllerInfo) }

  private fun internal(controller: MediaSession.ControllerInfo) = controller.uid == Process.myUid()

  private fun allowed(session: MediaSession, controller: MediaSession.ControllerInfo) =
    internal(controller) || controller.isTrusted || session.isMediaNotificationController(controller) ||
      session.isAutomotiveController(controller)

  private val callback = object : MediaSession.Callback {
    override fun onConnectAsync(session: MediaSession, controller: MediaSession.ControllerInfo):
      ListenableFuture<MediaSession.ConnectionResult> {
      if (!allowed(session, controller)) return Futures.immediateFuture(MediaSession.ConnectionResult.reject())
      val commands = SessionCommands.Builder()
      if (internal(controller)) commands.add(playbackCommand)
      val transport = Player.Commands.Builder().addAll(
        Player.COMMAND_PLAY_PAUSE, Player.COMMAND_PREPARE, Player.COMMAND_STOP,
        Player.COMMAND_SEEK_IN_CURRENT_MEDIA_ITEM, Player.COMMAND_SEEK_TO_DEFAULT_POSITION,
        Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM, Player.COMMAND_SEEK_TO_PREVIOUS,
        Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM, Player.COMMAND_SEEK_TO_NEXT,
        Player.COMMAND_GET_CURRENT_MEDIA_ITEM, Player.COMMAND_GET_TIMELINE, Player.COMMAND_GET_METADATA,
        Player.COMMAND_GET_AUDIO_ATTRIBUTES,
      ).build()
      return Futures.immediateFuture(MediaSession.ConnectionResult.AcceptedResultBuilder(session, controller)
        .setAvailableSessionCommands(commands.build()).setAvailablePlayerCommands(transport).build())
    }

    override fun onCustomCommand(session: MediaSession, controller: MediaSession.ControllerInfo,
      customCommand: SessionCommand, args: Bundle): ListenableFuture<SessionResult> {
      if (!internal(controller) || customCommand != playbackCommand) {
        return Futures.immediateFuture(SessionResult(SessionResult.RESULT_ERROR_PERMISSION_DENIED))
      }
      val action = args.getString("action").orEmpty()
      if (action == "subscribe") {
        val firstObserver = observers.isEmpty()
        observers.add(controller)
        engine.verifyActive()
        if (firstObserver && player.isPlaying) scheduleProgress()
        val response = SettableFuture.create<SessionResult>()
        engine.replyWhenReady("state") {
          response.set(SessionResult(SessionResult.RESULT_SUCCESS, engine.snapshot()))
        }
        return response
      }
      val response = SettableFuture.create<SessionResult>()
      if (action == "state" || action == "queue") {
        engine.replyWhenReady(action) { response.set(SessionResult(SessionResult.RESULT_SUCCESS, engine.command(args))) }
      } else {
        val extras = engine.command(args)
        if (extras.getBoolean("accepted")) {
          engine.replyWhenReady(action) { response.set(SessionResult(SessionResult.RESULT_SUCCESS, extras)) }
        } else response.set(SessionResult(SessionResult.RESULT_SUCCESS, extras))
      }
      return response
    }

    override fun onDisconnected(session: MediaSession, controller: MediaSession.ControllerInfo) {
      observers.remove(controller)
      if (observers.isEmpty()) main.removeCallbacks(progress)
    }
  }

  private fun broadcast() {
    main.removeCallbacks(progress)
    val state = engine.snapshot()
    val activeSession = session ?: return
    val route = state.getString("requestedMode") ?: "audioOnly"
    if (route != sessionRoute) {
      sessionRoute = route
      activeSession.setSessionActivity(mediaActivityIntent(route))
      triggerNotificationUpdate()
    }
    if (observers.isEmpty()) return
    for (controller in observers.toList()) activeSession.sendCustomCommand(controller, playbackSnapshot, state)
    if (state.getBoolean("playing")) scheduleProgress()
  }

  private fun mediaActivityIntent(mode: String): PendingIntent {
    val video = mode == "video"
    val target = if (video) VideoActivity::class.java else MusicActivity::class.java
    val intent = Intent(this, target).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return PendingIntent.getActivity(this, if (video) 2 else 1, intent,
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  }

  private fun broadcastProgress() {
    if (observers.isEmpty() || !player.isPlaying) return
    val activeSession = session ?: return
    val state = engine.progressSample() ?: return
    for (controller in observers.toList()) activeSession.sendCustomCommand(controller, playbackSnapshot, state)
    scheduleProgress()
  }

  private fun scheduleProgress() {
    main.removeCallbacks(progress)
    main.postDelayed(progress, 1500)
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    engine.persist()
    super.onTaskRemoved(rootIntent)
  }

  override fun onDestroy() {
    if (BuildConfig.DEBUG) PerformanceDiagnostics.playback = null
    unregisterReceiver(storage)
    main.removeCallbacksAndMessages(null)
    observers.clear()
    refreshSessionRecovery = null
    engine.close()
    session?.release()
    session = null
    player.release()
    super.onDestroy()
  }
}
