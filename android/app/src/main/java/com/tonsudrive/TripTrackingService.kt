package com.tonsudrive

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder

class TripTrackingService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val pipeline = GpsPipeline.get(this)
    try {
      val notification = notification()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        startForeground(1720, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
      } else {
        startForeground(1720, notification)
      }
      pipeline.onServiceStarted(this)
    } catch (_: RuntimeException) {
      pipeline.onServiceFailed()
      stopSelf(startId)
    }
    // After a process kill, resume the stored trip when the user next opens the launcher.
    return START_NOT_STICKY
  }

  private fun notification(): Notification {
    val channel = "trip_tracking"
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      getSystemService(NotificationManager::class.java).createNotificationChannel(
        NotificationChannel(channel, "Trip recording", NotificationManager.IMPORTANCE_LOW),
      )
      Notification.Builder(this, channel)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(this).setPriority(Notification.PRIORITY_LOW)
    }
    val open = Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return builder.setSmallIcon(R.drawable.ic_trip_tracking)
      .setContentTitle("Tonsu Drive is recording a trip")
      .setContentText("Uses GPS while you’re away from the dashboard")
      .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE))
      .setOnlyAlertOnce(true)
      .setOngoing(true)
      .build()
  }

  override fun onDestroy() {
    GpsPipeline.get(this).onServiceDestroyed(this)
    super.onDestroy()
  }
}
