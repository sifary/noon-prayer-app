package com.noon.mobile.wearsync

import android.content.Context
import android.util.Log
import com.google.android.gms.tasks.Tasks
import com.google.android.gms.wearable.CapabilityClient
import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.MessageEvent
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable
import com.google.android.gms.wearable.WearableListenerService
import org.json.JSONObject
import java.util.concurrent.Executors

/**
 * Phase 5 Native Phone <-> Watch Bridge:
 * - C1: Pushes refreshed 30-day schedules to Wear OS directly from background native code
 *   without requiring React Native to be open.
 * - C4: Tracks whether a paired Wear OS watch has Noon installed and can post its own
 *   prayer alert notifications, so the phone suppresses bridging ONLY on prayer alerts
 *   when the watch handles them locally (and leaves bridging ON if watch cannot post).
 * - Watch-initiated location sync (`/noon/location`): latest confirmed place wins by timestamp,
 *   updating phone location & schedule even when the phone app is closed.
 */
object NoonPhoneWearBridge {
    private const val TAG = "NoonPhoneWearBridge"
    private const val PREFS_NAME = "noon_wear_sync_state"
    private const val KEY_WATCH_CAN_NOTIFY = "watch_can_post_notifications"
    private const val KEY_WATCH_MASTER_HAPTICS = "watch_master_haptics"
    private const val KEY_WATCH_STATUS_UPDATED_MS = "watch_status_updated_ms"
    private const val KEY_WATCH_CAPABLE_REACHABLE = "watch_capable_reachable"
    private const val KEY_WATCH_CAPABLE_CHECKED_MS = "watch_capable_checked_ms"
    private const val WATCH_STATUS_STALE_MS = 7L * 24L * 3_600_000L
    private const val WEAR_CAPABILITY_NAME = "noon_wear_app"
    private const val PATH_SCHEDULE = "/noon/schedule"

    private val bgExecutor = Executors.newSingleThreadExecutor()

    @JvmStatic
    fun pushScheduleToWatchAsync(context: Context, scheduleJson: String) {
        val appContext = context.applicationContext
        bgExecutor.execute {
            runCatching {
                val putRequest = PutDataMapRequest.create(PATH_SCHEDULE).apply {
                    dataMap.putString("json", scheduleJson)
                    dataMap.putLong("updatedAt", System.currentTimeMillis())
                }.asPutDataRequest().setUrgent()
                Tasks.await(Wearable.getDataClient(appContext).putDataItem(putRequest))
                Log.i(TAG, "Background native schedule pushed to Wear OS (/noon/schedule)")
            }.onFailure { err ->
                Log.w(TAG, "Background push to Wear OS skipped: ${err.message}")
            }
        }
    }

    @JvmStatic
    fun saveWatchAlertStatus(
        context: Context,
        canPostNotifications: Boolean,
        masterHapticsEnabled: Boolean,
        updatedAtMs: Long = System.currentTimeMillis()
    ) {
        context.applicationContext
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_WATCH_CAN_NOTIFY, canPostNotifications)
            .putBoolean(KEY_WATCH_MASTER_HAPTICS, masterHapticsEnabled)
            .putLong(KEY_WATCH_STATUS_UPDATED_MS, updatedAtMs)
            .putBoolean(KEY_WATCH_CAPABLE_REACHABLE, true)
            .putLong(KEY_WATCH_CAPABLE_CHECKED_MS, System.currentTimeMillis())
            .apply()
        refreshWatchReachabilityAsync(context)
    }

    @JvmStatic
    fun refreshWatchReachabilityAsync(context: Context) {
        val appContext = context.applicationContext
        runCatching {
            Wearable.getCapabilityClient(appContext)
                .getCapability(WEAR_CAPABILITY_NAME, CapabilityClient.FILTER_REACHABLE)
                .addOnSuccessListener { info ->
                    appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                        .edit()
                        .putBoolean(KEY_WATCH_CAPABLE_REACHABLE, info.nodes.isNotEmpty())
                        .putLong(KEY_WATCH_CAPABLE_CHECKED_MS, System.currentTimeMillis())
                        .apply()
                }
        }
    }

    /**
     * C4: Main-thread-safe check! Returns `true` ONLY when a paired Wear OS watch has Noon
     * installed (cached asynchronously — never calls `Tasks.await()` on the main thread),
     * has watch alerts active, and reported that it can post its own alert notifications.
     * When `false`, phone prayer alerts keep bridging ON so the watch still receives notifications.
     */
    @JvmStatic
    fun isWatchHandlingPrayerAlerts(context: Context): Boolean {
        val appContext = context.applicationContext
        val sp = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val canNotify = sp.getBoolean(KEY_WATCH_CAN_NOTIFY, false)
        val watchAlertsEnabled = sp.getBoolean(KEY_WATCH_MASTER_HAPTICS, true)
        val reachable = sp.getBoolean(KEY_WATCH_CAPABLE_REACHABLE, false)
        val updatedMs = sp.getLong(KEY_WATCH_STATUS_UPDATED_MS, 0L)
        val freshEnough = updatedMs > 0L && (System.currentTimeMillis() - updatedMs) <= WATCH_STATUS_STALE_MS
        // Refresh reachability asynchronously for subsequent notifications (zero main-thread block)
        refreshWatchReachabilityAsync(appContext)
        return canNotify && watchAlertsEnabled && reachable && freshEnough
    }
}

/**
 * Background WearableListenerService on the Phone receiving:
 * - `/noon/watch/status`: watch notification capability & alert toggle state (C4)
 * - `/noon/location`: watch-confirmed zone change (`Guna Kulai`), updating phone if newer by timestamp
 */
class PhoneWearListenerService : WearableListenerService() {

    companion object {
        private const val TAG = "NoonPhoneWearListener"
        private const val PATH_WATCH_STATUS = "/noon/watch/status"
        private const val PATH_LOCATION = "/noon/location"
    }

    override fun onDataChanged(dataEvents: DataEventBuffer) {
        val updates = mutableListOf<Pair<String, String>>()
        for (event in dataEvents) {
            if (event.type != DataEvent.TYPE_CHANGED) continue
            val item = event.dataItem
            val path = item.uri.path ?: continue
            if (path != PATH_WATCH_STATUS && path != PATH_LOCATION) continue
            val raw = runCatching {
                DataMapItem.fromDataItem(item).dataMap.getString("json")
            }.getOrNull()?.takeIf { it.isNotBlank() }
                ?: item.data?.toString(Charsets.UTF_8)?.takeIf { it.isNotBlank() }
                ?: continue
            updates += path to raw
        }

        val appContext = applicationContext
        for ((path, payload) in updates) {
            when (path) {
                PATH_WATCH_STATUS -> handleWatchStatus(appContext, payload)
                PATH_LOCATION -> handleWatchLocation(appContext, payload)
            }
        }
    }

    override fun onMessageReceived(messageEvent: MessageEvent) {
        val path = messageEvent.path
        if (path != PATH_WATCH_STATUS && path != PATH_LOCATION) return
        val payload = messageEvent.data.toString(Charsets.UTF_8).takeIf { it.isNotBlank() } ?: return
        val appContext = applicationContext
        when (path) {
            PATH_WATCH_STATUS -> handleWatchStatus(appContext, payload)
            PATH_LOCATION -> handleWatchLocation(appContext, payload)
        }
    }

    private fun handleWatchStatus(context: Context, payload: String) {
        val obj = runCatching { JSONObject(payload) }.getOrNull() ?: return
        val canNotify = if (obj.has("canPostWatchNotifications")) {
            obj.optBoolean("canPostWatchNotifications", false)
        } else {
            obj.optBoolean("canPostNotifications", false)
        }
        val watchAlertsEnabled = if (obj.has("watchAlertsEnabled")) {
            obj.optBoolean("watchAlertsEnabled", true)
        } else {
            obj.optBoolean("masterHapticsEnabled", true)
        }
        val updatedMs = obj.optLong("updatedAtMs", System.currentTimeMillis())
        NoonPhoneWearBridge.saveWatchAlertStatus(context, canNotify, watchAlertsEnabled, updatedMs)
        Log.i(TAG, "Updated watch status: canPostWatchNotifications=$canNotify watchAlertsEnabled=$watchAlertsEnabled")
    }

    private fun handleWatchLocation(context: Context, payload: String) {
        val obj = runCatching { JSONObject(payload) }.getOrNull() ?: return
        val zone = obj.optString("zone", "").trim()
        val authority = obj.optString("authority", "").trim()
        val confirmedAtMs = obj.optLong("confirmedAtMs", 0L)
        if (zone.isEmpty() || authority.isEmpty() || confirmedAtMs <= 0L) return

        // Reflectively adopt watch location into PhonePrayerAlarmScheduler if newer by timestamp
        runCatching {
            val schedulerCls = Class.forName("com.noon.mobile.alerts.PhonePrayerAlarmScheduler")
            val instance = schedulerCls.getField("INSTANCE").get(null)
            val adoptMethod = schedulerCls.getMethod(
                "adoptWatchConfirmedLocation",
                Context::class.java,
                String::class.java,
                Long::class.javaPrimitiveType
            )
            adoptMethod.invoke(instance, context, payload, confirmedAtMs)
        }.onFailure { err ->
            Log.w(TAG, "Unable to adopt watch location natively: ${err.message}")
        }
    }
}
