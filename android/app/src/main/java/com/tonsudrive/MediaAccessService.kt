package com.tonsudrive

import android.service.notification.NotificationListenerService

/** Only listener lifecycle is used. Notification contents are never read. */
class MediaAccessService : NotificationListenerService() {
  override fun onListenerConnected() { connected = true; changes.toList().forEach { it() } }
  override fun onListenerDisconnected() { connected = false; changes.toList().forEach { it() } }
  override fun onDestroy() { connected = false; changes.toList().forEach { it() }; super.onDestroy() }
  companion object {
    var connected = false
    val changes = mutableSetOf<() -> Unit>()
  }
}
