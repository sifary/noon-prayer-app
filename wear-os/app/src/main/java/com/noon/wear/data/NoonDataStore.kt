package com.noon.wear.data

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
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
    val lastSyncedEpochMs: Long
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
        val lastSync = prefs[KEY_LAST_SYNCED_MS] ?: 0L
        WatchState(schedule = schedule, preferences = userPrefs, lastSyncedEpochMs = lastSync)
    }

    suspend fun readState(): WatchState = stateFlow.first()

    suspend fun saveScheduleJson(rawJson: String, syncedAtMs: Long = System.currentTimeMillis()): CachedPrayerSchedule? {
        val parsed = runCatching { json.decodeFromString<CachedPrayerSchedule>(rawJson) }.getOrNull()
            ?: return null
        context.noonDataStore.edit { prefs ->
            prefs[KEY_SCHEDULE_JSON] = json.encodeToString(parsed)
            prefs[KEY_LAST_SYNCED_MS] = syncedAtMs
        }
        return parsed
    }

    suspend fun savePreferencesJson(rawJson: String, syncedAtMs: Long = System.currentTimeMillis()): WatchUserPreferences? {
        val parsed = runCatching { json.decodeFromString<WatchUserPreferences>(rawJson) }.getOrNull()
            ?: return null
        context.noonDataStore.edit { prefs ->
            prefs[KEY_PREFERENCES_JSON] = json.encodeToString(parsed)
            prefs[KEY_LAST_SYNCED_MS] = syncedAtMs
        }
        return parsed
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

    companion object {
        private val KEY_SCHEDULE_JSON = stringPreferencesKey("schedule_json")
        private val KEY_PREFERENCES_JSON = stringPreferencesKey("preferences_json")
        private val KEY_LAST_SYNCED_MS = longPreferencesKey("last_synced_ms")
    }
}
