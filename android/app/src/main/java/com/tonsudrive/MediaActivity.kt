package com.tonsudrive

import android.app.ActivityManager
import android.content.Intent
import android.os.Bundle
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.bridge.Arguments
import com.facebook.react.defaults.DefaultReactActivityDelegate
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/** A second React root in the existing process and React host, never the launcher root. */
abstract class MediaActivity : MainActivity() {
  abstract val mediaKind: String
  private var initialOptions: Bundle? = null

  override fun getMainComponentName(): String = "TonsuDriveMedia"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    object : DefaultReactActivityDelegate(this@MediaActivity, mainComponentName) {
      override fun getLaunchOptions(): Bundle =
        initialOptions ?: windowLaunchOptions().apply { putAll(routeOptions(this@MediaActivity.intent)) }
          .also { initialOptions = it }
    }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setTaskDescription(ActivityManager.TaskDescription(
      if (mediaKind == "music") "Tonsu Music" else "Tonsu Video",
      if (mediaKind == "music") R.drawable.ic_tonsu_music_task else R.drawable.ic_tonsu_video_task,
    ))
    intent.removeExtra(ROUTE_TOKEN)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    if (intent.hasExtra(ROUTE_TOKEN)) {
      reactHost?.currentReactContext?.emitDeviceEvent("TonsuMediaRoute", Arguments.fromBundle(routeOptions(intent)))
    }
    intent.removeExtra(ROUTE_TOKEN)
    setIntent(intent)
  }

  private fun routeOptions(intent: Intent): Bundle = Bundle().apply {
    putString("kind", mediaKind)
    val requested = intent.getStringExtra(ROUTE_TOKEN)?.let(requests::remove)
    if (requested != null) putAll(requested)
  }

  companion object {
    private const val ROUTE_TOKEN = "com.tonsudrive.route.token"
    private val requests = ConcurrentHashMap<String, Bundle>()

    fun requestIntent(intent: Intent, options: Bundle): Intent {
      val token = UUID.randomUUID().toString()
      requests[token] = options
      return intent.putExtra(ROUTE_TOKEN, token)
    }
  }
}

class MusicActivity : MediaActivity() { override val mediaKind = "music" }
class VideoActivity : MediaActivity() { override val mediaKind = "video" }
