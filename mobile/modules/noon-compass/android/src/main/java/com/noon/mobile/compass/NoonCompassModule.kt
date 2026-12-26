package com.noon.mobile.compass

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.hardware.GeomagneticField
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.LocationManager
import android.os.Build
import android.os.SystemClock
import android.util.Log
import com.google.android.gms.location.DeviceOrientation
import com.google.android.gms.location.DeviceOrientationListener
import com.google.android.gms.location.DeviceOrientationRequest
import com.google.android.gms.location.FusedOrientationProviderClient
import com.google.android.gms.location.LocationServices
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Native Android Honest Compass sensor fusion module for Noon (نٓ) v1.3.0.
 *
 * Pipeline:
 * 1. Primary orientation: Google `FusedOrientationProviderClient` (FOP) reading `headingDegrees`,
 *    `conservativeHeadingErrorDegrees`, and rotation attitude for pitch/roll tilt.
 * 2. Fallback orientation: `Sensor.TYPE_ROTATION_VECTOR` -> `TYPE_ACCELEROMETER + TYPE_MAGNETIC_FIELD`.
 * 3. Parallel live geomagnetic diagnostics: `Sensor.TYPE_MAGNETIC_FIELD` computing |B| in microtesla
 *    compared against Android's offline `GeomagneticField` WMM field strength and declination.
 * 4. Lifecycle-safe: unregisters all sensors immediately on `stopCompass()`, backgrounding, or destroy.
 */
class NoonCompassModule : Module(), SensorEventListener {

    companion object {
        private const val TAG = "NoonCompass"
        private const val EMIT_INTERVAL_MS = 40L // ~25 Hz smooth UI delivery
    }

    private var sensorManager: SensorManager? = null
    private var fopClient: FusedOrientationProviderClient? = null
    private var fopExecutor: ExecutorService? = null
    private var fopListener: DeviceOrientationListener? = null

    @Volatile private var running = false
    @Volatile private var usingFop = false
    @Volatile private var fopProvidesTrueNorth = false
    @Volatile private var hasMagnetometer = false

    @Volatile private var declinationDeg = 0f
    @Volatile private var expectedFluxUt = 42f
    @Volatile private var measuredFluxUt = 42f
    @Volatile private var sensorAccuracyStr = "MEDIUM"

    @Volatile private var latestRawHeadingDeg = 0f
    @Volatile private var latestErrorConeDeg = 12f
    @Volatile private var latestPitchDeg = 0f
    @Volatile private var latestRollDeg = 0f

    private var smoothUx = 0.0
    private var smoothUy = 0.0
    private var hasSmoothInit = false
    private var lastEmitMs = 0L

    private val lastAccel = FloatArray(3)
    private val lastMag = FloatArray(3)
    private var hasAccelSample = false
    private var hasMagSample = false

    override fun definition() = ModuleDefinition {
        Name("NoonCompass")
        Events("onCompassUpdate")

        AsyncFunction("getHardwareCapabilities") {
            val ctx = appContext.reactContext
            val sm = ctx?.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
            mapOf(
                "hasMagnetometer" to (sm?.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD) != null),
                "hasRotationVector" to (sm?.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR) != null),
                "hasAccelerometer" to (sm?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) != null)
            )
        }

        AsyncFunction("startCompass") { lat: Double, lng: Double, altMeters: Double ->
            val ctx = appContext.reactContext ?: return@AsyncFunction false
            startEngine(ctx, lat, lng, altMeters)
        }

        AsyncFunction("stopCompass") {
            stopEngine()
            true
        }

        OnActivityEntersBackground {
            stopEngine()
        }

        OnDestroy {
            stopEngine()
        }
    }

    private fun startEngine(context: Context, lat: Double, lng: Double, altMeters: Double): Boolean {
        stopEngine()
        val sm = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager ?: return false
        sensorManager = sm

        val magSensor = sm.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD)
        hasMagnetometer = magSensor != null

        val geo = runCatching {
            GeomagneticField(lat.toFloat(), lng.toFloat(), altMeters.toFloat(), System.currentTimeMillis())
        }.getOrNull()
        declinationDeg = geo?.declination ?: 0f
        expectedFluxUt = ((geo?.fieldStrength ?: 42_000f) / 1000f).coerceIn(22f, 68f)
        measuredFluxUt = expectedFluxUt
        // B8: Google's FusedOrientationProviderClient already outputs True North when location
        // is available to GMS; only add GeomagneticField declination when location is unavailable
        // or when falling back to RotationVector / Accel+Mag.
        fopProvidesTrueNorth = hasDeviceLocationAvailable(context)

        hasSmoothInit = false
        lastEmitMs = 0L
        running = true

        if (!hasMagnetometer) {
            emitTelemetry(force = true)
            return true
        }

        // Always listen to raw magnetic field for live uT anomaly & accuracy tracking
        sm.registerListener(this, magSensor, SensorManager.SENSOR_DELAY_UI)

        // Try Google FusedOrientationProviderClient first; fall back seamlessly to RotationVector/Accel+Mag
        val fopStarted = runCatching {
            val client = LocationServices.getFusedOrientationProviderClient(context)
            val exec = Executors.newSingleThreadExecutor()
            val req = DeviceOrientationRequest.Builder(DeviceOrientationRequest.OUTPUT_PERIOD_DEFAULT).build()
            val listener = DeviceOrientationListener { orientation: DeviceOrientation ->
                if (!running) return@DeviceOrientationListener
                usingFop = true
                latestRawHeadingDeg = normalizeDeg(orientation.headingDegrees)
                val err = orientation.conservativeHeadingErrorDegrees
                latestErrorConeDeg = if (err.isFinite() && err > 0f) err.coerceIn(3f, 180f) else 10f

                val att = orientation.attitude
                if (att.size >= 4) {
                    val rotMat = FloatArray(9)
                    val angles = FloatArray(3)
                    SensorManager.getRotationMatrixFromVector(rotMat, att)
                    SensorManager.getOrientation(rotMat, angles)
                    latestPitchDeg = Math.toDegrees(angles[1].toDouble()).toFloat()
                    latestRollDeg = Math.toDegrees(angles[2].toDouble()).toFloat()
                }
                emitTelemetry(force = false)
            }
            fopClient = client
            fopExecutor = exec
            fopListener = listener
            client.requestOrientationUpdates(req, exec, listener)
                .addOnFailureListener { err ->
                    Log.w(TAG, "FOP unavailable (${err.message}); falling back to RotationVector")
                    usingFop = false
                    registerFallbackOrientationSensors(sm)
                }
            true
        }.getOrElse {
            false
        }

        // Also register RotationVector / Accel as immediate warm fallback until FOP delivers first frame
        if (!fopStarted) {
            registerFallbackOrientationSensors(sm)
        } else {
            sm.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)?.let { rv ->
                sm.registerListener(this, rv, SensorManager.SENSOR_DELAY_UI)
            }
        }

        return true
    }

    private fun registerFallbackOrientationSensors(sm: SensorManager) {
        val rv = sm.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
        if (rv != null) {
            sm.registerListener(this, rv, SensorManager.SENSOR_DELAY_UI)
        } else {
            sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)?.let { acc ->
                sm.registerListener(this, acc, SensorManager.SENSOR_DELAY_UI)
            }
        }
    }

    private fun stopEngine() {
        running = false
        usingFop = false
        fopProvidesTrueNorth = false
        val listener = fopListener
        if (listener != null) {
            runCatching { fopClient?.removeOrientationUpdates(listener) }
        }
        fopListener = null
        fopClient = null
        runCatching { fopExecutor?.shutdownNow() }
        fopExecutor = null
        runCatching { sensorManager?.unregisterListener(this) }
        hasAccelSample = false
        hasMagSample = false
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {
        if (sensor?.type == Sensor.TYPE_MAGNETIC_FIELD) {
            sensorAccuracyStr = when (accuracy) {
                SensorManager.SENSOR_STATUS_ACCURACY_HIGH -> "HIGH"
                SensorManager.SENSOR_STATUS_ACCURACY_MEDIUM -> "MEDIUM"
                SensorManager.SENSOR_STATUS_ACCURACY_LOW -> "LOW"
                else -> "UNRELIABLE"
            }
            if (!usingFop) {
                latestErrorConeDeg = when (sensorAccuracyStr) {
                    "HIGH" -> 6f
                    "MEDIUM" -> 11f
                    "LOW" -> 24f
                    else -> 48f
                }
            }
        }
    }

    override fun onSensorChanged(event: SensorEvent?) {
        if (!running || event == null) return

        when (event.sensor.type) {
            Sensor.TYPE_MAGNETIC_FIELD -> {
                val bx = event.values[0]
                val by = event.values[1]
                val bz = event.values[2]
                lastMag[0] = bx
                lastMag[1] = by
                lastMag[2] = bz
                hasMagSample = true
                measuredFluxUt = sqrt((bx * bx + by * by + bz * bz).toDouble()).toFloat()

                if (!usingFop && hasAccelSample && sensorManager?.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR) == null) {
                    val rot = FloatArray(9)
                    if (SensorManager.getRotationMatrix(rot, null, lastAccel, lastMag)) {
                        val angles = FloatArray(3)
                        SensorManager.getOrientation(rot, angles)
                        latestRawHeadingDeg = normalizeDeg(Math.toDegrees(angles[0].toDouble()).toFloat())
                        latestPitchDeg = Math.toDegrees(angles[1].toDouble()).toFloat()
                        latestRollDeg = Math.toDegrees(angles[2].toDouble()).toFloat()
                    }
                }
                emitTelemetry(force = false)
            }

            Sensor.TYPE_ROTATION_VECTOR -> {
                if (usingFop) return // FOP already driving orientation cleanly
                val rot = FloatArray(9)
                val angles = FloatArray(3)
                SensorManager.getRotationMatrixFromVector(rot, event.values)
                SensorManager.getOrientation(rot, angles)
                latestRawHeadingDeg = normalizeDeg(Math.toDegrees(angles[0].toDouble()).toFloat())
                latestPitchDeg = Math.toDegrees(angles[1].toDouble()).toFloat()
                latestRollDeg = Math.toDegrees(angles[2].toDouble()).toFloat()
                emitTelemetry(force = false)
            }

            Sensor.TYPE_ACCELEROMETER -> {
                lastAccel[0] = event.values[0]
                lastAccel[1] = event.values[1]
                lastAccel[2] = event.values[2]
                hasAccelSample = true
            }
        }
    }

    private fun emitTelemetry(force: Boolean) {
        val nowMs = SystemClock.elapsedRealtime()
        if (!force && nowMs - lastEmitMs < EMIT_INTERVAL_MS) return
        lastEmitMs = nowMs

        // B8: FOP already points to True North when device location is available; never double-add declination.
        val rawTrueDeg = if (usingFop && fopProvidesTrueNorth) {
            normalizeDeg(latestRawHeadingDeg)
        } else {
            normalizeDeg(latestRawHeadingDeg + declinationDeg)
        }
        val reportedMagDeg = if (usingFop && fopProvidesTrueNorth) {
            normalizeDeg(latestRawHeadingDeg - declinationDeg)
        } else {
            normalizeDeg(latestRawHeadingDeg)
        }
        val smoothTrueDeg = smoothCircular(rawTrueDeg)
        val tiltDeg = hypot(latestPitchDeg.toDouble(), latestRollDeg.toDouble()).toFloat()

        runCatching {
            sendEvent(
                "onCompassUpdate",
                mapOf(
                    "hasMagnetometer" to hasMagnetometer,
                    "trueHeadingDeg" to smoothTrueDeg.toDouble(),
                    "magneticHeadingDeg" to reportedMagDeg.toDouble(),
                    "declinationDeg" to declinationDeg.toDouble(),
                    "errorConeDeg" to latestErrorConeDeg.toDouble(),
                    "measuredFluxUt" to measuredFluxUt.toDouble(),
                    "expectedFluxUt" to expectedFluxUt.toDouble(),
                    "pitchDeg" to latestPitchDeg.toDouble(),
                    "rollDeg" to latestRollDeg.toDouble(),
                    "tiltDeg" to tiltDeg.toDouble(),
                    "sensorAccuracy" to sensorAccuracyStr,
                    "usingFusedOrientation" to usingFop
                )
            )
        }
    }

    private fun hasDeviceLocationAvailable(context: Context): Boolean {
        val fineGranted = context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED
        val coarseGranted = context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED
        if (!fineGranted && !coarseGranted) return false
        val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return false
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            runCatching { lm.isLocationEnabled }.getOrDefault(false)
        } else {
            runCatching {
                lm.isProviderEnabled(LocationManager.GPS_PROVIDER) ||
                    lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)
            }.getOrDefault(false)
        }
    }

    private fun smoothCircular(rawDeg: Float): Float {
        val rad = Math.toRadians(rawDeg.toDouble())
        val rx = cos(rad)
        val ry = sin(rad)
        if (!hasSmoothInit) {
            smoothUx = rx
            smoothUy = ry
            hasSmoothInit = true
            return rawDeg
        }
        val prevDeg = normalizeDeg(Math.toDegrees(atan2(smoothUy, smoothUx)).toFloat())
        var diff = ((rawDeg - prevDeg + 540f) % 360f) - 180f
        if (diff <= -180f) diff += 360f
        val delta = abs(diff)
        val alpha = when {
            delta > 12f -> 0.35
            delta > 4f -> 0.24
            else -> 0.14
        }
        val ux = (1.0 - alpha) * smoothUx + alpha * rx
        val uy = (1.0 - alpha) * smoothUy + alpha * ry
        val mag = hypot(ux, uy).coerceAtLeast(1e-6)
        smoothUx = ux / mag
        smoothUy = uy / mag
        return normalizeDeg(Math.toDegrees(atan2(smoothUy, smoothUx)).toFloat())
    }

    private fun normalizeDeg(deg: Float): Float {
        val m = deg % 360f
        return if (m < 0f) m + 360f else m
    }
}
