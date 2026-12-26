package com.noon.wear.qibla

import android.content.Context
import android.hardware.GeomagneticField
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Looper
import android.os.SystemClock
import com.google.android.gms.location.DeviceOrientation
import com.google.android.gms.location.DeviceOrientationListener
import com.google.android.gms.location.DeviceOrientationRequest
import com.google.android.gms.location.LocationServices
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.sqrt

data class WearCompassTelemetry(
    val hasMagnetometer: Boolean,
    val trueHeadingDeg: Double,
    val errorConeDeg: Double,
    val measuredFluxUt: Double,
    val expectedFluxUt: Double,
    val pitchDeg: Double,
    val rollDeg: Double,
    val tiltDeg: Double,
    val isUnreliable: Boolean
)

/**
 * Lifecycle-bound Wear OS compass sensor repository.
 * - Uses `FusedOrientationProviderClient` (zero watch GPS permissions!) with automatic
 *   `TYPE_ROTATION_VECTOR` + accel/mag fallback.
 * - Tracks live `TYPE_MAGNETIC_FIELD` flux (µT) against `GeomagneticField` WMM to power
 *   the Magnetic Watch-Strap Rescue meter and True North declination.
 * - Unregisters all listeners immediately when the Qibla screen closes (0% background drain).
 */
class WearCompassRepository(private val context: Context) {

    private val sensorManager: SensorManager =
        context.getSystemService(Context.SENSOR_SERVICE) as SensorManager

    fun hasMagnetometer(): Boolean =
        sensorManager.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD) != null

    fun observeCompass(lat: Double, lng: Double): Flow<WearCompassTelemetry> = callbackFlow {
        val magSensor = sensorManager.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD)
        if (magSensor == null) {
            trySend(
                WearCompassTelemetry(
                    hasMagnetometer = false,
                    trueHeadingDeg = 0.0,
                    errorConeDeg = 180.0,
                    measuredFluxUt = 0.0,
                    expectedFluxUt = 42.0,
                    pitchDeg = 0.0,
                    rollDeg = 0.0,
                    tiltDeg = 0.0,
                    isUnreliable = true
                )
            )
            awaitClose { }
            return@callbackFlow
        }

        val geo = GeomagneticField(lat.toFloat(), lng.toFloat(), 20f, System.currentTimeMillis())
        val declinationDeg = geo.declination.toDouble()
        val expectedFluxUt = (geo.fieldStrength / 1000.0).coerceIn(22.0, 68.0)

        var measuredFluxUt = expectedFluxUt
        var pitchDeg = 0.0
        var rollDeg = 0.0
        var tiltDeg = 0.0
        var isUnreliable = false
        var lastEmitMs = 0L
        var fopActive = false
        var smoothState: CircularSmoothState? = null
        val accel = FloatArray(3)
        val mag = FloatArray(3)
        var hasAccel = false
        var hasMag = false
        val rotMatrix = FloatArray(9)
        val orient = FloatArray(3)

        fun emitHeading(rawDeg: Double, coneDeg: Double, alreadyTrueNorth: Boolean) {
            val now = SystemClock.elapsedRealtime()
            if (now - lastEmitMs < 50L) return
            lastEmitMs = now
            // Phase 6 (B8): FusedOrientationProviderClient already returns True North.
            // Apply WMM magnetic declination ONLY for raw RotationVector / Accel+Mag fallbacks.
            val trueDeg = if (alreadyTrueNorth) {
                QiblaGeodesy.normalizeDegrees(rawDeg)
            } else {
                QiblaGeodesy.normalizeDegrees(rawDeg + declinationDeg)
            }
            val next = QiblaGeodesy.smoothCircularHeading(smoothState, trueDeg)
            smoothState = next
            trySend(
                WearCompassTelemetry(
                    hasMagnetometer = true,
                    trueHeadingDeg = next.smoothDeg,
                    errorConeDeg = coneDeg,
                    measuredFluxUt = measuredFluxUt,
                    expectedFluxUt = expectedFluxUt,
                    pitchDeg = pitchDeg,
                    rollDeg = rollDeg,
                    tiltDeg = tiltDeg,
                    isUnreliable = isUnreliable
                )
            )
        }

        val executor = Executors.newSingleThreadExecutor()
        val fopClient = runCatching {
            LocationServices.getFusedOrientationProviderClient(context)
        }.getOrNull()

        val fopListener = DeviceOrientationListener { orientation: DeviceOrientation ->
            fopActive = true
            val cone = if (orientation.hasConservativeHeadingErrorDegrees()) {
                orientation.conservativeHeadingErrorDegrees.toDouble()
            } else {
                orientation.headingErrorDegrees.toDouble().coerceAtLeast(6.0)
            }
            emitHeading(orientation.headingDegrees.toDouble(), cone, alreadyTrueNorth = true)
        }

        if (fopClient != null) {
            runCatching {
                val req = DeviceOrientationRequest.Builder(
                    DeviceOrientationRequest.OUTPUT_PERIOD_DEFAULT
                ).build()
                fopClient.requestOrientationUpdates(req, executor, fopListener)
            }
        }

        val sensorListener = object : SensorEventListener {
            override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {
                if (sensor?.type == Sensor.TYPE_MAGNETIC_FIELD) {
                    isUnreliable = accuracy == SensorManager.SENSOR_STATUS_UNRELIABLE
                }
            }

            override fun onSensorChanged(event: SensorEvent) {
                when (event.sensor.type) {
                    Sensor.TYPE_MAGNETIC_FIELD -> {
                        val bx = event.values[0]
                        val by = event.values[1]
                        val bz = event.values[2]
                        mag[0] = bx; mag[1] = by; mag[2] = bz
                        hasMag = true
                        measuredFluxUt = sqrt((bx * bx + by * by + bz * bz).toDouble())
                        if (!fopActive && hasAccel &&
                            SensorManager.getRotationMatrix(rotMatrix, null, accel, mag)
                        ) {
                            SensorManager.getOrientation(rotMatrix, orient)
                            val az = Math.toDegrees(orient[0].toDouble())
                            pitchDeg = Math.toDegrees(orient[1].toDouble())
                            rollDeg = Math.toDegrees(orient[2].toDouble())
                            tiltDeg = hypot(pitchDeg, rollDeg)
                            emitHeading(az, if (isUnreliable) 40.0 else 14.0, alreadyTrueNorth = false)
                        }
                    }

                    Sensor.TYPE_ROTATION_VECTOR -> {
                        SensorManager.getRotationMatrixFromVector(rotMatrix, event.values)
                        SensorManager.getOrientation(rotMatrix, orient)
                        pitchDeg = Math.toDegrees(orient[1].toDouble())
                        rollDeg = Math.toDegrees(orient[2].toDouble())
                        tiltDeg = hypot(pitchDeg, rollDeg)
                        if (!fopActive) {
                            val az = Math.toDegrees(orient[0].toDouble())
                            emitHeading(az, if (isUnreliable) 38.0 else 10.0, alreadyTrueNorth = false)
                        }
                    }

                    Sensor.TYPE_ACCELEROMETER -> {
                        accel[0] = event.values[0]
                        accel[1] = event.values[1]
                        accel[2] = event.values[2]
                        hasAccel = true
                        if (abs(pitchDeg) < 0.01 && abs(rollDeg) < 0.01) {
                            val g = hypot(accel[0].toDouble(), hypot(accel[1].toDouble(), accel[2].toDouble()))
                            if (g > 1.0) {
                                tiltDeg = Math.toDegrees(kotlin.math.acos((accel[2] / g).coerceIn(-1.0, 1.0)))
                            }
                        }
                    }
                }
            }
        }

        sensorManager.registerListener(sensorListener, magSensor, SensorManager.SENSOR_DELAY_UI)
        sensorManager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)?.let { rv ->
            sensorManager.registerListener(sensorListener, rv, SensorManager.SENSOR_DELAY_UI)
        }
        sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)?.let { acc ->
            sensorManager.registerListener(sensorListener, acc, SensorManager.SENSOR_DELAY_UI)
        }

        awaitClose {
            runCatching { fopClient?.removeOrientationUpdates(fopListener) }
            runCatching { sensorManager.unregisterListener(sensorListener) }
            runCatching { executor.shutdown() }
            if (Looper.myLooper() == Looper.getMainLooper()) {
                // Cleanup complete on main looper
            }
        }
    }
}
