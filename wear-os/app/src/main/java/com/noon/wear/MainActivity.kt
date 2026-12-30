package com.noon.wear

import android.Manifest
import android.content.Context
import android.hardware.display.DisplayManager
import android.os.Build
import android.os.Bundle
import android.view.Display
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.wear.compose.foundation.lazy.AutoCenteringParams
import androidx.wear.compose.foundation.lazy.ScalingLazyColumn
import androidx.wear.compose.foundation.lazy.items
import androidx.wear.compose.foundation.lazy.rememberScalingLazyListState
import androidx.wear.compose.material.ChipDefaults
import androidx.wear.compose.material.CompactChip
import androidx.wear.compose.material.MaterialTheme
import androidx.wear.compose.material.PositionIndicator
import androidx.wear.compose.material.Scaffold
import androidx.wear.compose.material.Switch
import androidx.wear.compose.material.SwitchDefaults
import androidx.wear.compose.material.Text
import androidx.wear.compose.material.TimeText
import androidx.wear.compose.material.ToggleChip
import androidx.wear.compose.material.ToggleChipDefaults
import androidx.wear.compose.material.Vignette
import androidx.wear.compose.material.VignettePosition
import com.noon.design.NoonLight
import com.noon.design.NoonTokens
import com.noon.wear.alarm.PrayerAlarmReceiver
import com.noon.wear.alarm.PrayerAlarmScheduler
import com.noon.wear.alarm.WatchNotificationHelper
import com.noon.wear.data.NoonDataStore
import com.noon.wear.data.PrayerScheduleResolver
import com.noon.wear.data.PrayerSnapshot
import com.noon.wear.data.ResolvedPrayerEvent
import com.noon.wear.data.WatchState
import com.noon.wear.data.WatchUserPreferences
import com.noon.wear.haptics.HapticProfile
import com.noon.wear.haptics.HapticStrength
import com.noon.wear.haptics.NoonHapticsEngine
import com.noon.wear.haptics.PrayerAlertPhase
import com.noon.wear.i18n.WatchLocale
import com.noon.wear.i18n.WatchStrings
import com.noon.wear.location.WatchLocationController
import com.noon.wear.location.WatchScheduleDownloader
import com.noon.wear.location.WatchSeasonHelper
import com.noon.wear.location.WatchSeasonOverlay
import com.noon.wear.qibla.DebugQiblaSensorOverride
import com.noon.wear.qibla.QiblaGeodesy
import com.noon.wear.qibla.WearCompassRepository
import com.noon.wear.qibla.WearQiblaScreen
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.math.floor

private enum class WatchScreen {
    HOME,
    VIBRATION,
    LOCATION,
    MORE,
    QIBLA
}

private val WatchSurface = Color(0xFF141818)
private val WatchNextRowPill = NoonTokens.watchNextRowPill
private val WatchSelectedGoldBg = Color(0xFF2B2313)
private val WatchMint = Color(0xFF83DDB9)

/**
 * Noon (ن) Wear OS Watch App — Phase 5 (`W-Home`, `W-Menu`, `W-Gaya`, `W-Lokasi`, `C1`–`C10`).
 *
 * - Pure `#000000` OLED canvas with `NoonLight` dual bezel halos (no ripples on watch).
 * - 4-item rotary-crown menu (`Kiblat`, `Getaran`, `Lokasi`, `Lagi`), all rows >= 48dp.
 * - Real system Always-On Ambient Mode observed via `DisplayManager.DisplayListener` (`STATE_DOZE` /
 *   `STATE_DOZE_SUSPEND`): thin outline only, zero glow, zero seconds, zero bright fills (`C10`).
 */
class MainActivity : ComponentActivity(), DisplayManager.DisplayListener {

    private var displayManager: DisplayManager? = null
    private val isAmbientState = mutableStateOf(false)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        displayManager = getSystemService(Context.DISPLAY_SERVICE) as? DisplayManager
        updateAmbientFromDisplay()

        val initialScreen = when {
            intent?.getBooleanExtra("open_qibla", false) == true -> WatchScreen.QIBLA
            intent?.getBooleanExtra("open_location_check", false) == true -> WatchScreen.LOCATION
            else -> WatchScreen.HOME
        }

        setContent {
            MaterialTheme {
                NoonWearRoot(
                    initialScreen = initialScreen,
                    isAmbient = isAmbientState.value
                )
            }
        }
    }

    override fun onResume() {
        super.onResume()
        displayManager?.registerDisplayListener(this, null)
        updateAmbientFromDisplay()
    }

    override fun onPause() {
        displayManager?.unregisterDisplayListener(this)
        super.onPause()
    }

    override fun onDisplayAdded(displayId: Int) = Unit
    override fun onDisplayRemoved(displayId: Int) = Unit
    override fun onDisplayChanged(displayId: Int) {
        if (displayId == Display.DEFAULT_DISPLAY) {
            updateAmbientFromDisplay()
        }
    }

    private fun updateAmbientFromDisplay() {
        val state = displayManager?.getDisplay(Display.DEFAULT_DISPLAY)?.state
        isAmbientState.value = (state == Display.STATE_DOZE || state == Display.STATE_DOZE_SUSPEND)
    }
}

@Composable
private fun NoonWearRoot(
    initialScreen: WatchScreen,
    isAmbient: Boolean
) {
    val context = LocalContext.current
    val store = remember(context) { NoonDataStore(context.applicationContext) }
    val state by store.stateFlow.collectAsState(
        initial = WatchState(
            schedule = null,
            preferences = WatchUserPreferences(),
            lastSyncedEpochMs = 0L
        )
    )
    val coroutineScope = rememberCoroutineScope()
    val strings = remember(state.preferences.appLanguage) {
        WatchLocale.forLang(state.preferences.appLanguage)
    }
    LaunchedEffect(state.preferences.appLanguage) {
        WatchNotificationHelper.ensureChannels(context.applicationContext, state.preferences.appLanguage)
    }
    val hasCompass = remember(context) {
        WearCompassRepository(context.applicationContext).hasMagnetometer()
    }

    var currentScreen by remember { mutableStateOf(initialScreen) }
    var detectedZonePrompt by remember { mutableStateOf<WatchScheduleDownloader.DetectedZone?>(null) }
    var debugSensorOverride by remember { mutableStateOf(DebugQiblaSensorOverride.NONE) }
    var now by remember { mutableStateOf(Instant.now()) }

    // Only tick clock while interactive (never burn ambient CPU cycles)
    LaunchedEffect(isAmbient) {
        if (!isAmbient) {
            now = Instant.now()
            while (true) {
                delay(30_000L)
                now = Instant.now()
            }
        }
    }

    // 280 ms OLED launch fade
    var entered by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { entered = true }
    val launchAlpha by animateFloatAsState(
        targetValue = if (entered) 1f else 0f,
        animationSpec = tween(durationMillis = 280),
        label = "noonWearLaunchFade"
    )

    var exactAlarmsAllowed by remember {
        mutableStateOf(PrayerAlarmScheduler.canScheduleExactAlarms(context))
    }
    var notificationsAllowed by remember {
        mutableStateOf(WatchNotificationHelper.canPostNotifications(context))
    }

    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner, context) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                exactAlarmsAllowed = PrayerAlarmScheduler.canScheduleExactAlarms(context)
                notificationsAllowed = WatchNotificationHelper.canPostNotifications(context)
                coroutineScope.launch {
                    WatchLocationController.publishWatchStatusToPhone(context.applicationContext)
                }
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    // Phase 5: On open, self-refresh timetable if <= 4 days left (C1) & run hourly approximate zone check
    LaunchedEffect(Unit) {
        WatchScheduleDownloader.refreshIfRunningLow(context.applicationContext)
        WatchLocationController.publishWatchStatusToPhone(context.applicationContext)
        if (WatchLocationController.hasCoarseLocationPermission(context)) {
            when (val res = WatchLocationController.checkLocation(context, force = false)) {
                is WatchLocationController.CheckResult.DifferentZone -> {
                    detectedZonePrompt = res.detected
                }
                else -> Unit
            }
        }
    }

    val snapshot = remember(state.schedule, state.preferences, now) {
        PrayerScheduleResolver.resolveSnapshot(
            schedule = state.schedule,
            prefs = state.preferences,
            now = now
        )
    }

    val seasonOverlay = remember(state.schedule?.timezone, state.schedule?.countryCode, state.preferences.appLanguage, now) {
        val zoneId = runCatching {
            ZoneId.of(state.schedule?.timezone ?: ZoneId.systemDefault().id)
        }.getOrElse { ZoneId.systemDefault() }
        val today = now.atZone(zoneId).toLocalDate()
        WatchSeasonHelper.resolve(
            context = context.applicationContext,
            today = today,
            strings = strings,
            countryCode = state.schedule?.countryCode?.ifBlank { "MY" } ?: "MY"
        )
    }

    // Phase 5 (C10): Real Always-On Ambient Mode — thin lines only, no glow, no seconds, no large fills!
    if (isAmbient) {
        NoonRealAmbientScreen(snapshot = snapshot, strings = strings)
        return
    }

    val updatePreference: ((WatchUserPreferences) -> WatchUserPreferences) -> Unit = { transform ->
        coroutineScope.launch {
            val updatedPrefs = store.updatePreferences(transform)
            PrayerAlarmScheduler.scheduleNextAlarm(
                context = context.applicationContext,
                schedule = state.schedule,
                prefs = updatedPrefs
            )
            PrayerAlarmScheduler.requestSurfaceUpdates(context.applicationContext)
            WatchLocationController.publishWatchStatusToPhone(context.applicationContext)
        }
    }

    when (currentScreen) {
        WatchScreen.QIBLA -> {
            WearQiblaScreen(
                syncedLat = state.schedule?.lat,
                syncedLng = state.schedule?.lng,
                syncedZoneCode = state.schedule?.zone,
                syncedDisplayArea = snapshot?.displayArea ?: state.schedule?.displayArea,
                locationUpdatedEpochMs = maxOf(state.lastSyncedEpochMs, state.lastLocationCheckEpochMs),
                appLanguage = state.preferences.appLanguage,
                reducedSensory = state.preferences.reducedSensoryHaptics,
                sensorOverride = if (PrayerAlarmReceiver.isDebuggableBuild(context)) {
                    debugSensorOverride
                } else {
                    DebugQiblaSensorOverride.NONE
                },
                onDetectedDifferentZone = { z -> detectedZonePrompt = z },
                onClose = { currentScreen = WatchScreen.HOME }
            )
        }

        WatchScreen.VIBRATION -> {
            VibrationStyleScreen(
                prefs = state.preferences,
                strings = strings,
                onSelectFollowPhone = {
                    updatePreference { it.copy(followPhoneHapticProfile = true) }
                    val previewProfile = HapticProfile.fromId(state.preferences.phoneHapticProfile)
                    NoonHapticsEngine.vibrate(
                        context = context,
                        phase = PrayerAlertPhase.WAKTU,
                        profile = previewProfile,
                        isPreview = true,
                        strength = HapticStrength.fromId(state.preferences.hapticStrength),
                        reducedSensory = state.preferences.reducedSensoryHaptics
                    )
                },
                onSelectStyle = { profile ->
                    updatePreference {
                        it.copy(
                            followPhoneHapticProfile = false,
                            hapticProfile = profile.id
                        )
                    }
                    NoonHapticsEngine.vibrate(
                        context = context,
                        phase = PrayerAlertPhase.WAKTU,
                        profile = profile,
                        isPreview = true,
                        strength = HapticStrength.fromId(state.preferences.hapticStrength),
                        reducedSensory = state.preferences.reducedSensoryHaptics
                    )
                },
                onUpdatePrefs = updatePreference,
                onBack = { currentScreen = WatchScreen.HOME }
            )
        }

        WatchScreen.LOCATION -> {
            WatchLocationScreen(
                currentArea = snapshot?.displayArea ?: state.schedule?.displayArea ?: state.schedule?.zone ?: "—",
                currentZoneCode = state.schedule?.zone ?: "",
                initialDetectedZone = detectedZonePrompt,
                strings = strings,
                onAdoptedZone = {
                    detectedZonePrompt = null
                    currentScreen = WatchScreen.HOME
                },
                onKeepCurrent = {
                    detectedZonePrompt = null
                    currentScreen = WatchScreen.HOME
                },
                onBack = { currentScreen = WatchScreen.HOME }
            )
        }

        WatchScreen.MORE -> {
            WatchMoreScreen(
                prefs = state.preferences,
                strings = strings,
                exactAlarmsAllowed = exactAlarmsAllowed,
                notificationsAllowed = notificationsAllowed,
                debugSensorOverride = debugSensorOverride,
                onCycleDebugSensorOverride = { debugSensorOverride = debugSensorOverride.next() },
                onUpdatePrefs = updatePreference,
                onPermissionsChanged = {
                    exactAlarmsAllowed = PrayerAlarmScheduler.canScheduleExactAlarms(context)
                    notificationsAllowed = WatchNotificationHelper.canPostNotifications(context)
                    coroutineScope.launch {
                        WatchLocationController.publishWatchStatusToPhone(context.applicationContext)
                    }
                },
                onBack = { currentScreen = WatchScreen.HOME }
            )
        }

        WatchScreen.HOME -> {
            WatchHomeScreen(
                launchAlpha = launchAlpha,
                snapshot = snapshot,
                seasonOverlay = seasonOverlay,
                prefs = state.preferences,
                strings = strings,
                hasCompass = hasCompass,
                exactAlarmsAllowed = exactAlarmsAllowed,
                detectedZonePrompt = detectedZonePrompt,
                now = now,
                onOpenQibla = { currentScreen = WatchScreen.QIBLA },
                onOpenVibration = { currentScreen = WatchScreen.VIBRATION },
                onOpenLocation = { currentScreen = WatchScreen.LOCATION },
                onOpenMore = { currentScreen = WatchScreen.MORE }
            )
        }
    }
}

@Composable
private fun WatchHomeScreen(
    launchAlpha: Float,
    snapshot: PrayerSnapshot?,
    seasonOverlay: WatchSeasonOverlay?,
    prefs: WatchUserPreferences,
    strings: WatchStrings,
    hasCompass: Boolean,
    exactAlarmsAllowed: Boolean,
    detectedZonePrompt: WatchScheduleDownloader.DetectedZone?,
    now: Instant,
    onOpenQibla: () -> Unit,
    onOpenVibration: () -> Unit,
    onOpenLocation: () -> Unit,
    onOpenMore: () -> Unit
) {
    val context = LocalContext.current
    val listState = rememberScalingLazyListState()
    val config = LocalConfiguration.current
    val screenDp = minOf(config.screenWidthDp, config.screenHeightDp).coerceAtLeast(180)
    val activeProfile = HapticProfile.fromId(prefs.effectiveHapticProfileId())

    Scaffold(
        modifier = Modifier
            .fillMaxSize()
            .background(NoonTokens.watch)
            .alpha(launchAlpha),
        timeText = { TimeText() },
        vignette = { Vignette(vignettePosition = VignettePosition.TopAndBottom) },
        positionIndicator = { PositionIndicator(scalingLazyListState = listState) }
    ) {
        ScalingLazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .background(NoonTokens.watch),
            state = listState,
            contentPadding = PaddingValues(
                start = 10.dp,
                end = 10.dp,
                top = 0.dp,
                bottom = 36.dp
            ),
            verticalArrangement = Arrangement.spacedBy(6.dp),
            autoCentering = AutoCenteringParams(itemIndex = 0)
        ) {
            // Item 0: Full-round W-Home hero with dual NoonLight halos around bezel (no ripples!)
            item {
                WatchHaloHero(
                    diameterDp = screenDp,
                    snapshot = snapshot,
                    seasonOverlay = seasonOverlay,
                    strings = strings,
                    onOpenLocation = onOpenLocation
                )
            }

            if (detectedZonePrompt != null) {
                item {
                    MenuPillRow(
                        title = strings.differentZoneTitle,
                        value = "${detectedZonePrompt.district} · ${detectedZonePrompt.zone}",
                        iconGlyph = "◎",
                        highlighted = true,
                        onClick = onOpenLocation
                    )
                }
            }

            if (!exactAlarmsAllowed) {
                item {
                    MenuPillRow(
                        title = strings.exactAlarmWarn,
                        value = strings.exactAlarmAllowBtn,
                        iconGlyph = "!",
                        highlighted = true,
                        onClick = {
                            runCatching {
                                context.startActivity(
                                    PrayerAlarmScheduler.buildExactAlarmSettingsIntent(context)
                                )
                            }
                        }
                    )
                }
            }

            if (snapshot != null) {
                item {
                    SectionLabel(strings.todaySchedule)
                }

                items(
                    items = snapshot.todayRows,
                    key = { it.prayer.key }
                ) { row ->
                    val isNext = row.instant == snapshot.next.instant
                    val isPassed = !isNext && !row.instant.isAfter(now)
                    ScheduleRowItem(
                        event = row,
                        isNext = isNext,
                        isPassed = isPassed
                    )
                }
            }

            // W-Menu: Four plain items (Kiblat, Getaran, Lokasi, Lagi) — >= 48dp each, showing current value
            item {
                Text(
                    text = strings.appName,
                    color = NoonTokens.gold,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    textAlign = TextAlign.Center,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 8.dp, bottom = 2.dp)
                )
            }

            item {
                MenuPillRow(
                    title = strings.menuQibla,
                    value = if (hasCompass) strings.compassReady else strings.sunModeOnly,
                    iconGlyph = "◇",
                    onClick = onOpenQibla
                )
            }

            item {
                val alertWord = if (prefs.masterHapticsEnabled) strings.onLabel else strings.offLabel
                MenuPillRow(
                    title = strings.menuVibration,
                    value = "${activeProfile.label} · $alertWord",
                    iconGlyph = "║",
                    onClick = onOpenVibration
                )
            }

            item {
                val locVal = if (snapshot != null) {
                    "${snapshot.displayArea} · ${snapshot.zoneCode}"
                } else {
                    strings.noScheduleYet
                }
                MenuPillRow(
                    title = strings.menuLocation,
                    value = locVal,
                    iconGlyph = "⌖",
                    onClick = onOpenLocation
                )
            }

            item {
                MenuPillRow(
                    title = strings.menuMore,
                    value = null,
                    iconGlyph = "≡",
                    onClick = onOpenMore
                )
            }
        }
    }
}

@Composable
private fun WatchHaloHero(
    diameterDp: Int,
    snapshot: PrayerSnapshot?,
    seasonOverlay: WatchSeasonOverlay?,
    strings: WatchStrings,
    onOpenLocation: () -> Unit
) {
    val density = LocalDensity.current
    val innerStrokePx = with(density) { 4.2.dp.toPx() }
    val outerStrokePx = with(density) { 3.0.dp.toPx() }

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .aspectRatio(1f),
        contentAlignment = Alignment.Center
    ) {
        if (snapshot != null) {
            val innerLeft = (12 - floor(snapshot.progress * 12f).toInt()).coerceIn(1, 12)
            Canvas(modifier = Modifier.fillMaxSize()) {
                val cx = size.width / 2f
                val cy = size.height / 2f
                val maxR = minOf(size.width, size.height) / 2f

                drawIntoCanvas { canvas ->
                    val nc = canvas.nativeCanvas
                    if (seasonOverlay != null) {
                        val outerR = maxR * 0.94f
                        NoonLight.draw(
                            canvas = nc,
                            at = NoonLight.circle(cx, cy, outerR),
                            dashes = seasonOverlay.dashes,
                            left = seasonOverlay.left,
                            width = outerStrokePx,
                            style = seasonOverlay.style,
                            whole = seasonOverlay.whole,
                            lastUnconfirmed = seasonOverlay.lastUnconfirmed,
                            small = true,
                            showNow = !seasonOverlay.whole
                        )
                    }
                    val innerR = if (seasonOverlay != null) maxR * 0.84f else maxR * 0.90f
                    NoonLight.draw(
                        canvas = nc,
                        at = NoonLight.circle(cx, cy, innerR),
                        dashes = 12,
                        left = innerLeft,
                        width = innerStrokePx,
                        style = NoonLight.GOLD,
                        whole = false,
                        small = true,
                        showNow = true
                    )
                }
            }

            val countdownText = formatWatchHeroCountdown(snapshot.remainingMinutes)
            val isCompact = diameterDp <= 200
            Column(
                modifier = Modifier.padding(horizontal = 28.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center
            ) {
                Spacer(modifier = Modifier.height(10.dp))
                Text(
                    text = "${snapshot.next.label} · ${snapshot.next.displayTime}",
                    style = TextStyle(
                        color = NoonTokens.text,
                        fontFamily = FontFamily.Serif,
                        fontSize = if (isCompact) 14.sp else 16.sp,
                        fontWeight = FontWeight.SemiBold,
                        fontFeatureSettings = "tnum"
                    ),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = countdownText,
                    style = TextStyle(
                        color = NoonTokens.gold,
                        fontFamily = FontFamily.SansSerif,
                        fontSize = if (isCompact) 30.sp else 36.sp,
                        fontWeight = FontWeight.Bold,
                        fontFeatureSettings = "tnum"
                    ),
                    maxLines = 1
                )
                Text(
                    text = snapshot.displayArea,
                    color = NoonTokens.text,
                    fontSize = if (isCompact) 11.5.sp else 12.5.sp,
                    fontWeight = FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                val caption = seasonOverlay?.caption ?: snapshot.hijriDisplay
                if (caption.isNotBlank()) {
                    Spacer(modifier = Modifier.height(2.dp))
                    Text(
                        text = caption,
                        color = when {
                            seasonOverlay?.captionIsMint == true -> WatchMint
                            seasonOverlay != null -> NoonTokens.gold
                            else -> NoonTokens.muted
                        },
                        fontSize = 11.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        } else {
            // Phase 5 (C1): Never go quiet without a word when timetable runs out
            Column(
                modifier = Modifier.padding(horizontal = 24.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text(
                    text = "ن",
                    color = NoonTokens.gold,
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Bold
                )
                Spacer(modifier = Modifier.height(6.dp))
                Text(
                    text = strings.expiredPrompt,
                    color = NoonTokens.text,
                    fontSize = 12.5.sp,
                    fontWeight = FontWeight.Medium,
                    textAlign = TextAlign.Center
                )
                Spacer(modifier = Modifier.height(8.dp))
                CompactChip(
                    onClick = onOpenLocation,
                    label = {
                        Text(
                            text = strings.menuLocation,
                            color = NoonTokens.watch,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    },
                    colors = ChipDefaults.chipColors(backgroundColor = NoonTokens.gold)
                )
            }
        }
    }
}

private fun formatWatchHeroCountdown(remainingMinutes: Long): String {
    val clamped = remainingMinutes.coerceAtLeast(0L)
    val h = clamped / 60L
    val m = clamped % 60L
    return if (h > 0) {
        String.format("%d:%02d", h, m)
    } else {
        "${m}m"
    }
}

@Composable
private fun MenuPillRow(
    title: String,
    value: String?,
    iconGlyph: String,
    highlighted: Boolean = false,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .defaultMinSize(minHeight = 48.dp)
            .background(
                color = if (highlighted) WatchSelectedGoldBg else WatchSurface,
                shape = RoundedCornerShape(24.dp)
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Text(
            text = iconGlyph,
            color = NoonTokens.gold,
            fontSize = 15.sp,
            fontWeight = FontWeight.Bold
        )
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                color = NoonTokens.text,
                fontSize = 13.5.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            if (!value.isNullOrBlank()) {
                Text(
                    text = value,
                    color = NoonTokens.muted,
                    fontSize = 11.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

@Composable
private fun VibrationStyleScreen(
    prefs: WatchUserPreferences,
    strings: WatchStrings,
    onSelectFollowPhone: () -> Unit,
    onSelectStyle: (HapticProfile) -> Unit,
    onUpdatePrefs: ((WatchUserPreferences) -> WatchUserPreferences) -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val listState = rememberScalingLazyListState()
    val phoneProfile = HapticProfile.fromId(prefs.phoneHapticProfile)
    val activeProfile = HapticProfile.fromId(prefs.effectiveHapticProfileId())
    val activeStrength = HapticStrength.fromId(prefs.hapticStrength)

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
            contentPadding = PaddingValues(start = 12.dp, end = 12.dp, top = 28.dp, bottom = 36.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
            autoCentering = AutoCenteringParams(itemIndex = 0)
        ) {
            item {
                Text(
                    text = strings.vibrationStyleTitle,
                    color = NoonTokens.gold,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth()
                )
            }

            // First item: "Ikut telefon" (W-Gaya.png)
            item {
                StyleChoiceRow(
                    title = strings.followPhoneLabel,
                    subtitle = phoneProfile.label,
                    selected = prefs.followPhoneHapticProfile,
                    onClick = onSelectFollowPhone
                )
            }

            // All 7 phone-matched styles in exact order — tap to feel immediately!
            items(
                items = HapticProfile.entries,
                key = { it.id }
            ) { profile ->
                val isSelected = !prefs.followPhoneHapticProfile &&
                    HapticProfile.fromId(prefs.hapticProfile) == profile
                StyleChoiceRow(
                    title = profile.label,
                    subtitle = null,
                    selected = isSelected,
                    onClick = { onSelectStyle(profile) }
                )
            }

            item {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 4.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterHorizontally)
                ) {
                    HapticPreviewButton("1") {
                        NoonHapticsEngine.vibrate(
                            context, PrayerAlertPhase.PRE_PRAYER, activeProfile,
                            isPreview = true, strength = activeStrength, reducedSensory = prefs.reducedSensoryHaptics
                        )
                    }
                    HapticPreviewButton("2") {
                        NoonHapticsEngine.vibrate(
                            context, PrayerAlertPhase.WAKTU, activeProfile,
                            isPreview = true, strength = activeStrength, reducedSensory = prefs.reducedSensoryHaptics
                        )
                    }
                    HapticPreviewButton("3") {
                        NoonHapticsEngine.vibrate(
                            context, PrayerAlertPhase.POST_PRAYER, activeProfile,
                            isPreview = true, strength = activeStrength, reducedSensory = prefs.reducedSensoryHaptics
                        )
                    }
                }
            }

            item {
                NoonWatchToggle(
                    label = strings.watchAlertsToggle,
                    checked = prefs.masterHapticsEnabled,
                    onCheckedChange = { enabled ->
                        onUpdatePrefs {
                            it.copy(
                                masterHapticsEnabled = enabled,
                                watchAlertsUpdatedAtMs = System.currentTimeMillis()
                            )
                        }
                    }
                )
            }

            item {
                CompactChip(
                    onClick = onBack,
                    label = { Text(strings.backLabel, color = NoonTokens.muted, fontSize = 11.sp) },
                    colors = ChipDefaults.chipColors(backgroundColor = Color(0xFF0E1212))
                )
            }
        }
    }
}

@Composable
private fun StyleChoiceRow(
    title: String,
    subtitle: String?,
    selected: Boolean,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .defaultMinSize(minHeight = 48.dp)
            .background(
                color = if (selected) WatchSelectedGoldBg else WatchSurface,
                shape = RoundedCornerShape(24.dp)
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                color = NoonTokens.text,
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            if (!subtitle.isNullOrBlank()) {
                Text(
                    text = subtitle,
                    color = NoonTokens.muted,
                    fontSize = 11.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
        if (selected) {
            Text(
                text = "✓",
                color = NoonTokens.gold,
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold
            )
        }
    }
}

@Composable
private fun WatchLocationScreen(
    currentArea: String,
    currentZoneCode: String,
    initialDetectedZone: WatchScheduleDownloader.DetectedZone?,
    strings: WatchStrings,
    onAdoptedZone: () -> Unit,
    onKeepCurrent: () -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val listState = rememberScalingLazyListState()

    var detected by remember { mutableStateOf(initialDetectedZone) }
    var checking by remember { mutableStateOf(false) }
    var adopting by remember { mutableStateOf(false) }
    var statusMessage by remember { mutableStateOf<String?>(null) }
    var needsPermission by remember {
        mutableStateOf(!WatchLocationController.hasCoarseLocationPermission(context))
    }
    var showManualZones by remember { mutableStateOf(false) }
    val offlineZones = remember(context) { QiblaGeodesy.loadOfflineZones(context.applicationContext) }

    fun runLocationCheck() {
        scope.launch {
            checking = true
            statusMessage = null
            when (val res = WatchLocationController.checkLocation(context, force = true)) {
                is WatchLocationController.CheckResult.PermissionRequired -> {
                    needsPermission = true
                }
                is WatchLocationController.CheckResult.DifferentZone -> {
                    needsPermission = false
                    detected = res.detected
                }
                is WatchLocationController.CheckResult.SameZone -> {
                    needsPermission = false
                    statusMessage = strings.locationUpToDate
                }
                else -> {
                    statusMessage = strings.offlineKeepOldTimes
                }
            }
            checking = false
        }
    }

    val permLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        needsPermission = !granted
        if (granted) runLocationCheck()
    }

    LaunchedEffect(Unit) {
        if (detected == null && !needsPermission) {
            runLocationCheck()
        }
    }

    if (showManualZones) {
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
                contentPadding = PaddingValues(start = 12.dp, end = 12.dp, top = 28.dp, bottom = 36.dp),
                verticalArrangement = Arrangement.spacedBy(5.dp),
                autoCentering = AutoCenteringParams(itemIndex = 0)
            ) {
                item {
                    Text(
                        text = strings.chooseZoneManually,
                        color = NoonTokens.gold,
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.Bold,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
                items(offlineZones, key = { it.code }) { z ->
                    MenuPillRow(
                        title = z.region,
                        value = z.code,
                        iconGlyph = "⌖",
                        highlighted = z.code.equals(currentZoneCode, ignoreCase = true),
                        onClick = {
                            val authority = when (z.countryCode.uppercase()) {
                                "MY" -> "jakim"
                                "ID" -> "kemenag"
                                "SG" -> "muis"
                                else -> "aladhan"
                            }
                            val tz = when (z.code.uppercase()) {
                                "1709", "1810", "2212", "2308", "2310", "2512", "2622" -> "Asia/Makassar"
                                "3110", "3329" -> "Asia/Jayapura"
                                "BN" -> "Asia/Brunei"
                                "MAKKAH", "MADINAH", "RIYADH" -> "Asia/Riyadh"
                                "DUBAI" -> "Asia/Dubai"
                                "DOHA" -> "Asia/Qatar"
                                "ISTANBUL" -> "Europe/Istanbul"
                                "CAIRO" -> "Africa/Cairo"
                                "LONDON" -> "Europe/London"
                                "PARIS" -> "Europe/Paris"
                                "BERLIN" -> "Europe/Berlin"
                                "NEWYORK" -> "America/New_York"
                                "SANFRAN" -> "America/Los_Angeles"
                                "TORONTO" -> "America/Toronto"
                                "TOKYO" -> "Asia/Tokyo"
                                "SEOUL" -> "Asia/Seoul"
                                "BANGKOK" -> "Asia/Bangkok"
                                "SYDNEY" -> "Australia/Sydney"
                                "MELBOURNE" -> "Australia/Melbourne"
                                "AUCKLAND" -> "Pacific/Auckland"
                                "CAPETOWN" -> "Africa/Johannesburg"
                                "KARACHI" -> "Asia/Karachi"
                                "DHAKA" -> "Asia/Dhaka"
                                "DELHI" -> "Asia/Kolkata"
                                else -> when (z.countryCode.uppercase()) {
                                    "MY" -> "Asia/Kuala_Lumpur"
                                    "SG" -> "Asia/Singapore"
                                    "ID" -> "Asia/Jakarta"
                                    else -> ZoneId.systemDefault().id
                                }
                            }
                            detected = WatchScheduleDownloader.DetectedZone(
                                authority = authority,
                                zone = z.code,
                                zoneName = z.name,
                                district = z.name.substringBefore(",").trim().ifBlank { z.region },
                                state = z.region,
                                countryCode = z.countryCode,
                                timezone = tz,
                                lat = z.lat,
                                lng = z.lng
                            )
                            showManualZones = false
                        }
                    )
                }
                item {
                    CompactChip(
                        onClick = { showManualZones = false },
                        label = { Text(strings.backLabel, color = NoonTokens.muted, fontSize = 11.sp) },
                        colors = ChipDefaults.chipColors(backgroundColor = Color(0xFF0E1212))
                    )
                }
            }
        }
        return
    }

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
            contentPadding = PaddingValues(start = 14.dp, end = 14.dp, top = 26.dp, bottom = 36.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
            autoCentering = AutoCenteringParams(itemIndex = 0)
        ) {
            val target = detected
            if (target != null) {
                // W-Lokasi.png exact layout
                item {
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text(
                            text = "⌖",
                            color = NoonTokens.gold,
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Bold
                        )
                        Spacer(modifier = Modifier.height(2.dp))
                        Text(
                            text = strings.differentZoneTitle,
                            color = NoonTokens.text,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Bold,
                            textAlign = TextAlign.Center
                        )
                        val placeLine = buildString {
                            append(target.district)
                            if (target.state.isNotBlank() && !target.state.equals(target.district, ignoreCase = true)) {
                                append(", ${target.state}")
                            }
                            append(" · ${target.zone}")
                        }
                        Text(
                            text = placeLine,
                            color = WatchMint,
                            fontSize = 12.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            textAlign = TextAlign.Center
                        )
                        Text(
                            text = "${strings.nowPrefix}: $currentArea",
                            color = NoonTokens.muted,
                            fontSize = 11.5.sp,
                            textAlign = TextAlign.Center
                        )
                    }
                }

                if (statusMessage != null) {
                    item {
                        Text(
                            text = statusMessage!!,
                            color = NoonTokens.warning,
                            fontSize = 11.sp,
                            textAlign = TextAlign.Center,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }

                item {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .defaultMinSize(minHeight = 48.dp)
                            .background(NoonTokens.gold, RoundedCornerShape(24.dp))
                            .clickable(enabled = !adopting) {
                                scope.launch {
                                    adopting = true
                                    statusMessage = null
                                    val ok = WatchLocationController.confirmAndAdoptZone(context, target)
                                    adopting = false
                                    if (ok != null) {
                                        onAdoptedZone()
                                    } else {
                                        statusMessage = strings.offlineKeepOldTimes
                                    }
                                }
                            }
                            .padding(horizontal = 16.dp, vertical = 12.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = if (adopting) strings.downloadingSchedule else strings.usePlaceBtn(target.district),
                            color = NoonTokens.watch,
                            fontSize = 13.5.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                item {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .defaultMinSize(minHeight = 48.dp)
                            .background(WatchSurface, RoundedCornerShape(24.dp))
                            .clickable(onClick = onKeepCurrent)
                            .padding(horizontal = 16.dp, vertical = 12.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = strings.keepBtn,
                            color = NoonTokens.text,
                            fontSize = 13.5.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            } else {
                item {
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text(
                            text = strings.menuLocation,
                            color = NoonTokens.gold,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold
                        )
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = "$currentArea${if (currentZoneCode.isNotBlank()) " · $currentZoneCode" else ""}",
                            color = NoonTokens.text,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                            textAlign = TextAlign.Center
                        )
                        if (checking) {
                            Text(
                                text = strings.checkingLocation,
                                color = NoonTokens.muted,
                                fontSize = 11.sp
                            )
                        } else if (statusMessage != null) {
                            Text(
                                text = statusMessage!!,
                                color = WatchMint,
                                fontSize = 11.sp,
                                textAlign = TextAlign.Center
                            )
                        }
                    }
                }

                item {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .defaultMinSize(minHeight = 48.dp)
                            .background(NoonTokens.gold, RoundedCornerShape(24.dp))
                            .clickable(enabled = !checking) {
                                if (needsPermission) {
                                    permLauncher.launch(Manifest.permission.ACCESS_COARSE_LOCATION)
                                } else {
                                    runLocationCheck()
                                }
                            }
                            .padding(horizontal = 14.dp, vertical = 10.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = if (needsPermission) strings.allowLocationBtn else strings.menuLocation,
                            color = NoonTokens.watch,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }

                item {
                    MenuPillRow(
                        title = strings.chooseZoneManually,
                        value = null,
                        iconGlyph = "≡",
                        onClick = { showManualZones = true }
                    )
                }

                item {
                    CompactChip(
                        onClick = onBack,
                        label = { Text(strings.backLabel, color = NoonTokens.muted, fontSize = 11.sp) },
                        colors = ChipDefaults.chipColors(backgroundColor = Color(0xFF0E1212))
                    )
                }
            }
        }
    }
}

@Composable
private fun WatchMoreScreen(
    prefs: WatchUserPreferences,
    strings: WatchStrings,
    exactAlarmsAllowed: Boolean,
    notificationsAllowed: Boolean,
    debugSensorOverride: DebugQiblaSensorOverride,
    onCycleDebugSensorOverride: () -> Unit,
    onUpdatePrefs: ((WatchUserPreferences) -> WatchUserPreferences) -> Unit,
    onPermissionsChanged: () -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val listState = rememberScalingLazyListState()
    var refreshing by remember { mutableStateOf(false) }
    var refreshMsg by remember { mutableStateOf<String?>(null) }

    val notifPermLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) {
        onPermissionsChanged()
    }

    val activeStrength = HapticStrength.fromId(prefs.hapticStrength)
    val strengthWord = when (activeStrength) {
        HapticStrength.SOFT -> strings.strengthSoft
        HapticStrength.BALANCED -> strings.strengthMedium
        HapticStrength.AMPLIFIED -> strings.strengthStrong
    }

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
            contentPadding = PaddingValues(start = 12.dp, end = 12.dp, top = 28.dp, bottom = 36.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
            autoCentering = AutoCenteringParams(itemIndex = 0)
        ) {
            item {
                Text(
                    text = strings.menuMore,
                    color = NoonTokens.gold,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth()
                )
            }

            item {
                NoonWatchToggle(
                    label = strings.watchAlertsToggle,
                    checked = prefs.masterHapticsEnabled,
                    onCheckedChange = { enabled ->
                        onUpdatePrefs {
                            it.copy(
                                masterHapticsEnabled = enabled,
                                watchAlertsUpdatedAtMs = System.currentTimeMillis()
                            )
                        }
                    }
                )
            }

            item {
                NoonWatchToggle(
                    label = strings.beforePrayerToggle,
                    checked = prefs.quickPreAlertsEnabled,
                    enabled = prefs.masterHapticsEnabled,
                    onCheckedChange = { enabled ->
                        onUpdatePrefs { it.copy(quickPreAlertsEnabled = enabled) }
                    }
                )
            }

            item {
                NoonWatchToggle(
                    label = strings.afterPrayerToggle,
                    checked = prefs.quickPostAlertsEnabled,
                    enabled = prefs.masterHapticsEnabled,
                    onCheckedChange = { enabled ->
                        onUpdatePrefs { it.copy(quickPostAlertsEnabled = enabled) }
                    }
                )
            }

            item {
                MenuPillRow(
                    title = strings.strengthLabel,
                    value = strengthWord,
                    iconGlyph = "≡",
                    onClick = {
                        val nextStrength = activeStrength.next()
                        onUpdatePrefs { it.copy(hapticStrength = nextStrength.id) }
                        NoonHapticsEngine.vibrate(
                            context = context,
                            phase = PrayerAlertPhase.WAKTU,
                            profile = HapticProfile.fromId(prefs.effectiveHapticProfileId()),
                            isPreview = true,
                            strength = nextStrength,
                            reducedSensory = prefs.reducedSensoryHaptics
                        )
                    }
                )
            }

            item {
                NoonWatchToggle(
                    label = strings.gentleTapToggle,
                    checked = prefs.reducedSensoryHaptics,
                    onCheckedChange = { enabled ->
                        onUpdatePrefs { it.copy(reducedSensoryHaptics = enabled) }
                    }
                )
            }

            if (!notificationsAllowed && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                item {
                    MenuPillRow(
                        title = strings.allowNotificationsBtn,
                        value = null,
                        iconGlyph = "!",
                        highlighted = true,
                        onClick = { notifPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS) }
                    )
                }
            }

            if (!exactAlarmsAllowed) {
                item {
                    MenuPillRow(
                        title = strings.exactAlarmWarn,
                        value = strings.exactAlarmAllowBtn,
                        iconGlyph = "!",
                        highlighted = true,
                        onClick = {
                            runCatching {
                                context.startActivity(
                                    PrayerAlarmScheduler.buildExactAlarmSettingsIntent(context)
                                )
                            }
                        }
                    )
                }
            }

            item {
                MenuPillRow(
                    title = if (refreshing) strings.downloadingSchedule else strings.downloadScheduleBtn,
                    value = refreshMsg,
                    iconGlyph = "↻",
                    onClick = {
                        if (!refreshing) {
                            scope.launch {
                                refreshing = true
                                refreshMsg = null
                                val store = NoonDataStore(context.applicationContext)
                                val sched = store.readState().schedule
                                if (sched != null) {
                                    val target = WatchScheduleDownloader.DetectedZone(
                                        authority = sched.authority,
                                        zone = sched.zone,
                                        zoneName = sched.zoneName ?: sched.zone,
                                        district = sched.displayArea ?: sched.zone,
                                        state = sched.state ?: "",
                                        countryCode = sched.countryCode ?: "",
                                        timezone = sched.timezone,
                                        lat = sched.lat ?: 0.0,
                                        lng = sched.lng ?: 0.0
                                    )
                                    val ok = WatchScheduleDownloader.downloadAndSaveSchedule(
                                        context.applicationContext,
                                        target,
                                        confirmedLocationMs = null
                                    )
                                    if (ok != null) {
                                        val latest = store.readState()
                                        PrayerAlarmScheduler.scheduleNextAlarm(
                                            context.applicationContext,
                                            latest.schedule,
                                            latest.preferences
                                        )
                                        PrayerAlarmScheduler.scheduleMidnightRefresh(
                                            context.applicationContext,
                                            latest.schedule
                                        )
                                        PrayerAlarmScheduler.requestSurfaceUpdates(context.applicationContext)
                                        refreshMsg = strings.scheduleUpdated
                                    } else {
                                        refreshMsg = strings.offlineKeepOldTimes
                                    }
                                }
                                refreshing = false
                            }
                        }
                    }
                )
            }

            if (PrayerAlarmReceiver.isDebuggableBuild(context)) {
                item {
                    MenuPillRow(
                        title = "Debug: Qibla sensors",
                        value = debugSensorOverride.label,
                        iconGlyph = "⚙",
                        highlighted = debugSensorOverride != DebugQiblaSensorOverride.NONE,
                        onClick = onCycleDebugSensorOverride
                    )
                }
            }

            item {
                val installedVersion = remember(context) {
                    runCatching {
                        context.packageManager.getPackageInfo(context.packageName, 0).versionName
                    }.getOrNull()?.takeIf { it.isNotBlank() } ?: "2.1.0"
                }
                Text(
                    text = "${strings.aboutNoonLabel} · $installedVersion",
                    color = NoonTokens.subtle,
                    fontSize = 11.sp,
                    textAlign = TextAlign.Center,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 6.dp, bottom = 2.dp)
                )
            }

            item {
                CompactChip(
                    onClick = onBack,
                    label = { Text(strings.backLabel, color = NoonTokens.muted, fontSize = 11.sp) },
                    colors = ChipDefaults.chipColors(backgroundColor = Color(0xFF0E1212))
                )
            }
        }
    }
}

@Composable
private fun SectionLabel(title: String) {
    Text(
        text = title.uppercase(),
        color = NoonTokens.subtle,
        fontSize = 10.sp,
        fontWeight = FontWeight.Medium,
        letterSpacing = 0.8.sp,
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 6.dp, bottom = 2.dp),
        textAlign = TextAlign.Center
    )
}

@Composable
private fun ScheduleRowItem(
    event: ResolvedPrayerEvent,
    isNext: Boolean,
    isPassed: Boolean
) {
    val bgColor = if (isNext) WatchNextRowPill else WatchSurface
    val textColor = when {
        isNext -> NoonTokens.gold
        isPassed -> NoonTokens.subtle
        else -> NoonTokens.text
    }
    val weight = if (isNext) FontWeight.Bold else FontWeight.Normal
    val label = if (isNext) "› ${event.label}" else event.label

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .defaultMinSize(minHeight = 42.dp)
            .background(bgColor, RoundedCornerShape(14.dp))
            .padding(horizontal = 12.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = label,
            style = TextStyle(
                color = textColor,
                fontFamily = FontFamily.Serif,
                fontSize = NoonTokens.watchBodySize,
                fontWeight = weight
            ),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f)
        )
        Text(
            text = event.displayTime,
            style = TextStyle(
                color = textColor,
                fontFamily = FontFamily.Serif,
                fontSize = NoonTokens.watchBodySize,
                fontWeight = weight,
                fontFeatureSettings = "tnum"
            ),
            maxLines = 1
        )
    }
}

@Composable
private fun NoonWatchToggle(
    label: String,
    checked: Boolean,
    enabled: Boolean = true,
    onCheckedChange: (Boolean) -> Unit
) {
    ToggleChip(
        modifier = Modifier
            .fillMaxWidth()
            .defaultMinSize(minHeight = 48.dp),
        checked = checked,
        enabled = enabled,
        onCheckedChange = onCheckedChange,
        label = {
            Text(
                text = label,
                fontSize = 12.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        },
        toggleControl = {
            Switch(
                checked = checked,
                enabled = enabled,
                colors = SwitchDefaults.colors(
                    checkedThumbColor = NoonTokens.gold,
                    checkedTrackColor = NoonTokens.track,
                    uncheckedThumbColor = NoonTokens.muted,
                    uncheckedTrackColor = NoonTokens.raised
                )
            )
        },
        colors = ToggleChipDefaults.toggleChipColors(
            checkedStartBackgroundColor = WatchSurface,
            checkedEndBackgroundColor = WatchNextRowPill,
            checkedContentColor = NoonTokens.text,
            uncheckedStartBackgroundColor = WatchSurface,
            uncheckedEndBackgroundColor = WatchSurface,
            uncheckedContentColor = NoonTokens.muted
        )
    )
}

@Composable
private fun HapticPreviewButton(
    label: String,
    onClick: () -> Unit
) {
    CompactChip(
        onClick = onClick,
        label = {
            Text(
                text = label,
                fontSize = 11.sp,
                fontWeight = FontWeight.Medium,
                color = NoonTokens.gold
            )
        },
        colors = ChipDefaults.chipColors(
            backgroundColor = NoonTokens.raised,
            contentColor = NoonTokens.gold
        )
    )
}

/**
 * Phase 5 (C10): Real Always-On Ambient Mode surface.
 * Thin lines only, pure `#000000` background, dimmed `#B3BDB7` text, ZERO glow, ZERO seconds,
 * ZERO large bright areas, ZERO animations.
 */
@Composable
private fun NoonRealAmbientScreen(
    snapshot: PrayerSnapshot?,
    strings: WatchStrings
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
                color = Color(0xFF4A5450),
                radius = r,
                center = Offset(size.width / 2f, size.height / 2f),
                style = Stroke(width = 1.5f)
            )
        }
        Column(
            modifier = Modifier.padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            if (snapshot != null) {
                Text(
                    text = snapshot.next.label,
                    color = NoonTokens.muted,
                    fontSize = 15.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = snapshot.next.displayTime,
                    style = TextStyle(
                        color = NoonTokens.muted,
                        fontSize = 32.sp,
                        fontWeight = FontWeight.Light,
                        fontFeatureSettings = "tnum"
                    ),
                    maxLines = 1
                )
                Text(
                    text = snapshot.displayArea,
                    color = NoonTokens.subtle,
                    fontSize = 11.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            } else {
                Text(
                    text = strings.appName,
                    color = NoonTokens.muted,
                    fontSize = 16.sp
                )
            }
        }
    }
}
