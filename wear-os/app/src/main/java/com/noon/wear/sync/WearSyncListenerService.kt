package com.noon.wear.sync

import android.util.Log
import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.MessageEvent
import com.google.android.gms.wearable.WearableListenerService
import com.noon.wear.alarm.PrayerAlarmReceiver
import com.noon.wear.alarm.PrayerAlarmScheduler
import com.noon.wear.alarm.WatchNotificationHelper
import com.noon.wear.data.NoonDataStore
import com.noon.wear.haptics.HapticProfile
import com.noon.wear.haptics.HapticStrength
import com.noon.wear.haptics.NoonHapticsEngine
import com.noon.wear.location.WatchLocationController
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * Passive Phone -> Watch Wearable Data Layer listener for Noon (ن).
 *
 * Battery invariant: zero watch GPS polling and zero direct watch API calls.
 * Receives 30-day cached prayer schedules (`/noon/schedule`), user preferences (`/noon/preferences`),
 * and interactive phone-triggered haptic previews (`/noon/haptic/preview`), persists to Jetpack
 * DataStore, re-chains the single next `AlarmManager` event, and refreshes Tiles & Complications.
 */
class WearSyncListenerService : WearableListenerService() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    companion object {
        private const val TAG = "NoonWearSync"
        const val PATH_SCHEDULE = "/noon/schedule"
        const val PATH_PREFERENCES = "/noon/preferences"
        const val PATH_HAPTIC_PREVIEW = "/noon/haptic/preview"
        const val DATA_KEY_JSON = "json"

        /**
         * Resolves JSON payload preferring DataMap `"json"` string with raw UTF-8 byte fallback.
         */
        fun extractJsonPayload(dataMapJson: String?, rawBytes: ByteArray?): String? {
            val fromMap = dataMapJson?.trim()?.takeIf { it.isNotEmpty() }
            if (fromMap != null) return fromMap
            return rawBytes
                ?.takeIf { it.isNotEmpty() }
                ?.toString(Charsets.UTF_8)
                ?.trim()
                ?.takeIf { it.isNotEmpty() }
        }

        /**
         * Parses phase from a plain payload (`"pre"`, `"waktu"`, `"post"`) or compact JSON
         * (`{"phase":"pre"}`) sent over `/noon/haptic/preview`.
         */
        fun extractPreviewPhaseRaw(rawPayload: String): String {
            val trimmed = rawPayload.trim()
            if (trimmed.startsWith("{") && trimmed.contains("phase")) {
                val match = Regex("\"phase\"\\s*:\\s*\"([^\"]+)\"").find(trimmed)
                if (match != null) return match.groupValues[1]
            }
            return trimmed
        }

        fun extractPreviewProfileRaw(rawPayload: String): String? {
            val trimmed = rawPayload.trim()
            if (trimmed.startsWith("{") && trimmed.contains("profile")) {
                val match = Regex("\"profile\"\\s*:\\s*\"([^\"]+)\"").find(trimmed)
                if (match != null) return match.groupValues[1]
            }
            return null
        }

        fun extractPreviewStrengthRaw(rawPayload: String): String? {
            val trimmed = rawPayload.trim()
            if (trimmed.startsWith("{") && trimmed.contains("strength")) {
                val match = Regex("\"strength\"\\s*:\\s*\"([^\"]+)\"").find(trimmed)
                if (match != null) return match.groupValues[1]
            }
            return null
        }

        fun extractPreviewReducedSensory(rawPayload: String): Boolean? {
            val trimmed = rawPayload.trim()
            if (trimmed.startsWith("{") && trimmed.contains("reducedSensory")) {
                val match = Regex("\"reducedSensory\"\\s*:\\s*(true|false)").find(trimmed)
                if (match != null) return match.groupValues[1] == "true"
            }
            return null
        }
    }

    override fun onDestroy() {
        serviceScope.cancel()
        super.onDestroy()
    }

    override fun onDataChanged(dataEvents: DataEventBuffer) {
        // Materialize payloads synchronously before DataEventBuffer is closed by Play Services.
        val pendingUpdates = mutableListOf<Triple<String, String, Long?>>()
        for (event in dataEvents) {
            if (event.type != DataEvent.TYPE_CHANGED) continue
            val item = event.dataItem
            val path = item.uri.path ?: continue
            if (path != PATH_SCHEDULE && path != PATH_PREFERENCES) continue

            val dataMap = runCatching { DataMapItem.fromDataItem(item).dataMap }.getOrNull()
            val dataMapJson = dataMap?.getString(DATA_KEY_JSON)
            val payload = extractJsonPayload(dataMapJson, item.data) ?: continue
            val updatedAtMs = dataMap?.let { dm ->
                val ts = dm.getLong("updatedAt", dm.getLong("syncedAt", 0L))
                if (ts > 0L) ts else null
            }
            pendingUpdates += Triple(path, payload, updatedAtMs)
        }

        if (pendingUpdates.isEmpty()) return

        serviceScope.launch {
            val store = NoonDataStore(applicationContext)
            var mutated = false

            for ((path, payload, updatedAtMs) in pendingUpdates) {
                when (path) {
                    PATH_SCHEDULE -> {
                        val saved = store.saveScheduleJson(
                            rawJson = payload,
                            confirmedLocationMs = updatedAtMs
                        )
                        if (saved != null) {
                            Log.i(TAG, "Persisted synced schedule: zone=${saved.zone}, days=${saved.days.size}")
                            mutated = true
                        } else {
                            Log.w(TAG, "Ignored malformed schedule payload on $PATH_SCHEDULE")
                        }
                    }

                    PATH_PREFERENCES -> {
                        val saved = store.savePreferencesJson(payload)
                        if (saved != null) {
                            Log.i(TAG, "Persisted synced preferences: preset=${saved.namingPreset}")
                            mutated = true
                        } else {
                            Log.w(TAG, "Ignored malformed preferences payload on $PATH_PREFERENCES")
                        }
                    }
                }
            }

            if (mutated) {
                val latest = store.readState()
                WatchNotificationHelper.ensureChannels(applicationContext, latest.preferences.appLanguage)
                PrayerAlarmScheduler.scheduleNextAlarm(
                    context = applicationContext,
                    schedule = latest.schedule,
                    prefs = latest.preferences
                )
                PrayerAlarmScheduler.scheduleMidnightRefresh(applicationContext, latest.schedule)
                PrayerAlarmScheduler.requestSurfaceUpdates(applicationContext)
                WatchLocationController.publishWatchStatusToPhone(applicationContext)
            }
        }
    }

    override fun onMessageReceived(messageEvent: MessageEvent) {
        if (messageEvent.path != PATH_HAPTIC_PREVIEW) {
            super.onMessageReceived(messageEvent)
            return
        }

        val rawPayload = messageEvent.data.toString(Charsets.UTF_8)
        val phaseRaw = extractPreviewPhaseRaw(rawPayload)
        val profileRaw = extractPreviewProfileRaw(rawPayload)
        val strengthRaw = extractPreviewStrengthRaw(rawPayload)
        val reducedSensoryRaw = extractPreviewReducedSensory(rawPayload)
        val phase = PrayerAlarmReceiver.parsePhaseExtra(phaseRaw)

        if (profileRaw != null && strengthRaw != null && reducedSensoryRaw != null) {
            val profile = HapticProfile.fromId(profileRaw)
            val strength = HapticStrength.fromId(strengthRaw)
            Log.i(TAG, "Phone haptic preview triggered: phase=$phase profile=${profile.id} strength=${strength.id}")
            NoonHapticsEngine.vibrate(
                context = applicationContext,
                phase = phase,
                profile = profile,
                isPreview = true,
                strength = strength,
                reducedSensory = reducedSensoryRaw
            )
        } else {
            serviceScope.launch {
                val stored = NoonDataStore(applicationContext).readState()
                val profile = HapticProfile.fromId(profileRaw ?: stored.preferences.effectiveHapticProfileId())
                val strength = HapticStrength.fromId(strengthRaw ?: stored.preferences.hapticStrength)
                val reduced = reducedSensoryRaw ?: stored.preferences.reducedSensoryHaptics
                Log.i(TAG, "Phone haptic preview triggered: phase=$phase profile=${profile.id} strength=${strength.id}")
                NoonHapticsEngine.vibrate(
                    context = applicationContext,
                    phase = phase,
                    profile = profile,
                    isPreview = true,
                    strength = strength,
                    reducedSensory = reduced
                )
            }
        }
    }
}
