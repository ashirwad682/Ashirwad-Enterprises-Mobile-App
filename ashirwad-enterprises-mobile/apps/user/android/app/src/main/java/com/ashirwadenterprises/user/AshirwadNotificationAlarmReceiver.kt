package com.ashirwadenterprises.user

import android.app.AlarmManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobScheduler
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.SystemClock
import java.util.concurrent.Executors

class AshirwadNotificationAlarmReceiver : BroadcastReceiver() {

  override fun onReceive(context: Context, intent: Intent?) {
    val appCtx = context.applicationContext
    val action = intent?.action ?: ACTION_POLL_NOTIFICATIONS

    if (action == Intent.ACTION_BOOT_COMPLETED ||
      action == ACTION_QUICKBOOT_POWERON ||
      action == Intent.ACTION_MY_PACKAGE_REPLACED
    ) {
      ensureScheduledFromPrefs(appCtx)
    }

    if (!AshirwadNotificationPrefs.isPushEnabled(appCtx) ||
      AshirwadNotificationPrefs.getUserId(appCtx).isBlank()
    ) {
      cancelAll(appCtx)
      return
    }

    val pendingResult = goAsync()
    executor.execute {
      try {
        AshirwadNotificationSyncEngine.syncNow(appCtx)
      } catch (_: Exception) {
      } finally {
        try {
          scheduleNextAlarm(appCtx, POLL_INTERVAL_MS)
        } catch (_: Exception) {}
        try {
          pendingResult.finish()
        } catch (_: Exception) {}
      }
    }
  }

  companion object {
    const val ACTION_POLL_NOTIFICATIONS = "com.ashirwadenterprises.user.ACTION_POLL_NOTIFICATIONS"
    private const val ACTION_QUICKBOOT_POWERON = "android.intent.action.QUICKBOOT_POWERON"
    private const val REQUEST_CODE_ALARM = 41092
    private const val JOB_ID_BG_NOTIFS = 41093
    private const val POLL_INTERVAL_MS = 60_000L
    private const val JOB_INTERVAL_MS = 15L * 60L * 1000L
    private val executor = Executors.newSingleThreadExecutor()

    private fun alarmPendingIntent(context: Context): PendingIntent {
      val intent = Intent(context.applicationContext, AshirwadNotificationAlarmReceiver::class.java).apply {
        action = ACTION_POLL_NOTIFICATIONS
      }
      val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      return PendingIntent.getBroadcast(context.applicationContext, REQUEST_CODE_ALARM, intent, flags)
    }

    fun scheduleNextAlarm(context: Context, delayMs: Long = POLL_INTERVAL_MS) {
      val appCtx = context.applicationContext
      if (!AshirwadNotificationPrefs.isPushEnabled(appCtx) ||
        AshirwadNotificationPrefs.getUserId(appCtx).isBlank()
      ) {
        return
      }
      val am = appCtx.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
      val triggerAt = SystemClock.elapsedRealtime() + delayMs
      val pi = alarmPendingIntent(appCtx)
      am.cancel(pi)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi)
      } else {
        am.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi)
      }
    }

    fun schedulePersistentJob(context: Context) {
      val appCtx = context.applicationContext
      if (!AshirwadNotificationPrefs.isPushEnabled(appCtx) ||
        AshirwadNotificationPrefs.getUserId(appCtx).isBlank()
      ) {
        return
      }
      val js = appCtx.getSystemService(Context.JOB_SCHEDULER_SERVICE) as? JobScheduler ?: return
      val existing = js.allPendingJobs.any { it.id == JOB_ID_BG_NOTIFS }
      if (existing) return

      val component = ComponentName(appCtx, AshirwadNotificationJobService::class.java)
      val job = JobInfo.Builder(JOB_ID_BG_NOTIFS, component)
        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
        .setPeriodic(JOB_INTERVAL_MS)
        .setPersisted(true)
        .build()
      js.schedule(job)
    }

    fun ensureScheduledFromPrefs(context: Context) {
      val appCtx = context.applicationContext
      if (AshirwadNotificationPrefs.isPushEnabled(appCtx) &&
        AshirwadNotificationPrefs.getUserId(appCtx).isNotBlank()
      ) {
        AshirwadNotificationSyncEngine.ensureChannel(appCtx)
        scheduleNextAlarm(appCtx, POLL_INTERVAL_MS)
        schedulePersistentJob(appCtx)
      } else {
        cancelAll(appCtx)
      }
    }

    fun cancelAll(context: Context) {
      val appCtx = context.applicationContext
      try {
        val am = appCtx.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
        am?.cancel(alarmPendingIntent(appCtx))
      } catch (_: Exception) {}
      try {
        val js = appCtx.getSystemService(Context.JOB_SCHEDULER_SERVICE) as? JobScheduler
        js?.cancel(JOB_ID_BG_NOTIFS)
      } catch (_: Exception) {}
    }
  }
}
