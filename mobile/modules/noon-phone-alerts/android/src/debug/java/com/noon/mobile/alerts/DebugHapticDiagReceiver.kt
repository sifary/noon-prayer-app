package com.noon.mobile.alerts

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import androidx.core.content.ContextCompat

/**
 * Debug-only ADB haptic diagnostic receiver (`src/debug/`).
 * Never compiled or merged into release builds (B7).
 */
class DebugHapticDiagReceiver : BroadcastReceiver() {

    companion object {
        const val ACTION_DIAG_HAPTIC = "com.noon.mobile.ACTION_DIAG_HAPTIC"
    }

    override fun onReceive(context: Context, intent: Intent?) {
        if (intent?.action != ACTION_DIAG_HAPTIC) return
        val appContext = context.applicationContext
        val mode = intent.getStringExtra("mode")?.trim()?.lowercase() ?: "caps"
        when (mode) {
            "caps" -> {
                val caps = NoonPhoneHapticsEngine.getDetailedCapabilitiesJson(appContext)
                Log.i(NoonPhoneHapticsEngine.DIAG_TAG, "CAPS: $caps")
            }
            "probe" -> {
                val probeId = intent.getStringExtra("probe_id") ?: "control_classic_waktu"
                val renderMode = intent.getStringExtra("render_mode") ?: "auto"
                val usage = intent.getStringExtra("usage") ?: "alarm"
                NoonPhoneHapticsEngine.playDiagnosticProbe(
                    context = appContext,
                    probeId = probeId,
                    renderMode = renderMode,
                    usage = usage
                )
            }
            "profile" -> {
                val profile = PhoneHapticProfile.fromWire(intent.getStringExtra("profile"))
                val phase = PhoneHapticPhase.fromWire(intent.getStringExtra("phase"))
                val strength = PhoneHapticStrength.fromWire(intent.getStringExtra("strength"))
                val usage = intent.getStringExtra("usage") ?: "alarm"
                val reduced = intent.getBooleanExtra("reduced_sensory", false)
                val repeatTwice = intent.getBooleanExtra("repeat_twice", false)
                NoonPhoneHapticsEngine.vibrate(
                    context = appContext,
                    profile = profile,
                    phase = phase,
                    usage = usage,
                    strength = strength,
                    reducedSensory = reduced,
                    sourcePath = "diag_profile",
                    repeatTwice = repeatTwice
                )
            }
            "fgs_test" -> {
                val phase = PhoneHapticPhase.fromWire(intent.getStringExtra("phase"))
                val serviceIntent = Intent(appContext, PhonePrayerAlertForegroundService::class.java).apply {
                    putExtra(PhonePrayerAlarmScheduler.EXTRA_PRAYER_LABEL, "DiagTest")
                    putExtra(PhonePrayerAlarmScheduler.EXTRA_PRAYER_TIME, "12:00")
                    putExtra(PhonePrayerAlarmScheduler.EXTRA_PHASE, phase.wireId)
                    putExtra(PhonePrayerAlarmScheduler.EXTRA_OFFSET_MINUTES, 15)
                }
                runCatching {
                    ContextCompat.startForegroundService(appContext, serviceIntent)
                }.onFailure { err ->
                    Log.w(NoonPhoneHapticsEngine.DIAG_TAG, "FGS_TEST_BLOCKED: ${err.message}")
                }
            }
        }
    }
}
