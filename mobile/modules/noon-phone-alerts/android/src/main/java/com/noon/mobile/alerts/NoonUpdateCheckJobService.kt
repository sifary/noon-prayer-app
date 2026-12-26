package com.noon.mobile.alerts

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.util.Log

/**
 * Phase 7: Weekly JobScheduler job checking Google Play In-App Updates once every 7 days.
 * Runs only with network available, never wakes during Doze, zero servers or analytics.
 */
class NoonUpdateCheckJobService : JobService() {

    companion object {
        private const val TAG = "NoonUpdateJob"
        const val JOB_ID_UPDATE_CHECK = 6842
        private const val SEVEN_DAYS_MS = 7L * 24L * 3_600_000L

        fun ensureScheduled(context: Context) {
            val js = context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as? JobScheduler ?: return
            if (js.getPendingJob(JOB_ID_UPDATE_CHECK) != null) return
            val info = JobInfo.Builder(
                JOB_ID_UPDATE_CHECK,
                ComponentName(context, NoonUpdateCheckJobService::class.java)
            )
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(SEVEN_DAYS_MS)
                .setPersisted(true)
                .build()
            val res = runCatching { js.schedule(info) }.getOrDefault(JobScheduler.RESULT_FAILURE)
            Log.i(TAG, "Scheduled weekly Play update check job (result=$res)")
        }
    }

    override fun onStartJob(params: JobParameters?): Boolean {
        NoonUpdateManager.checkPlayUpdateAndNotifyIfAllowed(applicationContext) {
            jobFinished(params, false)
        }
        return true
    }

    override fun onStopJob(params: JobParameters?): Boolean = false
}
