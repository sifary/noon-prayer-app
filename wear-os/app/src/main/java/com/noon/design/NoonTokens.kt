package com.noon.design

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

object NoonTokens {
    val background = Color(0xFF0D1010)
    val watch = Color(0xFF000000)
    val surface = Color(0xFF151A1A)
    val raised = Color(0xFF1D2423)
    val border = Color(0xFF384340)
    val lineSoft = Color(0xFF26312E)
    val watchNextRowPill = Color(0xFF1F1B12)
    val outline = Color(0xFF74847F)
    val text = Color(0xFFF4F1E9)
    val muted = Color(0xFFB3BDB7)
    val subtle = Color(0xFF8D9B95)
    val gold = Color(0xFFE8C680)
    val onGold = Color(0xFF241C0D)
    val emerald = Color(0xFF10B981)
    val onEmerald = Color(0xFF06271C)
    val error = Color(0xFFFFB4AB)
    val warning = Color(0xFFF3CE8B)
    val focus = Color(0xFFF7E3B3)
    val track = Color(0xFF293531)
    val lightBackground = Color(0xFFF7F5EF)
    val lightSurface = Color(0xFFFFFFFF)
    val lightRaised = Color(0xFFEAEDE7)
    val lightBorder = Color(0xFFCFD6CD)
    val lightOutline = Color(0xFF68766F)
    val lightText = Color(0xFF15231E)
    val lightMuted = Color(0xFF45574F)
    val lightSubtle = Color(0xFF51645B)
    val lightGold = Color(0xFF795714)
    val lightEmerald = Color(0xFF006B4F)
    val lightError = Color(0xFFA92528)
    val displaySize = 48.sp
    val displayLineHeight = 52.sp
    val countdownSize = 40.sp
    val countdownLineHeight = 44.sp
    val titleSize = 24.sp
    val titleLineHeight = 30.sp
    val headingSize = 18.sp
    val headingLineHeight = 24.sp
    val bodySize = 16.sp
    val bodyLineHeight = 24.sp
    val labelSize = 14.sp
    val labelLineHeight = 20.sp
    val captionSize = 12.sp
    val captionLineHeight = 16.sp
    val watchCountdownSize = 36.sp
    val watchCountdownLineHeight = 40.sp
    val watchTitleSize = 18.sp
    val watchTitleLineHeight = 21.sp
    val watchBodySize = 14.sp
    val watchBodyLineHeight = 17.sp
    val watchCaptionSize = 12.sp
    val watchCaptionLineHeight = 15.sp
    val touchTarget = 48.dp
    val cardRadius = 20.dp
    const val circularInsetFraction = 0.06f
}

object NoonHaptics {
    const val defaultProfileId = "noon_classic"
    val preTimings = longArrayOf(0, 450, 140, 120, 140, 120)
    val preAmplitudes = intArrayOf(0, 220, 0, 180, 0, 180)
    val waktuTimings = longArrayOf(0, 120, 140, 450, 140, 120)
    val waktuAmplitudes = intArrayOf(0, 190, 0, 255, 0, 190)
    val postTimings = longArrayOf(0, 120, 140, 120, 140, 450)
    val postAmplitudes = intArrayOf(0, 180, 0, 180, 0, 230)
}
