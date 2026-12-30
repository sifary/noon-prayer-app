package com.noon.wear.data

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

private val Context.noonDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "noon_wear_store"
)

data class WatchState(
    val schedule: CachedPrayerSchedule?,
    val preferences: WatchUserPreferences,
    val lastSyncedEpochMs: Long,
    val lastLocationCheckEpochMs: Long = 0L,
    val confirmedLocationEpochMs: Long = 0L,
    val lastClockOffsetSeconds: Int? = null
)

class NoonDataStore(private val context: Context) {

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        coerceInputValues = true
    }

    val stateFlow: Flow<WatchState> = context.noonDataStore.data.map { prefs ->
        val schedule = prefs[KEY_SCHEDULE_JSON]?.let { raw ->
            runCatching { json.decodeFromString<CachedPrayerSchedule>(raw) }.getOrNull()
        }
        val userPrefs = prefs[KEY_PREFERENCES_JSON]?.let { raw ->
            runCatching { json.decodeFromString<WatchUserPreferences>(raw) }.getOrNull()
        } ?: WatchUserPreferences()
        WatchState(
            schedule = schedule,
            preferences = userPrefs,
            lastSyncedEpochMs = prefs[KEY_LAST_SYNCED_MS] ?: 0L,
            lastLocationCheckEpochMs = prefs[KEY_LAST_LOC_CHECK_MS] ?: 0L,
            confirmedLocationEpochMs = prefs[KEY_CONFIRMED_LOC_MS] ?: 0L,
            lastClockOffsetSeconds = prefs[KEY_LAST_CLOCK_OFFSET_SEC]
        )
    }

    suspend fun readState(): WatchState = stateFlow.first()

    suspend fun saveScheduleJson(
        rawJson: String,
        syncedAtMs: Long = System.currentTimeMillis(),
        confirmedLocationMs: Long? = null
    ): CachedPrayerSchedule? {
        val parsed = runCatching { json.decodeFromString<CachedPrayerSchedule>(rawJson) }.getOrNull()
            ?: return null
        context.noonDataStore.edit { prefs ->
            val currentConfirmed = prefs[KEY_CONFIRMED_LOC_MS] ?: 0L
            // Respect latest-confirmed-place timestamp if a newer watch zone was confirmed locally
            if (confirmedLocationMs != null && confirmedLocationMs < currentConfirmed) {
                return@edit
            }
            prefs[KEY_SCHEDULE_JSON] = json.encodeToString(parsed)
            prefs[KEY_LAST_SYNCED_MS] = syncedAtMs
            if (confirmedLocationMs != null) {
                prefs[KEY_CONFIRMED_LOC_MS] = confirmedLocationMs
            }
        }
        return parsed
    }

    /**
     * Phase 5 (C2): The watch OWNS three alert settings:
     * 1. `masterHapticsEnabled` (watch vibration on/off)
     * 2. `quickPreAlertsEnabled` (before-prayer alerts)
     * 3. `quickPostAlertsEnabled` (after-prayer alerts)
     *
     * Phone syncs NEVER overwrite these three settings on the watch!
     * Also preserves local watch style choice when `followPhoneHapticProfile == false`.
     */
    suspend fun savePreferencesJson(rawJson: String, syncedAtMs: Long = System.currentTimeMillis()): WatchUserPreferences? {
        val incoming = runCatching { json.decodeFromString<WatchUserPreferences>(rawJson) }.getOrNull()
            ?: return null
        var merged = incoming
        context.noonDataStore.edit { prefs ->
            val existing = prefs[KEY_PREFERENCES_JSON]?.let { raw ->
                runCatching { json.decodeFromString<WatchUserPreferences>(raw) }.getOrNull()
            }
            merged = if (existing != null) {
                mergePhonePreferencesPreservingWatchOwnership(existing, incoming)
            } else {
                incoming.copy(phoneHapticProfile = incoming.hapticProfile)
            }
            prefs[KEY_PREFERENCES_JSON] = json.encodeToString(merged)
            prefs[KEY_LAST_SYNCED_MS] = syncedAtMs
        }
        return merged
    }

    suspend fun updatePreferences(transform: (WatchUserPreferences) -> WatchUserPreferences): WatchUserPreferences {
        var updated = WatchUserPreferences()
        context.noonDataStore.edit { prefs ->
            val current = prefs[KEY_PREFERENCES_JSON]?.let { raw ->
                runCatching { json.decodeFromString<WatchUserPreferences>(raw) }.getOrNull()
            } ?: WatchUserPreferences()
            updated = transform(current)
            prefs[KEY_PREFERENCES_JSON] = json.encodeToString(updated)
        }
        return updated
    }

    suspend fun recordLocationCheck(nowMs: Long, clockOffsetSec: Int) {
        context.noonDataStore.edit { prefs ->
            prefs[KEY_LAST_LOC_CHECK_MS] = nowMs
            prefs[KEY_LAST_CLOCK_OFFSET_SEC] = clockOffsetSec
        }
    }

    suspend fun recordClockOffset(clockOffsetSec: Int) {
        context.noonDataStore.edit { prefs ->
            prefs[KEY_LAST_CLOCK_OFFSET_SEC] = clockOffsetSec
        }
    }

    companion object {
        private val KEY_SCHEDULE_JSON = stringPreferencesKey("schedule_json")
        private val KEY_PREFERENCES_JSON = stringPreferencesKey("preferences_json")
        private val KEY_LAST_SYNCED_MS = longPreferencesKey("last_synced_ms")
        private val KEY_LAST_LOC_CHECK_MS = longPreferencesKey("last_location_check_ms")
        private val KEY_CONFIRMED_LOC_MS = longPreferencesKey("confirmed_location_ms")
        private val KEY_LAST_CLOCK_OFFSET_SEC = intPreferencesKey("last_clock_offset_sec")

        /**
         * Pure C2 merger: preserves watch-owned alert toggles (`masterHapticsEnabled`,
         * `quickPreAlertsEnabled`, `quickPostAlertsEnabled`) and local watch vibration style
         * choice (`followPhoneHapticProfile == false`) across every phone sync.
         */
        fun mergePhonePreferencesPreservingWatchOwnership(
            existingWatch: WatchUserPreferences,
            incomingPhone: WatchUserPreferences
        ): WatchUserPreferences {
            val syncedPhoneStyle = incomingPhone.hapticProfile
            // C2 + C14: Routine phone syncs (watchAlertsUpdatedAtMs <= existingWatch) preserve
            // the watch's own mute state. An explicit newer user toggle on Phone applies cleanly.
            val phoneExplicitlyUpdatedWatchToggle =
                incomingPhone.watchAlertsUpdatedAtMs > 0L &&
                    incomingPhone.watchAlertsUpdatedAtMs > existingWatch.watchAlertsUpdatedAtMs
            val resolvedMasterHaptics = if (phoneExplicitlyUpdatedWatchToggle) {
                incomingPhone.masterHapticsEnabled
            } else {
                existingWatch.masterHapticsEnabled
            }
            val resolvedWatchAlertsUpdatedAtMs = maxOf(
                existingWatch.watchAlertsUpdatedAtMs,
                incomingPhone.watchAlertsUpdatedAtMs
            )
            return incomingPhone.copy(
                masterHapticsEnabled = resolvedMasterHaptics,
                watchAlertsUpdatedAtMs = resolvedWatchAlertsUpdatedAtMs,
                quickPreAlertsEnabled = existingWatch.quickPreAlertsEnabled,
                quickPostAlertsEnabled = existingWatch.quickPostAlertsEnabled,
                followPhoneHapticProfile = existingWatch.followPhoneHapticProfile,
                phoneHapticProfile = syncedPhoneStyle,
                hapticProfile = if (existingWatch.followPhoneHapticProfile) {
                    syncedPhoneStyle
                } else {
                    existingWatch.hapticProfile
                }
            )
        }
    }
}
