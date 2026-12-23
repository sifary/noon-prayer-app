package com.noon.wear

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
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
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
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
import com.noon.design.NoonTokens
import com.noon.wear.alarm.PrayerAlarmScheduler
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
import com.noon.wear.qibla.WearQiblaScreen
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.Instant

/**
 * Noon (ن) Full Wear OS Watch App.
 *
 * Design System 1.0 & Battery invariants:
 * - Pure `#000000` OLED canvas (`NoonTokens.watch`)
 * - 280 ms OLED launch opacity fade with Gold `ن` settling at top anchor (zero long splash)
 * - `ScalingLazyColumn` rotary-scroll layout for Today's Schedule + Quick Watch Controls
 * - Burn-in-safe Ambient Mode view (sparse `#B3BDB7` text on `#000000`, zero fills/animations)
 */
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val openQibla = intent?.getBooleanExtra("open_qibla", false) == true
        setContent {
            MaterialTheme {
                NoonWearRoot(initialShowQibla = openQibla)
            }
        }
    }
}

private val WatchSurface = Color(0xFF141818)
private val WatchNextRowPill = NoonTokens.watchNextRowPill

@Composable
private fun NoonWearRoot(initialShowQibla: Boolean = false) {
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

    // Lightweight 30-second clock tick while foregrounded so countdown & row highlighting stay current.
    var now by remember { mutableStateOf(Instant.now()) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(30_000L)
            now = Instant.now()
        }
    }

    // 280 ms OLED launch fade (Locked Tier 5 Wear OS launch discipline)
    var entered by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { entered = true }
    val launchAlpha by animateFloatAsState(
        targetValue = if (entered) 1f else 0f,
        animationSpec = tween(durationMillis = 280),
        label = "noonWearLaunchFade"
    )

    var ambientMode by remember { mutableStateOf(false) }
    var showQibla by remember { mutableStateOf(initialShowQibla) }
    var exactAlarmsAllowed by remember {
        mutableStateOf(PrayerAlarmScheduler.canScheduleExactAlarms(context))
    }
    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner, context) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                exactAlarmsAllowed = PrayerAlarmScheduler.canScheduleExactAlarms(context)
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }
    val snapshot = remember(state.schedule, state.preferences, now) {
        PrayerScheduleResolver.resolveSnapshot(
            schedule = state.schedule,
            prefs = state.preferences,
            now = now
        )
    }

    if (ambientMode) {
        NoonAmbientScreen(
            snapshot = snapshot,
            onExitAmbient = { ambientMode = false }
        )
        return
    }

    if (showQibla) {
        WearQiblaScreen(
            syncedLat = state.schedule?.lat,
            syncedLng = state.schedule?.lng,
            syncedZoneCode = state.schedule?.zone,
            syncedDisplayArea = snapshot?.displayArea ?: state.schedule?.displayArea,
            reducedSensory = state.preferences.reducedSensoryHaptics,
            onClose = { showQibla = false }
        )
        return
    }

    val listState = rememberScalingLazyListState()

    val updatePreference: ((WatchUserPreferences) -> WatchUserPreferences) -> Unit = { transform ->
        coroutineScope.launch {
            val updatedPrefs = store.updatePreferences(transform)
            PrayerAlarmScheduler.scheduleNextAlarm(
                context = context.applicationContext,
                schedule = state.schedule,
                prefs = updatedPrefs
            )
            PrayerAlarmScheduler.requestSurfaceUpdates(context.applicationContext)
        }
    }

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
                start = 12.dp,
                end = 12.dp,
                top = 28.dp,
                bottom = 36.dp
            ),
            verticalArrangement = Arrangement.spacedBy(6.dp),
            autoCentering = AutoCenteringParams(itemIndex = 0)
        ) {
            // Top anchor: Gold ن emblem & truthful provenance pill
            item {
                HeaderAnchor(snapshot = snapshot)
            }

            // Quiet user-facing prompt when Exact Alarm permission is denied (Play Store policy)
            if (!exactAlarmsAllowed) {
                item {
                    ExactAlarmPromptCard(
                        onAllowClick = {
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
                    NextPrayerHeroCard(snapshot = snapshot)
                }

                item {
                    CompactChip(
                        modifier = Modifier.fillMaxWidth(),
                        onClick = { showQibla = true },
                        label = {
                            Text(
                                text = "✦ ${stringResource(R.string.qibla_button_label)}",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = NoonTokens.gold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        },
                        colors = ChipDefaults.chipColors(
                            backgroundColor = WatchNextRowPill,
                            contentColor = NoonTokens.gold
                        )
                    )
                }

                item {
                    SectionLabel("Today's Schedule")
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
            } else {
                item {
                    UnsyncedNoticeCard()
                }
                item {
                    CompactChip(
                        modifier = Modifier.fillMaxWidth(),
                        onClick = { showQibla = true },
                        label = {
                            Text(
                                text = "✦ ${stringResource(R.string.qibla_button_label)}",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = NoonTokens.gold
                            )
                        },
                        colors = ChipDefaults.chipColors(
                            backgroundColor = WatchNextRowPill,
                            contentColor = NoonTokens.gold
                        )
                    )
                }
            }

            item {
                SectionLabel("Quick Controls")
            }

            item {
                NoonWatchToggle(
                    label = "Master Haptics",
                    checked = state.preferences.masterHapticsEnabled,
                    onCheckedChange = { enabled ->
                        updatePreference { it.copy(masterHapticsEnabled = enabled) }
                    }
                )
            }

            item {
                NoonWatchToggle(
                    label = "Pre-Prayer Alerts",
                    checked = state.preferences.quickPreAlertsEnabled,
                    enabled = state.preferences.masterHapticsEnabled,
                    onCheckedChange = { enabled ->
                        updatePreference { it.copy(quickPreAlertsEnabled = enabled) }
                    }
                )
            }

            item {
                NoonWatchToggle(
                    label = "Post-Prayer Alerts",
                    checked = state.preferences.quickPostAlertsEnabled,
                    enabled = state.preferences.masterHapticsEnabled,
                    onCheckedChange = { enabled ->
                        updatePreference { it.copy(quickPostAlertsEnabled = enabled) }
                    }
                )
            }

            item {
                val activeProfile = HapticProfile.fromId(state.preferences.hapticProfile)
                val activeStrength = HapticStrength.fromId(state.preferences.hapticStrength)
                CompactChip(
                    modifier = Modifier.fillMaxWidth(),
                    onClick = {
                        val nextProfile = activeProfile.next()
                        updatePreference { it.copy(hapticProfile = nextProfile.id) }
                        NoonHapticsEngine.vibrate(
                            context = context,
                            phase = PrayerAlertPhase.WAKTU,
                            profile = nextProfile,
                            isPreview = true,
                            strength = activeStrength,
                            reducedSensory = state.preferences.reducedSensoryHaptics
                        )
                    },
                    label = {
                        Text(
                            text = "Style: ${activeProfile.label}",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = NoonTokens.gold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    },
                    colors = ChipDefaults.chipColors(
                        backgroundColor = WatchSurface,
                        contentColor = NoonTokens.gold
                    )
                )
            }

            item {
                val activeProfile = HapticProfile.fromId(state.preferences.hapticProfile)
                val activeStrength = HapticStrength.fromId(state.preferences.hapticStrength)
                CompactChip(
                    modifier = Modifier.fillMaxWidth(),
                    onClick = {
                        val nextStrength = activeStrength.next()
                        updatePreference { it.copy(hapticStrength = nextStrength.id) }
                        NoonHapticsEngine.vibrate(
                            context = context,
                            phase = PrayerAlertPhase.WAKTU,
                            profile = activeProfile,
                            isPreview = true,
                            strength = nextStrength,
                            reducedSensory = state.preferences.reducedSensoryHaptics
                        )
                    },
                    label = {
                        Text(
                            text = "Strength: ${activeStrength.label}",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Medium,
                            color = NoonTokens.text,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    },
                    colors = ChipDefaults.chipColors(
                        backgroundColor = WatchSurface,
                        contentColor = NoonTokens.text
                    )
                )
            }

            item {
                SectionLabel("Feel Haptics")
            }

            item {
                val activeProfile = HapticProfile.fromId(state.preferences.hapticProfile)
                val activeStrength = HapticStrength.fromId(state.preferences.hapticStrength)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterHorizontally)
                ) {
                    HapticPreviewButton("Pre") {
                        NoonHapticsEngine.vibrate(
                            context,
                            PrayerAlertPhase.PRE_PRAYER,
                            activeProfile,
                            isPreview = true,
                            strength = activeStrength,
                            reducedSensory = state.preferences.reducedSensoryHaptics
                        )
                    }
                    HapticPreviewButton("Waktu") {
                        NoonHapticsEngine.vibrate(
                            context,
                            PrayerAlertPhase.WAKTU,
                            activeProfile,
                            isPreview = true,
                            strength = activeStrength,
                            reducedSensory = state.preferences.reducedSensoryHaptics
                        )
                    }
                    HapticPreviewButton("Post") {
                        NoonHapticsEngine.vibrate(
                            context,
                            PrayerAlertPhase.POST_PRAYER,
                            activeProfile,
                            isPreview = true,
                            strength = activeStrength,
                            reducedSensory = state.preferences.reducedSensoryHaptics
                        )
                    }
                }
            }

            item {
                NoonWatchToggle(
                    label = "Ambient Preview",
                    checked = ambientMode,
                    onCheckedChange = { ambientMode = it }
                )
            }
        }
    }
}

@Composable
private fun HeaderAnchor(snapshot: PrayerSnapshot?) {
    Column(
        modifier = Modifier.fillMaxWidth(),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(
            text = "ن",
            color = NoonTokens.gold,
            fontSize = 20.sp,
            fontWeight = FontWeight.Bold
        )
        Spacer(modifier = Modifier.height(2.dp))

        val dotColor = when {
            snapshot == null -> NoonTokens.subtle
            snapshot.source == "official_authority" && snapshot.freshness != "expired" -> NoonTokens.emerald
            else -> NoonTokens.warning
        }

        val statusText = when {
            snapshot == null -> "NOON · NOT SYNCED"
            snapshot.freshness == "expired" -> "${snapshot.displayArea} · CACHED"
            snapshot.source == "calculated" -> "${snapshot.displayArea} · CALC"
            else -> "${snapshot.displayArea} · ${snapshot.authority}"
        }

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(6.dp)
                    .background(dotColor, CircleShape)
            )
            Text(
                text = statusText,
                color = NoonTokens.muted,
                fontSize = 11.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun NextPrayerHeroCard(snapshot: PrayerSnapshot) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(WatchSurface, RoundedCornerShape(16.dp))
            .padding(horizontal = 12.dp, vertical = 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(
            text = snapshot.next.label,
            style = TextStyle(
                color = NoonTokens.text,
                fontFamily = FontFamily.Serif,
                fontSize = NoonTokens.watchTitleSize,
                fontWeight = FontWeight.Medium
            ),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Text(
            text = snapshot.countdownText,
            style = TextStyle(
                color = NoonTokens.gold,
                fontFamily = FontFamily.Serif,
                fontSize = NoonTokens.watchCountdownSize,
                fontWeight = FontWeight.SemiBold,
                fontFeatureSettings = "tnum"
            ),
            maxLines = 1
        )
        Text(
            text = "${snapshot.next.displayTime} · ${snapshot.gregorianShort}",
            style = TextStyle(
                color = NoonTokens.text,
                fontSize = NoonTokens.watchCaptionSize,
                fontFeatureSettings = "tnum"
            ),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        if (snapshot.hijriDisplay.isNotBlank()) {
            Text(
                text = snapshot.hijriDisplay,
                color = NoonTokens.muted,
                fontSize = 11.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun ExactAlarmPromptCard(onAllowClick: () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(WatchSurface, RoundedCornerShape(16.dp))
            .clickable(onClick = onAllowClick)
            .padding(horizontal = 12.dp, vertical = 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(
            text = "Exact timing off",
            color = NoonTokens.warning,
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            textAlign = TextAlign.Center
        )
        Spacer(modifier = Modifier.height(2.dp))
        Text(
            text = "Tap to allow Alarms & reminders for on-time haptics.",
            color = NoonTokens.muted,
            fontSize = 10.sp,
            textAlign = TextAlign.Center
        )
    }
}

@Composable
private fun UnsyncedNoticeCard() {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(WatchSurface, RoundedCornerShape(16.dp))
            .padding(horizontal = 14.dp, vertical = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(
            text = stringResource(R.string.sync_from_phone_prompt),
            color = NoonTokens.text,
            fontSize = NoonTokens.watchBodySize,
            fontWeight = FontWeight.Medium,
            textAlign = TextAlign.Center
        )
        Spacer(modifier = Modifier.height(4.dp))
        Text(
            text = "Open Noon on your phone to push your 30-day offline schedule.",
            color = NoonTokens.muted,
            fontSize = 11.sp,
            textAlign = TextAlign.Center
        )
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
            .background(bgColor, RoundedCornerShape(12.dp))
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
        modifier = Modifier.fillMaxWidth(),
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
 * Burn-in-safe Ambient Mode surface:
 * Pure `#000000` background, sparse dimmed `#B3BDB7` text (`NoonTokens.muted`),
 * zero solid fills, zero decorative arcs, zero animations.
 */
@Composable
private fun NoonAmbientScreen(
    snapshot: PrayerSnapshot?,
    onExitAmbient: () -> Unit
) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(NoonTokens.watch)
            .clickable(onClick = onExitAmbient)
            .padding(20.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(
                text = "ن",
                color = NoonTokens.muted,
                fontSize = 16.sp
            )
            Spacer(modifier = Modifier.height(6.dp))
            if (snapshot != null) {
                Text(
                    text = snapshot.next.label,
                    color = NoonTokens.muted,
                    fontSize = 16.sp
                )
                Text(
                    text = snapshot.next.displayTime,
                    style = TextStyle(
                        color = NoonTokens.muted,
                        fontSize = 32.sp,
                        fontFeatureSettings = "tnum"
                    )
                )
                Text(
                    text = snapshot.countdownText,
                    style = TextStyle(
                        color = NoonTokens.subtle,
                        fontSize = 12.sp,
                        fontFeatureSettings = "tnum"
                    )
                )
            } else {
                Text(
                    text = "NOON",
                    color = NoonTokens.muted,
                    fontSize = 16.sp
                )
            }
            Spacer(modifier = Modifier.height(10.dp))
            Text(
                text = "Tap to wake",
                color = NoonTokens.subtle,
                fontSize = 10.sp
            )
        }
    }
}
