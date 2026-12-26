package com.noon.wear.qibla

import android.Manifest
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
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
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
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
import com.noon.design.NoonTokens
import com.noon.wear.haptics.NoonHapticsEngine
import com.noon.wear.i18n.WatchLocale
import com.noon.wear.i18n.WatchStrings
import com.noon.wear.location.WatchLocationController
import com.noon.wear.location.WatchScheduleDownloader
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.Instant
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

private enum class WearQiblaView {
    COMPASS,
    SUN,
    ZONES
}

private val WatchCardSurface = Color(0xFF141818)
private val WatchErrorColor = Color(0xFFFFB4AB)

/**
 * Pure `#000000` OLED Wear OS Honest Qibla Screen:
 * - Phase 5 (C7): NEVER silently defaults to Penang when unsynced/unlocated. Prompts user to
 *   allow approximate watch location or pick a zone first.
 * - Phase 5 (C9): Full 4-language localization (`ms`, `en`, `id`, `ar`).
 * - Checks watch approximate location at most once per hour on open (`WatchLocationController`).
 * - Honest Sensor Compass with bezel azimuth ring, dynamic Uncertainty Arc, flat-wrist Spirit Ring,
 *   ±3° Emerald lock + double-tick haptic, and live Magnetic Watch-Strap Rescue µT bar.
 * - Offline Celestial Sun & Shadow Dial (auto-selected on compass-less watches) + 1-tap phone map handoff.
 */
@Composable
fun WearQiblaScreen(
    syncedLat: Double?,
    syncedLng: Double?,
    syncedZoneCode: String?,
    syncedDisplayArea: String? = null,
    appLanguage: String = "ms",
    reducedSensory: Boolean,
    onDetectedDifferentZone: ((WatchScheduleDownloader.DetectedZone) -> Unit)? = null,
    onClose: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val strings = remember(appLanguage) { WatchLocale.forLang(appLanguage) }
    val compassRepo = remember(context) { WearCompassRepository(context.applicationContext) }
    val hasMag = remember(compassRepo) { compassRepo.hasMagnetometer() }
    val offlineZones = remember(context) { QiblaGeodesy.loadOfflineZones(context.applicationContext) }

    val syncedZoneEntry = remember(syncedZoneCode, offlineZones) {
        QiblaGeodesy.findZoneCoordinates(offlineZones, syncedZoneCode)
    }
    var manualZone by remember { mutableStateOf<OfflineZoneEntry?>(null) }
    var detectedZone by remember { mutableStateOf<WatchScheduleDownloader.DetectedZone?>(null) }
    var viewMode by remember {
        mutableStateOf(if (hasMag) WearQiblaView.COMPASS else WearQiblaView.SUN)
    }
    var shadowMode by remember { mutableStateOf(false) }
    var handoffStatus by remember { mutableStateOf<String?>(null) }
    var liveInstant by remember { mutableStateOf(Instant.now()) }
    var checkingLocation by remember { mutableStateOf(false) }

    // Hourly foreground approximate location check when Qibla opens (Phase 5)
    LaunchedEffect(Unit) {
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

    // Resolve coordinates strictly from manual selection, synced schedule, or fresh watch fix (NEVER fake Penang!)
    val activeLat: Double? = manualZone?.lat ?: detectedZone?.lat ?: syncedLat ?: syncedZoneEntry?.lat
    val activeLng: Double? = manualZone?.lng ?: detectedZone?.lng ?: syncedLng ?: syncedZoneEntry?.lng
    val activeZoneCode: String = manualZone?.code ?: detectedZone?.zone ?: syncedZoneCode ?: syncedZoneEntry?.code ?: ""
    val activeAreaLabel: String = manualZone?.name?.substringBefore(",")?.trim()?.takeIf { it.isNotBlank() }
        ?: detectedZone?.district?.takeIf { it.isNotBlank() }
        ?: syncedDisplayArea?.takeIf { it.isNotBlank() }
        ?: syncedZoneEntry?.name?.substringBefore(",")?.trim()?.takeIf { it.isNotBlank() }
        ?: activeZoneCode

    if (viewMode == WearQiblaView.ZONES) {
        OfflineZonePickerView(
            zones = offlineZones,
            selectedCode = activeZoneCode,
            strings = strings,
            onSelect = { chosen ->
                manualZone = chosen
                viewMode = if (hasMag) WearQiblaView.COMPASS else WearQiblaView.SUN
            },
            onCancel = {
                viewMode = if (hasMag) WearQiblaView.COMPASS else WearQiblaView.SUN
            }
        )
        return
    }

    // Phase 5 (C7): If watch has NEVER synced or picked a location, ask cleanly instead of pretending Penang!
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
            onChooseZone = { viewMode = WearQiblaView.ZONES },
            onClose = onClose
        )
        return
    }

    val geodesy = remember(activeLat, activeLng) {
        QiblaGeodesy.computeQiblaGeodesy(activeLat, activeLng)
    }

    LaunchedEffect(viewMode) {
        if (viewMode == WearQiblaView.SUN) {
            while (true) {
                liveInstant = Instant.now()
                delay(15_000L)
            }
        }
    }

    val solar = remember(activeLat, activeLng, liveInstant, geodesy.bearingDeg) {
        QiblaGeodesy.computeSolarPosition(activeLat, activeLng, liveInstant, geodesy.bearingDeg)
    }

    val telemetryFlow = remember(compassRepo, activeLat, activeLng, viewMode) {
        if (viewMode == WearQiblaView.COMPASS) {
            compassRepo.observeCompass(activeLat, activeLng)
        } else {
            null
        }
    }
    val telemetryState = telemetryFlow?.collectAsState(initial = null)?.value

    val trust = remember(hasMag, telemetryState) {
        QiblaGeodesy.resolveWearCompassTrust(
            hasMagnetometer = hasMag,
            measuredFluxUt = telemetryState?.measuredFluxUt ?: 42.0,
            expectedFluxUt = telemetryState?.expectedFluxUt ?: 42.0,
            errorConeDeg = telemetryState?.errorConeDeg ?: 8.0,
            tiltDeg = telemetryState?.tiltDeg ?: 0.0,
            isUnreliable = telemetryState?.isUnreliable ?: false
        )
    }

    val headingDeg = telemetryState?.trueHeadingDeg ?: 0.0
    val relativeDeltaDeg = QiblaGeodesy.shortestAngleDeltaDeg(headingDeg, geodesy.bearingDeg)
    val isAligned = !geodesy.isNearKaaba &&
        viewMode == WearQiblaView.COMPASS &&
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

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(NoonTokens.watch)
    ) {
        if (viewMode == WearQiblaView.COMPASS) {
            CompassBezelCanvas(
                relativeQiblaDeg = relativeDeltaDeg,
                errorConeDeg = trust.effectiveErrorConeDeg,
                isAligned = isAligned,
                trust = trust.trust,
                tiltDeg = telemetryState?.tiltDeg ?: 0.0
            )
        } else {
            SunDialBezelCanvas(
                qiblaOffsetDeg = if (shadowMode) solar.shadowToQiblaOffsetDeg else solar.sunToQiblaOffsetDeg,
                shadowMode = shadowMode
            )
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 22.dp, vertical = 18.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(
                    text = "$activeAreaLabel · ${geodesy.bearingDeg.roundToInt()}° ${geodesy.cardinal}",
                    color = NoonTokens.muted,
                    fontFamily = FontFamily.Serif,
                    fontSize = 10.5.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                if (geodesy.isNearKaaba) {
                    Text(
                        text = "Masjid al-Haram",
                        color = NoonTokens.emerald,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }

            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier.padding(horizontal = 8.dp)
            ) {
                if (viewMode == WearQiblaView.COMPASS) {
                    when (trust.trust) {
                        WearCompassTrust.STRAP_INTERFERENCE -> {
                            Text(
                                text = strings.qiblaMagnetStrap,
                                color = WatchErrorColor,
                                fontSize = 12.5.sp,
                                fontWeight = FontWeight.Bold,
                                textAlign = TextAlign.Center
                            )
                            Text(
                                text = strings.qiblaLiftWrist,
                                color = NoonTokens.muted,
                                fontSize = 10.sp,
                                textAlign = TextAlign.Center
                            )
                        }
                        WearCompassTrust.TILT_WARN -> {
                            Text(
                                text = strings.qiblaHoldFlat,
                                color = NoonTokens.warning,
                                fontSize = 12.5.sp,
                                fontWeight = FontWeight.SemiBold,
                                textAlign = TextAlign.Center
                            )
                        }
                        WearCompassTrust.CAUTION -> {
                            Text(
                                text = "±${trust.effectiveErrorConeDeg.roundToInt()}° · ${strings.qiblaLiftWrist}",
                                color = NoonTokens.warning,
                                fontSize = 10.5.sp,
                                fontWeight = FontWeight.SemiBold,
                                textAlign = TextAlign.Center
                            )
                        }
                        else -> {
                            Text(
                                text = if (isAligned) strings.menuQibla.uppercase() else "${abs(relativeDeltaDeg).roundToInt()}°",
                                color = if (isAligned) NoonTokens.emerald else NoonTokens.gold,
                                fontSize = if (isAligned) 19.sp else 26.sp,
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
                                color = if (isAligned) NoonTokens.emerald else NoonTokens.muted,
                                fontSize = 11.sp
                            )
                        }
                    }
                } else {
                    Text(
                        text = if (shadowMode) strings.qiblaShadowMode else strings.qiblaSunMode,
                        color = NoonTokens.gold,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = when {
                            solar.isOverheadZenith -> "${solar.elevationDeg.roundToInt()}°"
                            solar.isNightOrLow -> strings.qiblaNoSkyUseMap
                            else -> "${solar.elevationDeg.roundToInt()}°"
                        },
                        color = if (solar.isUsable) NoonTokens.muted else NoonTokens.warning,
                        fontSize = 10.sp,
                        textAlign = TextAlign.Center
                    )
                }

                if (handoffStatus != null) {
                    Spacer(modifier = Modifier.height(2.dp))
                    Text(
                        text = handoffStatus!!,
                        color = NoonTokens.emerald,
                        fontSize = 9.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }

            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(3.dp)
            ) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    CompactChip(
                        onClick = {
                            if (viewMode == WearQiblaView.COMPASS) {
                                viewMode = WearQiblaView.SUN
                            } else if (hasMag) {
                                viewMode = WearQiblaView.COMPASS
                            } else {
                                shadowMode = !shadowMode
                            }
                        },
                        label = {
                            Text(
                                text = if (viewMode == WearQiblaView.COMPASS) {
                                    strings.qiblaSunMode
                                } else if (hasMag) {
                                    strings.menuQibla
                                } else if (shadowMode) {
                                    strings.qiblaSunMode
                                } else {
                                    strings.qiblaShadowMode
                                },
                                fontSize = 10.sp,
                                color = NoonTokens.gold
                            )
                        },
                        colors = ChipDefaults.chipColors(backgroundColor = WatchCardSurface)
                    )
                    CompactChip(
                        onClick = {
                            if (viewMode == WearQiblaView.SUN) {
                                shadowMode = !shadowMode
                            } else {
                                viewMode = WearQiblaView.ZONES
                            }
                        },
                        label = {
                            Text(
                                text = if (viewMode == WearQiblaView.SUN) {
                                    if (shadowMode) strings.qiblaSunMode else strings.qiblaShadowMode
                                } else {
                                    strings.qiblaZoneBtn
                                },
                                fontSize = 10.sp,
                                color = NoonTokens.text
                            )
                        },
                        colors = ChipDefaults.chipColors(backgroundColor = WatchCardSurface)
                    )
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
                                text = strings.qiblaMapBtn,
                                fontSize = 10.sp,
                                color = NoonTokens.emerald
                            )
                        },
                        colors = ChipDefaults.chipColors(backgroundColor = WatchCardSurface)
                    )
                }

                CompactChip(
                    onClick = onClose,
                    label = {
                        Text(
                            text = strings.backLabel,
                            fontSize = 10.sp,
                            color = NoonTokens.muted
                        )
                    },
                    colors = ChipDefaults.chipColors(backgroundColor = Color(0xFF0E1212))
                )
            }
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

        drawCircle(
            color = Color(0xFF222B28),
            radius = outerR,
            center = Offset(cx, cy),
            style = Stroke(width = 3f)
        )

        val arcColor = when {
            trust == WearCompassTrust.STRAP_INTERFERENCE -> WatchErrorColor.copy(alpha = 0.55f)
            trust == WearCompassTrust.CAUTION -> NoonTokens.warning.copy(alpha = 0.55f)
            isAligned -> NoonTokens.emerald.copy(alpha = 0.65f)
            else -> NoonTokens.gold.copy(alpha = 0.35f)
        }
        val sweep = (errorConeDeg * 2.0).coerceIn(8.0, 150.0).toFloat()
        val startAngle = (-90.0 + relativeQiblaDeg - sweep / 2.0).toFloat()
        drawArc(
            color = arcColor,
            startAngle = startAngle,
            sweepAngle = sweep,
            useCenter = false,
            topLeft = Offset(cx - outerR, cy - outerR),
            size = Size(outerR * 2f, outerR * 2f),
            style = Stroke(width = 9f, cap = StrokeCap.Round)
        )

        drawLine(
            color = if (isAligned) NoonTokens.emerald else Color(0xFF74847F),
            start = Offset(cx, cy - outerR - 4f),
            end = Offset(cx, cy - outerR + 10f),
            strokeWidth = 3.5f,
            cap = StrokeCap.Round
        )

        val rad = ((relativeQiblaDeg - 90.0) * PI / 180.0)
        val px = cx + (cos(rad) * (outerR - 6f)).toFloat()
        val py = cy + (sin(rad) * (outerR - 6f)).toFloat()
        val pointerColor = when {
            trust == WearCompassTrust.STRAP_INTERFERENCE -> WatchErrorColor
            isAligned -> NoonTokens.emerald
            else -> NoonTokens.gold
        }
        val diamond = Path().apply {
            moveTo(px, py - 8f)
            lineTo(px + 8f, py)
            lineTo(px, py + 8f)
            lineTo(px - 8f, py)
            close()
        }
        drawPath(path = diamond, color = pointerColor)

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
private fun SunDialBezelCanvas(
    qiblaOffsetDeg: Double,
    shadowMode: Boolean
) {
    Canvas(modifier = Modifier.fillMaxSize()) {
        val cx = size.width / 2f
        val cy = size.height / 2f
        val outerR = (minOf(size.width, size.height) / 2f) - 10f

        drawCircle(
            color = Color(0xFF222B28),
            radius = outerR,
            center = Offset(cx, cy),
            style = Stroke(width = 3f)
        )

        drawCircle(
            color = if (shadowMode) NoonTokens.muted else NoonTokens.warning,
            radius = 7f,
            center = Offset(cx, cy - outerR + 4f)
        )

        val rad = ((qiblaOffsetDeg - 90.0) * PI / 180.0)
        val px = cx + (cos(rad) * (outerR - 4f)).toFloat()
        val py = cy + (sin(rad) * (outerR - 4f)).toFloat()
        val diamond = Path().apply {
            moveTo(px, py - 8f)
            lineTo(px + 8f, py)
            lineTo(px, py + 8f)
            lineTo(px - 8f, py)
            close()
        }
        drawPath(path = diamond, color = NoonTokens.gold)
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
