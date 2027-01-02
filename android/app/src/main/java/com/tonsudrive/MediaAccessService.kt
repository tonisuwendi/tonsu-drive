package com.tonsudrive

import android.service.notification.NotificationListenerService

/** Only listener lifecycle is used. Notification contents are never read. */
class MediaAccessService : NotificationListenerService() {
  override fun onListenerConnected() { changes.toList().forEach { it() } }
  override fun onListenerDisconnected() { changes.toList().forEach { it() } }
  override fun onDestroy() { changes.toList().forEach { it() }; super.onDestroy() }
  companion object {
    val changes = mutableSetOf<() -> Unit>()
  }
}
