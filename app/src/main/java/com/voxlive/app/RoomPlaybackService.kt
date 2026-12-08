package com.voxlive.app

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder

/** Keeps an explicitly joined audio session alive while its activity is backgrounded. */
class RoomPlaybackService : Service() {
    companion object {
        private const val CHANNEL = "voxlive_room_playback"
        private const val STOP = "com.voxlive.app.STOP_ROOM_PLAYBACK"
        internal var disconnect: (() -> Unit)? = null
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == STOP || disconnect == null) {
            disconnect?.invoke()
            stopSelf()
            return START_NOT_STICKY
        }
        if (Build.VERSION.SDK_INT >= 26) getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(CHANNEL,"VOXLİVE sesli oda",NotificationManager.IMPORTANCE_LOW)
        )
        val stop = PendingIntent.getService(this,0,Intent(this,javaClass).setAction(STOP),
            PendingIntent.FLAG_IMMUTABLE)
        val open = PendingIntent.getActivity(this,0,Intent(this,MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_IMMUTABLE)
        @Suppress("DEPRECATION")
        val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this,CHANNEL) else Notification.Builder(this)
        val notification = builder
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle("VOXLİVE sesli oda")
            .setContentText("Ses bağlantısı arka planda açık.")
            .setContentIntent(open)
            .setOngoing(true)
            .addAction(Notification.Action.Builder(null,"Odadan ayrıl",stop).build())
            .build()
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                val microphone = if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) ==
                    PackageManager.PERMISSION_GRANTED) ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE else 0
                startForeground(678,notification,ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK or microphone)
            } else {
                startForeground(678,notification)
            }
        } catch (_: SecurityException) {
            disconnect?.invoke()
            stopSelf()
        }
        return START_NOT_STICKY
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        disconnect?.invoke()
        stopSelf()
    }

    override fun onDestroy() {
        disconnect?.invoke()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
