package com.ashirwadenterprises.user

import android.app.job.JobParameters
import android.app.job.JobService
import java.util.concurrent.Executors

class AshirwadNotificationJobService : JobService() {
  private val executor = Executors.newSingleThreadExecutor()

  override fun onStartJob(params: JobParameters?): Boolean {
    executor.execute {
      try {
        AshirwadNotificationSyncEngine.syncNow(applicationContext)
      } catch (_: Exception) {
      } finally {
        try {
          AshirwadNotificationAlarmReceiver.ensureScheduledFromPrefs(applicationContext)
        } catch (_: Exception) {}
        jobFinished(params, false)
      }
    }
    return true
  }

  override fun onStopJob(params: JobParameters?): Boolean {
    return true
  }
}
