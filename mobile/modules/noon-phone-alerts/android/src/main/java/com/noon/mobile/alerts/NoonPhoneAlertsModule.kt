package com.noon.mobile.alerts

import android.Manifest
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.core.app.ActivityCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Expo Local Android Module bridging Noon's React Native UI to:
 * - Multi-tier hardware vibration engine (`NoonPhoneHapticsEngine` + `NoonHapticCatalog`)
 * - Synchronized splash & calligraphic emblem choreography cues (`playChoreographyCue`)
 * - Live chronometer countdown notifications & silent-sound fallback channel
 * - Single-event exact/inexact prayer alarm chaining (`PhonePrayerAlarmScheduler`)
 * - One-tap Prayer Channel DND override shortcut (`openPrayerChannelSettings`)
 */
class NoonPhoneAlertsModule : Module() {

    override fun definition() = ModuleDefinition {
        Name("NoonPhoneAlerts")

        AsyncFunction("syncScheduleAndPreferences") { scheduleJson: String, prefsJson: String, locationJson: String? ->
            val context = appContext.reactContext ?: return@AsyncFunction false
            PhonePrayerAlarmScheduler.savePayloads(context, scheduleJson, prefsJson, locationJson)
            PhonePrayerAlarmScheduler.syncAlarmsAndCountdown(context)
            PhonePrayerAlarmScheduler.checkTravelAndExpiryHealth(context, triggeredByTimezoneBroadcast = false)
            true
        }

        AsyncFunction("consumeNativeSyncedSchedule") {
            val context = appContext.reactContext ?: return@AsyncFunction null
            PhonePrayerAlarmScheduler.consumeNativeRefreshedSchedule(context)
        }

        AsyncFunction("consumeNativeSyncedLocation") {
            val context = appContext.reactContext ?: return@AsyncFunction null
            PhonePrayerAlarmScheduler.consumeNativeSyncedLocation(context)
        }

        AsyncFunction("clearLocationAndAlerts") {
            val context = appContext.reactContext ?: return@AsyncFunction false
            PhonePrayerAlarmScheduler.clearLocationAndAlerts(context)
            true
        }

        AsyncFunction("updateChannelLanguage") { appLanguage: String ->
            val context = appContext.reactContext ?: return@AsyncFunction false
            NoonCountdownNotificationManager.ensureChannels(context, appLanguage)
            true
        }

        AsyncFunction("findMalaysiaZoneOffline") { lat: Double, lng: Double ->
            val context = appContext.reactContext ?: return@AsyncFunction null
            MalaysiaZoneLookup.findMalaysiaOnly(context, lat, lng)?.toJsonString()
        }

        AsyncFunction("getCountdownHealthStatus") {
            val context = appContext.reactContext ?: return@AsyncFunction "ok"
            PhonePrayerAlarmScheduler.getCountdownHealthStatus(context)
        }

        AsyncFunction("consumeNativePrefUpdates") {
            val context = appContext.reactContext ?: return@AsyncFunction null
            PhonePrayerAlarmScheduler.consumeNativePrefUpdates(context)
        }

        AsyncFunction("setTimerPreviewEpochMs") { epochMs: Double? ->
            val context = appContext.reactContext ?: return@AsyncFunction false
            PhonePrayerAlarmScheduler.setTimerPreviewEpochMs(
                context,
                epochMs?.takeIf { it.isFinite() && it > 0.0 }?.toLong()
            )
        }

        AsyncFunction("getTimerPreviewEpochMs") {
            val context = appContext.reactContext ?: return@AsyncFunction null
            PhonePrayerAlarmScheduler.getTesterPreviewEpochMs(context)?.toDouble()
        }

        AsyncFunction("playHaptic") { profileId: String, phase: String, usage: String, strength: String, reducedSensory: Boolean, repeatTwice: Boolean? ->
            val context = appContext.reactContext ?: return@AsyncFunction false
            NoonPhoneHapticsEngine.vibrate(
                context = context,
                profile = PhoneHapticProfile.fromWire(profileId),
                phase = PhoneHapticPhase.fromWire(phase),
                usage = usage,
                strength = PhoneHapticStrength.fromWire(strength),
                reducedSensory = reducedSensory,
                sourcePath = "preview",
                repeatTwice = repeatTwice == true
            )
        }

        AsyncFunction("getDetailedHapticDiagnostics") {
            val context = appContext.reactContext ?: return@AsyncFunction "{}"
            NoonPhoneHapticsEngine.getDiagnosticsBundleJson(context)
        }

        AsyncFunction("playDiagnosticProbe") { probeId: String, renderMode: String, usage: String ->
            val context = appContext.reactContext ?: return@AsyncFunction "{}"
            NoonPhoneHapticsEngine.playDiagnosticProbe(
                context = context,
                probeId = probeId,
                renderMode = renderMode,
                usage = usage
            ).toString()
        }

        AsyncFunction("clearDiagnosticTraces") {
            NoonPhoneHapticsEngine.clearDiagnosticTraces()
            true
        }

        AsyncFunction("logDiagnosticNote") { eventType: String, payloadJson: String ->
            NoonPhoneHapticsEngine.logDiagnosticNote(eventType, payloadJson)
        }

        AsyncFunction("stopHaptic") {
            val context = appContext.reactContext ?: return@AsyncFunction false
            NoonPhoneHapticsEngine.stop(context)
        }

        AsyncFunction("playMicroTick") {
            val context = appContext.reactContext ?: return@AsyncFunction false
            NoonPhoneHapticsEngine.playMicroTick(context)
        }

        AsyncFunction("playChoreographyCue") { cueId: String, reducedSensory: Boolean ->
            val context = appContext.reactContext ?: return@AsyncFunction false
            NoonPhoneHapticsEngine.playChoreographyCue(
                context = context,
                cueId = cueId,
                reducedSensory = reducedSensory
            )
        }

        AsyncFunction("getPermissionsStatus") {
            val context = appContext.reactContext
            if (context == null) {
                return@AsyncFunction mapOf(
                    "notificationsGranted" to false,
                    "canScheduleExactAlarms" to false,
                    "hasVibrator" to false,
                    "hasAmplitudeControl" to false,
                    "supportsPrimitives" to false,
                    "supportsEnvelopes" to false,
                    "fidelityTier" to "unavailable",
                    "osReducedMotion" to false,
                    "notificationVibrationMuted" to false,
                    "prayerChannelCanBypassDnd" to false,
                    "isIgnoringBatteryOptimizations" to true,
                    "androidApiLevel" to Build.VERSION.SDK_INT,
                    "deviceManufacturer" to (Build.MANUFACTURER ?: "")
                )
            }
            val caps = NoonPhoneHapticsEngine.getCapabilities(context)
            val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
            val ignoringBattery = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && pm != null) {
                runCatching { pm.isIgnoringBatteryOptimizations(context.packageName) }.getOrDefault(false)
            } else {
                true
            }
            mapOf(
                "notificationsGranted" to NoonCountdownNotificationManager.hasNotificationPermission(context),
                "canScheduleExactAlarms" to PhonePrayerAlarmScheduler.canScheduleExactAlarms(context),
                "hasVibrator" to caps.hasVibrator,
                "hasAmplitudeControl" to caps.hasAmplitudeControl,
                "supportsPrimitives" to caps.supportsPrimitives,
                "supportsEnvelopes" to caps.supportsEnvelopes,
                "fidelityTier" to caps.fidelityTier,
                "osReducedMotion" to caps.osReducedMotion,
                "notificationVibrationMuted" to NoonPhoneHapticsEngine.isNotificationVibrationMuted(context),
                "prayerChannelCanBypassDnd" to NoonCountdownNotificationManager.canPrayerChannelBypassDnd(context),
                "isIgnoringBatteryOptimizations" to ignoringBattery,
                "androidApiLevel" to Build.VERSION.SDK_INT,
                "deviceManufacturer" to (Build.MANUFACTURER ?: "")
            )
        }

        AsyncFunction("requestNotificationPermission") {
            val context = appContext.reactContext ?: return@AsyncFunction false
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
                return@AsyncFunction NoonCountdownNotificationManager.hasNotificationPermission(context)
            }
            if (NoonCountdownNotificationManager.hasNotificationPermission(context)) {
                return@AsyncFunction true
            }
            val activity = appContext.currentActivity ?: return@AsyncFunction false
            ActivityCompat.requestPermissions(
                activity,
                arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                6803
            )
            true
        }

        AsyncFunction("openExactAlarmSettings") {
            val context = appContext.reactContext ?: return@AsyncFunction false
            val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
                    data = Uri.parse("package:${context.packageName}")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
            } else {
                Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                    data = Uri.parse("package:${context.packageName}")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
            }
            context.startActivity(intent)
            true
        }

        AsyncFunction("openNotificationSettings") {
            val context = appContext.reactContext ?: return@AsyncFunction false
            val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            true
        }

        AsyncFunction("openPrayerChannelSettings") {
            val context = appContext.reactContext ?: return@AsyncFunction false
            NoonCountdownNotificationManager.ensureChannels(context)
            val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS).apply {
                    putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                    putExtra(Settings.EXTRA_CHANNEL_ID, NoonCountdownNotificationManager.CHANNEL_PRAYER_NUDGES)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
            } else {
                Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                    putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
            }
            context.startActivity(intent)
            true
        }

        AsyncFunction("openBatterySettings") {
            val context = appContext.reactContext ?: return@AsyncFunction false
            val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
            } else {
                Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                    data = Uri.parse("package:${context.packageName}")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
            }
            val opened = runCatching {
                context.startActivity(intent)
                true
            }.getOrDefault(false)
            if (!opened) {
                val fallback = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                    data = Uri.parse("package:${context.packageName}")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(fallback)
            }
            true
        }

        AsyncFunction("cancelCountdownNotification") {
            val context = appContext.reactContext ?: return@AsyncFunction false
            NoonCountdownNotificationManager.cancelLiveCountdown(context)
            true
        }

        // Phase 7: Home Screen Widgets (requestPinAppWidget + active status)
        AsyncFunction("getWidgetStatus") {
            val context = appContext.reactContext
            if (context == null) {
                return@AsyncFunction mapOf("supported" to false, "wideCount" to 0, "smallCount" to 0)
            }
            val (wide, small) = NoonWidgetUpdater.getWidgetIds(context)
            mapOf(
                "supported" to NoonWidgetUpdater.isPinSupported(context),
                "wideCount" to wide.size,
                "smallCount" to small.size
            )
        }

        AsyncFunction("requestPinWidget") { size: String ->
            val context = appContext.reactContext ?: return@AsyncFunction false
            NoonWidgetUpdater.requestPinWidget(context, size)
        }

        // Phase 7: Google Play In-App Updates + Post-install What's New
        AsyncFunction("startInAppUpdate") {
            val activity = appContext.currentActivity ?: return@AsyncFunction false
            NoonUpdateManager.startInAppUpdateOrOpenStore(activity)
            true
        }

        AsyncFunction("consumePendingWhatsNew") {
            val context = appContext.reactContext ?: return@AsyncFunction false
            NoonUpdateManager.consumePendingWhatsNew(context)
        }

        AsyncFunction("previewUpdateNotice") {
            val context = appContext.reactContext ?: return@AsyncFunction false
            val isDebuggable = (context.applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0
            if (!isDebuggable) return@AsyncFunction false
            val prefs = PhonePrayerAlarmScheduler.readStoredPrefs(context)
            NoonUpdateManager.showUpdateAvailableNotification(context, prefs.appLanguage)
            true
        }
    }
}
