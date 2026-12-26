package com.noon.wear.qibla

import android.Manifest
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.compose.foundation.lazy.AutoCenteringParams
import androidx.wear.compose.foundation.lazy.ScalingLazyColumn
import androidx.wear.compose.foundation.lazy.items
import androidx.wear.compose.foundation.lazy.rememberScalingLazyListState
import androidx.wear.compose.material.ChipDefaults
import androidx.wear.compose.material.CompactChip
import androidx.wear.compose.material.PositionIndicator
import androidx.wear.compose.material.Scaffold
import androidx.wear.compose.material.Text
import androidx.wear.compose.material.TimeText
import com.google.android.gms.wearable.Wearable
import com.noon.design.NoonTokens
import com.noon.wear.haptics.NoonHapticsEngine
import com.noon.wear.i18n.WatchLocale
import com.noon.wear.i18n.WatchStrings
import com.noon.wear.location.WatchLocationController
import com.noon.wear.location.WatchScheduleDownloader
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import java.time.Instant
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

private val WatchCardSurface = Color(0xFF141818)
private val WatchErrorColor = Color(0xFFFFB4AB)
private val WatchPearl = Color(0xFFDCE6F5)
private val WatchMoonDark = Color(0xFF39435A)

private const val OLD_LOCATION_THRESHOLD_MS = 24L * 60L * 60L * 1000L

/**
 * Pure `#000000` OLED Wear OS Qibla Screen — Phase 6 (`W-Q-Kompas`, `W-Q-Matahari`, `W-Q-Bulan`,
 * `W-Q-Tali`, fixing B8 & C11, plus C7 no-Penang-default):
 *
 * 1. Checks watch sensors once and selects the first working method down the 5-tier ladder:
 *    Kompas -> Matahari (>= 5°) -> Bulan (10°..75°, >= 3% lit) -> Peta di telefon -> Arah dari utara.
 * 2. Locks onto the chosen method (only a tap changes methods) EXCEPT when magnetic strap
 *    interference hits Compass -> shows `W-Q-Tali` rescue prompt with the best currently working sky/phone method.
 * 3. Flags locations older than 24 hours and offers a 1-tap approximate update.
 * 4. Supports a debug-only `sensorOverride` to test every tier on Pixel Watch.
 */
@Composable
fun WearQiblaScreen(
    syncedLat: Double?,
    syncedLng: Double?,
    syncedZoneCode: String?,
    syncedDisplayArea: String? = null,
    locationUpdatedEpochMs: Long = 0L,
    appLanguage: String = "ms",
    reducedSensory: Boolean,
    sensorOverride: DebugQiblaSensorOverride = DebugQiblaSensorOverride.NONE,
    onDetectedDifferentZone: ((WatchScheduleDownloader.DetectedZone) -> Unit)? = null,
    onClose: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val strings = remember(appLanguage) { WatchLocale.forLang(appLanguage) }
    val compassRepo = remember(context) { WearCompassRepository(context.applicationContext) }
    val rawHasMag = remember(compassRepo) { compassRepo.hasMagnetometer() }
    val hasMag = rawHasMag &&
        sensorOverride != DebugQiblaSensorOverride.NO_COMPASS &&
        sensorOverride != DebugQiblaSensorOverride.NO_COMPASS_NO_PHONE

    val offlineZones = remember(context) { QiblaGeodesy.loadOfflineZones(context.applicationContext) }
    val syncedZoneEntry = remember(syncedZoneCode, offlineZones) {
        QiblaGeodesy.findZoneCoordinates(offlineZones, syncedZoneCode)
    }

    var manualZone by remember { mutableStateOf<OfflineZoneEntry?>(null) }
    var detectedZone by remember { mutableStateOf<WatchScheduleDownloader.DetectedZone?>(null) }
    var showZonePicker by remember { mutableStateOf(false) }
    var phoneConnected by remember { mutableStateOf(true) }
    var liveInstant by remember { mutableStateOf(Instant.now()) }
    var checkingLocation by remember { mutableStateOf(false) }
    var handoffStatus by remember { mutableStateOf<String?>(null) }
    var dismissedStrapWarning by remember { mutableStateOf(false) }

    // Check companion phone connection + hourly foreground location once on open
    LaunchedEffect(sensorOverride) {
        phoneConnected = if (sensorOverride == DebugQiblaSensorOverride.NO_COMPASS_NO_PHONE) {
            false
        } else {
            runCatching {
                Wearable.getNodeClient(context.applicationContext).connectedNodes.await().isNotEmpty()
            }.getOrDefault(false)
        }
        if (WatchLocationController.hasCoarseLocationPermission(context)) {
            when (val res = WatchLocationController.checkLocation(context, force = false)) {
                is WatchLocationController.CheckResult.DifferentZone -> {
                    detectedZone = res.detected
                    onDetectedDifferentZone?.invoke(res.detected)
                }
                else -> Unit
            }
        }
    }

    val coarsePermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            scope.launch {
                checkingLocation = true
                when (val res = WatchLocationController.checkLocation(context, force = true)) {
                    is WatchLocationController.CheckResult.DifferentZone -> {
                        detectedZone = res.detected
                        onDetectedDifferentZone?.invoke(res.detected)
                    }
                    else -> Unit
                }
                checkingLocation = false
            }
        }
    }

    val activeLat: Double? = manualZone?.lat ?: detectedZone?.lat ?: syncedLat ?: syncedZoneEntry?.lat
    val activeLng: Double? = manualZone?.lng ?: detectedZone?.lng ?: syncedLng ?: syncedZoneEntry?.lng
    val activeZoneCode: String = manualZone?.code ?: detectedZone?.zone ?: syncedZoneCode ?: syncedZoneEntry?.code ?: ""
    val activeAreaLabel: String = manualZone?.name?.substringBefore(",")?.trim()?.takeIf { it.isNotBlank() }
        ?: detectedZone?.district?.takeIf { it.isNotBlank() }
        ?: syncedDisplayArea?.takeIf { it.isNotBlank() }
        ?: syncedZoneEntry?.name?.substringBefore(",")?.trim()?.takeIf { it.isNotBlank() }
        ?: activeZoneCode

    if (showZonePicker) {
        OfflineZonePickerView(
            zones = offlineZones,
            selectedCode = activeZoneCode,
            strings = strings,
            onSelect = { chosen ->
                manualZone = chosen
                showZonePicker = false
            },
            onCancel = { showZonePicker = false }
        )
        return
    }

    // C7: Never silently default to Penang! Ask user cleanly when no place exists.
    if (activeLat == null || activeLng == null) {
        MissingLocationQiblaPrompt(
            strings = strings,
            checkingLocation = checkingLocation,
            onRequestLocation = {
                if (WatchLocationController.hasCoarseLocationPermission(context)) {
                    scope.launch {
                        checkingLocation = true
                        val res = WatchLocationController.checkLocation(context, force = true)
                        if (res is WatchLocationController.CheckResult.DifferentZone) {
                            detectedZone = res.detected
                            onDetectedDifferentZone?.invoke(res.detected)
                        }
                        checkingLocation = false
                    }
                } else {
                    coarsePermissionLauncher.launch(Manifest.permission.ACCESS_COARSE_LOCATION)
                }
            },
            onChooseZone = { showZonePicker = true },
            onClose = onClose
        )
        return
    }

    val geodesy = remember(activeLat, activeLng) {
        QiblaGeodesy.computeQiblaGeodesy(activeLat, activeLng)
    }

    // Refresh solar/lunar positions every 15 s
    LaunchedEffect(Unit) {
        while (true) {
            liveInstant = Instant.now()
            delay(15_000L)
        }
    }

    val solar = remember(activeLat, activeLng, liveInstant, geodesy.bearingDeg) {
        QiblaGeodesy.computeSolarPosition(activeLat, activeLng, liveInstant, geodesy.bearingDeg)
    }
    val lunar = remember(activeLat, activeLng, liveInstant, geodesy.bearingDeg) {
        WearLunarPosition.computeLunarPosition(activeLat, activeLng, liveInstant, geodesy.bearingDeg)
    }
    val sunUsable = solar.elevationDeg >= 5.0 && solar.elevationDeg < 82.0
    val moonUsable = lunar.isUsableForQibla

    // Check sensors ONCE on open -> lock initial method from 5-tier ladder (only a tap swaps!)
    val initialMethod = remember(hasMag, sunUsable, moonUsable, phoneConnected, sensorOverride) {
        QiblaGeodesy.selectBestWatchQiblaMethod(
            hasLocation = true,
            hasCompass = hasMag,
            compassSteady = hasMag,
            sunElevationDeg = solar.elevationDeg,
            moonUsable = moonUsable,
            phoneConnected = phoneConnected
        )
    }
    var activeMethod by remember(sensorOverride) { mutableStateOf(initialMethod) }

    val telemetryFlow = remember(compassRepo, activeLat, activeLng, activeMethod, hasMag) {
        if (activeMethod == WearQiblaMethod.COMPASS && hasMag) {
            compassRepo.observeCompass(activeLat, activeLng)
        } else {
            null
        }
    }
    val telemetryState = telemetryFlow?.collectAsState(initial = null)?.value

    val trust = remember(hasMag, telemetryState, sensorOverride) {
        if (sensorOverride == DebugQiblaSensorOverride.STRAP_INTERFERENCE) {
            QiblaGeodesy.resolveWearCompassTrust(
                hasMagnetometer = true,
                measuredFluxUt = 84.0,
                expectedFluxUt = 42.0,
                errorConeDeg = 42.0,
                tiltDeg = 4.0,
                isUnreliable = true
            )
        } else {
            QiblaGeodesy.resolveWearCompassTrust(
                hasMagnetometer = hasMag,
                measuredFluxUt = telemetryState?.measuredFluxUt ?: 42.0,
                expectedFluxUt = telemetryState?.expectedFluxUt ?: 42.0,
                errorConeDeg = telemetryState?.errorConeDeg ?: 8.0,
                tiltDeg = telemetryState?.tiltDeg ?: 0.0,
                isUnreliable = telemetryState?.isUnreliable ?: false
            )
        }
    }

    val isOldLocation = remember(locationUpdatedEpochMs, detectedZone, manualZone) {
        detectedZone == null &&
            manualZone == null &&
            locationUpdatedEpochMs > 0L &&
            (System.currentTimeMillis() - locationUpdatedEpochMs) > OLD_LOCATION_THRESHOLD_MS
    }

    // Exception to method lock: Compass magnetic strap disturbance -> show W-Q-Tali rescue screen!
    if (activeMethod == WearQiblaMethod.COMPASS &&
        trust.trust == WearCompassTrust.STRAP_INTERFERENCE &&
        !dismissedStrapWarning
    ) {
        MagneticStrapRescueOverlay(
            strings = strings,
            sunUsable = sunUsable,
            moonUsable = moonUsable,
            phoneConnected = phoneConnected,
            onUseSun = { activeMethod = WearQiblaMethod.SUN },
            onUseMoon = { activeMethod = WearQiblaMethod.MOON },
            onOpenPhoneMap = {
                scope.launch {
                    val ok = PhoneMapHandoff.openSatelliteMapOnPhone(context.applicationContext)
                    handoffStatus = if (ok) strings.qiblaSentToPhone else strings.qiblaPhoneOffline
                }
            },
            onUseNorthBearing = { activeMethod = WearQiblaMethod.NORTH_BEARING },
            onRetryCompass = { dismissedStrapWarning = true }
        )
        return
    }

    val headingDeg = telemetryState?.trueHeadingDeg ?: 0.0
    val relativeDeltaDeg = QiblaGeodesy.shortestAngleDeltaDeg(headingDeg, geodesy.bearingDeg)
    val isAligned = !geodesy.isNearKaaba &&
        activeMethod == WearQiblaMethod.COMPASS &&
        telemetryState != null &&
        trust.canFireLockHaptic &&
        abs(relativeDeltaDeg) <= 3.0

    var wasAligned by remember { mutableStateOf(false) }
    LaunchedEffect(isAligned) {
        if (isAligned && !wasAligned) {
            NoonHapticsEngine.vibrateQiblaAlignment(context, reducedSensory)
        }
        wasAligned = isAligned
    }

    // Tap to cycle next available method explicitly (never auto-switches!)
    fun cycleNextMethod() {
        val available = buildList {
            if (hasMag) add(WearQiblaMethod.COMPASS)
            if (sunUsable) {
                add(WearQiblaMethod.SUN)
                add(WearQiblaMethod.SHADOW)
            }
            if (moonUsable) add(WearQiblaMethod.MOON)
            if (phoneConnected) add(WearQiblaMethod.PHONE_MAP)
            add(WearQiblaMethod.NORTH_BEARING)
        }
        val idx = available.indexOf(activeMethod)
        activeMethod = available[(idx + 1) % available.size]
        dismissedStrapWarning = false
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(NoonTokens.watch)
    ) {
        when (activeMethod) {
            WearQiblaMethod.COMPASS -> CompassBezelCanvas(
                relativeQiblaDeg = relativeDeltaDeg,
                errorConeDeg = trust.effectiveErrorConeDeg,
                isAligned = isAligned,
                trust = trust.trust,
                tiltDeg = telemetryState?.tiltDeg ?: 0.0
            )
            WearQiblaMethod.SUN -> SkyDialBezelCanvas(
                qiblaOffsetDeg = solar.sunToQiblaOffsetDeg,
                mode = WearQiblaMethod.SUN,
                moonLitFraction = 0.0,
                moonBrightSideDeg = 0.0
            )
            WearQiblaMethod.SHADOW -> SkyDialBezelCanvas(
                qiblaOffsetDeg = solar.shadowToQiblaOffsetDeg,
                mode = WearQiblaMethod.SHADOW,
                moonLitFraction = 0.0,
                moonBrightSideDeg = 0.0
            )
            WearQiblaMethod.MOON -> SkyDialBezelCanvas(
                qiblaOffsetDeg = lunar.moonToQiblaOffsetDeg,
                mode = WearQiblaMethod.MOON,
                moonLitFraction = lunar.litFraction,
                moonBrightSideDeg = lunar.brightSideDeg
            )
            else -> CompassBezelCanvas(
                relativeQiblaDeg = geodesy.bearingDeg,
                errorConeDeg = 6.0,
                isAligned = false,
                trust = WearCompassTrust.HIGH,
                tiltDeg = 0.0
            )
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 22.dp, vertical = 18.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            // Top subtle status (kept out of 12-o'clock sun/moon marker space)
            Spacer(modifier = Modifier.height(if (activeMethod == WearQiblaMethod.COMPASS) 6.dp else 30.dp))

            // Center readout matching W-Q-Kompas, W-Q-Matahari, W-Q-Bulan
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier.padding(horizontal = 6.dp)
            ) {
                when (activeMethod) {
                    WearQiblaMethod.COMPASS -> {
                        if (geodesy.isNearKaaba) {
                            Text(
                                text = "Masjid al-Haram",
                                color = NoonTokens.emerald,
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold
                            )
                        } else if (trust.trust == WearCompassTrust.TILT_WARN) {
                            Text(
                                text = strings.qiblaHoldFlat,
                                color = NoonTokens.warning,
                                fontSize = 14.sp,
                                fontWeight = FontWeight.SemiBold,
                                textAlign = TextAlign.Center
                            )
                        } else {
                            Text(
                                text = if (isAligned) strings.menuQibla.uppercase() else "${abs(relativeDeltaDeg).roundToInt()}°",
                                color = if (isAligned) NoonTokens.emerald else NoonTokens.gold,
                                fontSize = if (isAligned) 20.sp else 32.sp,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                text = if (isAligned) {
                                    strings.qiblaAligned
                                } else if (relativeDeltaDeg >= 0) {
                                    strings.qiblaTurnRight
                                } else {
                                    strings.qiblaTurnLeft
                                },
                                color = if (isAligned) NoonTokens.emerald else NoonTokens.text,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                        Text(
                            text = "$activeAreaLabel · ${strings.qiblaAccuracyPlusMinus(trust.effectiveErrorConeDeg.roundToInt())}",
                            color = NoonTokens.muted,
                            fontSize = 10.5.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    WearQiblaMethod.SUN -> {
                        Text(
                            text = strings.qiblaPointSunLine,
                            color = NoonTokens.text,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            textAlign = TextAlign.Center
                        )
                        Spacer(modifier = Modifier.height(2.dp))
                        Text(
                            text = strings.qiblaGoldIsQibla,
                            color = NoonTokens.gold,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            text = strings.qiblaDontStareSun,
                            color = NoonTokens.muted,
                            fontSize = 10.sp
                        )
                    }

                    WearQiblaMethod.SHADOW -> {
                        Text(
                            text = strings.qiblaPointShadowLine,
                            color = NoonTokens.text,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            textAlign = TextAlign.Center
                        )
                        Spacer(modifier = Modifier.height(2.dp))
                        Text(
                            text = strings.qiblaGoldIsQibla,
                            color = NoonTokens.gold,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }

                    WearQiblaMethod.MOON -> {
                        Text(
                            text = strings.qiblaPointMoonLine,
                            color = NoonTokens.text,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            textAlign = TextAlign.Center
                        )
                        Spacer(modifier = Modifier.height(2.dp))
                        Text(
                            text = strings.qiblaGoldIsQibla,
                            color = NoonTokens.gold,
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            text = strings.qiblaMoonHeightDeg(lunar.altitudeDeg.roundToInt()),
                            color = NoonTokens.muted,
                            fontSize = 10.sp
                        )
                    }

                    WearQiblaMethod.PHONE_MAP -> {
                        Text(
                            text = strings.qiblaPhoneMapBtn,
                            color = NoonTokens.text,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold,
                            textAlign = TextAlign.Center
                        )
                        Text(
                            text = "$activeAreaLabel · ${geodesy.bearingDeg.roundToInt()}°",
                            color = NoonTokens.muted,
                            fontSize = 11.sp
                        )
                        Spacer(modifier = Modifier.height(6.dp))
                        CompactChip(
                            onClick = {
                                scope.launch {
                                    val ok = PhoneMapHandoff.openSatelliteMapOnPhone(context.applicationContext)
                                    handoffStatus = if (ok) strings.qiblaSentToPhone else strings.qiblaPhoneOffline
                                    delay(2500L)
                                    handoffStatus = null
                                }
                            },
                            label = {
                                Text(
                                    text = strings.qiblaPhoneMapBtn,
                                    color = NoonTokens.watch,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            },
                            colors = ChipDefaults.chipColors(backgroundColor = NoonTokens.gold)
                        )
                    }

                    WearQiblaMethod.NORTH_BEARING -> {
                        Text(
                            text = strings.qiblaFromNorthText(geodesy.bearingDeg.roundToInt()),
                            color = NoonTokens.gold,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold,
                            textAlign = TextAlign.Center
                        )
                        Spacer(modifier = Modifier.height(2.dp))
                        Text(
                            text = activeAreaLabel,
                            color = NoonTokens.muted,
                            fontSize = 11.5.sp,
                            textAlign = TextAlign.Center
                        )
                    }
                }

                if (isOldLocation) {
                    Spacer(modifier = Modifier.height(3.dp))
                    Text(
                        text = strings.qiblaOldLocationHint,
                        color = NoonTokens.warning,
                        fontSize = 9.5.sp,
                        modifier = Modifier.clickable {
                            if (WatchLocationController.hasCoarseLocationPermission(context)) {
                                scope.launch {
                                    checkingLocation = true
                                    val res = WatchLocationController.checkLocation(context, force = true)
                                    if (res is WatchLocationController.CheckResult.DifferentZone) {
                                        detectedZone = res.detected
                                        onDetectedDifferentZone?.invoke(res.detected)
                                    }
                                    checkingLocation = false
                                }
                            } else {
                                coarsePermissionLauncher.launch(Manifest.permission.ACCESS_COARSE_LOCATION)
                            }
                        }
                    )
                }

                if (handoffStatus != null) {
                    Text(
                        text = handoffStatus!!,
                        color = NoonTokens.emerald,
                        fontSize = 9.5.sp
                    )
                }
            }

            // Bottom explicit tap controls (only user tap swaps methods)
            Row(
                horizontalArrangement = Arrangement.spacedBy(4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                val swapLabel = when (activeMethod) {
                    WearQiblaMethod.SUN -> strings.qiblaShadowMode
                    WearQiblaMethod.SHADOW -> strings.qiblaSunMode
                    WearQiblaMethod.COMPASS -> when {
                        sunUsable -> strings.qiblaSunMode
                        moonUsable -> strings.qiblaMoonMode
                        else -> strings.qiblaMapBtn
                    }
                    else -> if (hasMag) strings.menuQibla else strings.qiblaZoneBtn
                }
                CompactChip(
                    onClick = {
                        when (activeMethod) {
                            WearQiblaMethod.SUN -> activeMethod = WearQiblaMethod.SHADOW
                            WearQiblaMethod.SHADOW -> activeMethod = WearQiblaMethod.SUN
                            else -> cycleNextMethod()
                        }
                    },
                    label = { Text(swapLabel, fontSize = 10.sp, color = NoonTokens.gold) },
                    colors = ChipDefaults.chipColors(backgroundColor = WatchCardSurface)
                )
                CompactChip(
                    onClick = { showZonePicker = true },
                    label = { Text(strings.qiblaZoneBtn, fontSize = 10.sp, color = NoonTokens.text) },
                    colors = ChipDefaults.chipColors(backgroundColor = WatchCardSurface)
                )
                CompactChip(
                    onClick = onClose,
                    label = { Text(strings.backLabel, fontSize = 10.sp, color = NoonTokens.muted) },
                    colors = ChipDefaults.chipColors(backgroundColor = Color(0xFF0E1212))
                )
            }
        }
    }
}

/**
 * `W-Q-Tali.png`: Magnetic strap disturbance overlay offering the best currently working alternative.
 */
@Composable
private fun MagneticStrapRescueOverlay(
    strings: WatchStrings,
    sunUsable: Boolean,
    moonUsable: Boolean,
    phoneConnected: Boolean,
    onUseSun: () -> Unit,
    onUseMoon: () -> Unit,
    onOpenPhoneMap: () -> Unit,
    onUseNorthBearing: () -> Unit,
    onRetryCompass: () -> Unit
) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(NoonTokens.watch),
        contentAlignment = Alignment.Center
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val r = (minOf(size.width, size.height) / 2f) - 10f
            drawCircle(
                color = NoonTokens.gold.copy(alpha = 0.45f),
                radius = r,
                center = Offset(size.width / 2f, size.height / 2f),
                style = Stroke(
                    width = 3f,
                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(3f, 9f), 0f)
                )
            )
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 24.dp, vertical = 20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            Text(
                text = strings.qiblaCompassDisturbed,
                color = NoonTokens.gold,
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold,
                textAlign = TextAlign.Center
            )
            Text(
                text = strings.qiblaMagneticStrapQ,
                color = NoonTokens.text,
                fontSize = 12.sp,
                textAlign = TextAlign.Center
            )
            Spacer(modifier = Modifier.height(10.dp))

            // Primary gold button = best currently working sky/phone method
            val primaryLabel = when {
                sunUsable -> strings.qiblaUseSunBtn
                moonUsable -> strings.qiblaUseMoonBtn
                phoneConnected -> strings.qiblaPhoneMapBtn
                else -> strings.qiblaFromNorthText(0).substringBefore(" ")
            }
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .defaultMinSize(minHeight = 44.dp)
                    .background(NoonTokens.gold, RoundedCornerShape(22.dp))
                    .clickable {
                        when {
                            sunUsable -> onUseSun()
                            moonUsable -> onUseMoon()
                            phoneConnected -> onOpenPhoneMap()
                            else -> onUseNorthBearing()
                        }
                    }
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = primaryLabel,
                    color = NoonTokens.watch,
                    fontSize = 12.5.sp,
                    fontWeight = FontWeight.Bold
                )
            }

            Spacer(modifier = Modifier.height(6.dp))

            // Secondary button = Phone map (or North bearing if offline)
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .defaultMinSize(minHeight = 42.dp)
                    .background(WatchCardSurface, RoundedCornerShape(22.dp))
                    .clickable {
                        if (phoneConnected) onOpenPhoneMap() else onUseNorthBearing()
                    }
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = if (phoneConnected) strings.qiblaPhoneMapBtn else strings.qiblaTryAgainBtn,
                    color = NoonTokens.text,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold
                )
            }

            Spacer(modifier = Modifier.height(6.dp))
            Text(
                text = strings.qiblaTryAgainBtn,
                color = NoonTokens.muted,
                fontSize = 11.sp,
                modifier = Modifier
                    .clickable(onClick = onRetryCompass)
                    .padding(horizontal = 8.dp, vertical = 4.dp)
            )
        }
    }
}

@Composable
private fun MissingLocationQiblaPrompt(
    strings: WatchStrings,
    checkingLocation: Boolean,
    onRequestLocation: () -> Unit,
    onChooseZone: () -> Unit,
    onClose: () -> Unit
) {
    val listState = rememberScalingLazyListState()
    Scaffold(
        modifier = Modifier
            .fillMaxSize()
            .background(NoonTokens.watch),
        timeText = { TimeText() },
        positionIndicator = { PositionIndicator(scalingLazyListState = listState) }
    ) {
        ScalingLazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .background(NoonTokens.watch),
            state = listState,
            contentPadding = PaddingValues(start = 14.dp, end = 14.dp, top = 28.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
            autoCentering = AutoCenteringParams(itemIndex = 0)
        ) {
            item {
                Text(
                    text = strings.menuQibla,
                    color = NoonTokens.gold,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth()
                )
            }
            item {
                Text(
                    text = if (checkingLocation) strings.checkingLocation else strings.chooseLocationForQibla,
                    color = NoonTokens.text,
                    fontSize = 12.sp,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth()
                )
            }
            item {
                CompactChip(
                    modifier = Modifier.fillMaxWidth(),
                    onClick = onRequestLocation,
                    label = {
                        Text(
                            text = strings.allowLocationBtn,
                            color = NoonTokens.watch,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            textAlign = TextAlign.Center,
                            modifier = Modifier.fillMaxWidth()
                        )
                    },
                    colors = ChipDefaults.chipColors(backgroundColor = NoonTokens.gold)
                )
            }
            item {
                CompactChip(
                    modifier = Modifier.fillMaxWidth(),
                    onClick = onChooseZone,
                    label = {
                        Text(
                            text = strings.chooseZoneManually,
                            color = NoonTokens.text,
                            fontSize = 12.sp,
                            textAlign = TextAlign.Center,
                            modifier = Modifier.fillMaxWidth()
                        )
                    },
                    colors = ChipDefaults.chipColors(backgroundColor = WatchCardSurface)
                )
            }
            item {
                CompactChip(
                    onClick = onClose,
                    label = { Text(strings.backLabel, color = NoonTokens.muted, fontSize = 11.sp) },
                    colors = ChipDefaults.chipColors(backgroundColor = Color(0xFF0E1212))
                )
            }
        }
    }
}

@Composable
private fun CompassBezelCanvas(
    relativeQiblaDeg: Double,
    errorConeDeg: Double,
    isAligned: Boolean,
    trust: WearCompassTrust,
    tiltDeg: Double
) {
    Canvas(modifier = Modifier.fillMaxSize()) {
        val cx = size.width / 2f
        val cy = size.height / 2f
        val outerR = (minOf(size.width, size.height) / 2f) - 8f

        // 24 bezel ticks matching W-Q-Kompas.png
        for (i in 0 until 24) {
            val a = (i * 15.0 - 90.0) * PI / 180.0
            val r0 = outerR - 8f
            val r1 = outerR - 2f
            drawLine(
                color = Color(0xFF47524E),
                start = Offset(cx + (cos(a) * r0).toFloat(), cy + (sin(a) * r0).toFloat()),
                end = Offset(cx + (cos(a) * r1).toFloat(), cy + (sin(a) * r1).toFloat()),
                strokeWidth = 2f
            )
        }

        // Confidence band along bezel
        val arcColor = when {
            trust == WearCompassTrust.STRAP_INTERFERENCE -> WatchErrorColor.copy(alpha = 0.55f)
            trust == WearCompassTrust.CAUTION -> NoonTokens.warning.copy(alpha = 0.55f)
            isAligned -> NoonTokens.emerald.copy(alpha = 0.70f)
            else -> NoonTokens.gold.copy(alpha = 0.42f)
        }
        val sweep = (errorConeDeg * 2.0).coerceIn(10.0, 140.0).toFloat()
        val startAngle = (-90.0 + relativeQiblaDeg - sweep / 2.0).toFloat()
        drawArc(
            color = arcColor,
            startAngle = startAngle,
            sweepAngle = sweep,
            useCenter = false,
            topLeft = Offset(cx - outerR + 3f, cy - outerR + 3f),
            size = Size((outerR - 3f) * 2f, (outerR - 3f) * 2f),
            style = Stroke(width = 9f, cap = StrokeCap.Round)
        )

        // Fixed 12-o'clock top white triangle index
        val tri = Path().apply {
            moveTo(cx, cy - outerR - 1f)
            lineTo(cx - 6f, cy - outerR + 10f)
            lineTo(cx + 6f, cy - outerR + 10f)
            close()
        }
        drawPath(tri, color = if (isAligned) NoonTokens.emerald else NoonTokens.text)

        // Gold Kaaba circle & pointer stem
        val rad = ((relativeQiblaDeg - 90.0) * PI / 180.0)
        val badgeR = outerR - 24f
        val px = cx + (cos(rad) * badgeR).toFloat()
        val py = cy + (sin(rad) * badgeR).toFloat()
        val stemStartX = cx + (cos(rad) * (badgeR - 24f)).toFloat()
        val stemStartY = cy + (sin(rad) * (badgeR - 24f)).toFloat()
        val pointerColor = if (isAligned) NoonTokens.emerald else NoonTokens.gold

        drawLine(
            color = pointerColor,
            start = Offset(stemStartX, stemStartY),
            end = Offset(px, py),
            strokeWidth = 4f,
            cap = StrokeCap.Round
        )
        drawCircle(color = NoonTokens.watch, radius = 14f, center = Offset(px, py))
        drawCircle(color = pointerColor, radius = 14f, center = Offset(px, py), style = Stroke(width = 2.5f))
        drawRect(
            color = pointerColor,
            topLeft = Offset(px - 5f, py - 5f),
            size = Size(10f, 10f),
            style = Stroke(width = 1.8f)
        )

        if (tiltDeg > 18.0) {
            drawCircle(
                color = NoonTokens.warning.copy(alpha = 0.45f),
                radius = outerR - 14f,
                center = Offset(cx, cy),
                style = Stroke(width = 2f)
            )
        }
    }
}

@Composable
private fun SkyDialBezelCanvas(
    qiblaOffsetDeg: Double,
    mode: WearQiblaMethod,
    moonLitFraction: Double,
    moonBrightSideDeg: Double
) {
    Canvas(modifier = Modifier.fillMaxSize()) {
        val cx = size.width / 2f
        val cy = size.height / 2f
        val outerR = (minOf(size.width, size.height) / 2f) - 8f

        // 24 bezel ticks matching W-Q-Matahari & W-Q-Bulan
        for (i in 0 until 24) {
            val a = (i * 15.0 - 90.0) * PI / 180.0
            val r0 = outerR - 8f
            val r1 = outerR - 2f
            drawLine(
                color = Color(0xFF47524E),
                start = Offset(cx + (cos(a) * r0).toFloat(), cy + (sin(a) * r0).toFloat()),
                end = Offset(cx + (cos(a) * r1).toFloat(), cy + (sin(a) * r1).toFloat()),
                strokeWidth = 2f
            )
        }

        // Dashed 12 o'clock sight line
        drawLine(
            color = if (mode == WearQiblaMethod.MOON) WatchPearl else NoonTokens.text,
            start = Offset(cx, cy - outerR + 32f),
            end = Offset(cx, cy - outerR + 72f),
            strokeWidth = 2.8f,
            pathEffect = PathEffect.dashPathEffect(floatArrayOf(5f, 7f), 0f)
        )

        // 12 o'clock sky marker: Sun, Shadow ring, or real-phase Moon!
        val markerY = cy - outerR + 18f
        when (mode) {
            WearQiblaMethod.SUN -> {
                drawCircle(color = Color(0xFFF6D99A), radius = 12f, center = Offset(cx, markerY))
            }
            WearQiblaMethod.SHADOW -> {
                drawCircle(
                    color = NoonTokens.emerald,
                    radius = 10f,
                    center = Offset(cx, markerY),
                    style = Stroke(width = 2.5f)
                )
            }
            WearQiblaMethod.MOON -> {
                val mr = 12f
                drawCircle(color = WatchMoonDark, radius = mr, center = Offset(cx, markerY))
                rotate(degrees = moonBrightSideDeg.toFloat(), pivot = Offset(cx, markerY)) {
                    // Draw real-phase lit half/crescent/gibbous arc
                    val clamped = moonLitFraction.coerceIn(0.05, 0.98)
                    val termX = abs(1.0 - 2.0 * clamped).toFloat() * mr
                    val moonPath = Path().apply {
                        moveTo(cx - mr, markerY)
                        arcTo(
                            rect = androidx.compose.ui.geometry.Rect(cx - mr, markerY - mr, cx + mr, markerY + mr),
                            startAngleDegrees = 180f,
                            sweepAngleDegrees = 180f,
                            forceMoveTo = false
                        )
                        val sweepTerm = if (clamped >= 0.5) 180f else -180f
                        arcTo(
                            rect = androidx.compose.ui.geometry.Rect(
                                cx - mr,
                                markerY - termX.coerceAtLeast(0.5f),
                                cx + mr,
                                markerY + termX.coerceAtLeast(0.5f)
                            ),
                            startAngleDegrees = 0f,
                            sweepAngleDegrees = sweepTerm,
                            forceMoveTo = false
                        )
                        close()
                    }
                    drawPath(moonPath, color = WatchPearl)
                }
            }
            else -> Unit
        }

        // Gold Kaaba pointer circle & ray at qiblaOffsetDeg
        val rad = ((qiblaOffsetDeg - 90.0) * PI / 180.0)
        val badgeR = outerR - 24f
        val px = cx + (cos(rad) * badgeR).toFloat()
        val py = cy + (sin(rad) * badgeR).toFloat()
        val stemStartX = cx + (cos(rad) * (badgeR - 24f)).toFloat()
        val stemStartY = cy + (sin(rad) * (badgeR - 24f)).toFloat()

        drawLine(
            color = NoonTokens.gold,
            start = Offset(stemStartX, stemStartY),
            end = Offset(px, py),
            strokeWidth = 4f,
            cap = StrokeCap.Round
        )
        drawCircle(color = NoonTokens.watch, radius = 14f, center = Offset(px, py))
        drawCircle(color = NoonTokens.gold, radius = 14f, center = Offset(px, py), style = Stroke(width = 2.5f))
        drawRect(
            color = NoonTokens.gold,
            topLeft = Offset(px - 5f, py - 5f),
            size = Size(10f, 10f),
            style = Stroke(width = 1.8f)
        )
    }
}

@Composable
private fun OfflineZonePickerView(
    zones: List<OfflineZoneEntry>,
    selectedCode: String,
    strings: WatchStrings,
    onSelect: (OfflineZoneEntry) -> Unit,
    onCancel: () -> Unit
) {
    val listState = rememberScalingLazyListState()
    Scaffold(
        modifier = Modifier
            .fillMaxSize()
            .background(NoonTokens.watch),
        timeText = { TimeText() },
        positionIndicator = { PositionIndicator(scalingLazyListState = listState) }
    ) {
        ScalingLazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .background(NoonTokens.watch),
            state = listState,
            contentPadding = PaddingValues(start = 12.dp, end = 12.dp, top = 28.dp, bottom = 34.dp),
            verticalArrangement = Arrangement.spacedBy(5.dp),
            autoCentering = AutoCenteringParams(itemIndex = 0)
        ) {
            item {
                Text(
                    text = strings.chooseZoneManually,
                    color = NoonTokens.gold,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth()
                )
            }
            item {
                CompactChip(
                    onClick = onCancel,
                    label = { Text(strings.backLabel, fontSize = 11.sp, color = NoonTokens.muted) },
                    colors = ChipDefaults.chipColors(backgroundColor = WatchCardSurface)
                )
            }
            items(zones, key = { it.code }) { z ->
                val isSelected = z.code.equals(selectedCode, ignoreCase = true)
                CompactChip(
                    modifier = Modifier.fillMaxWidth(),
                    onClick = { onSelect(z) },
                    label = {
                        Text(
                            text = "${z.code} · ${z.region}",
                            fontSize = 11.sp,
                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                            color = if (isSelected) NoonTokens.gold else NoonTokens.text,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    },
                    colors = ChipDefaults.chipColors(
                        backgroundColor = if (isSelected) Color(0xFF19231E) else WatchCardSurface
                    )
                )
            }
        }
    }
}
