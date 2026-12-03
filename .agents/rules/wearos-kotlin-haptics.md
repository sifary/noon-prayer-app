---
trigger: glob
description: "Wear OS Kotlin rules for Material 3 ProtoLayout Tiles, Watch Face Complications, OLED ergonomics, and canonical 970 ms Noon haptic patterns."
globs: "wear-os/**/*.kt, wear-os/**/*.xml"
---

# Wear OS Kotlin, Tiles, Complications & Haptics Rules

1. **OLED Battery & Token Discipline:** Import colors, typography, and waveforms from `com.noon.design.NoonTokens` and `com.noon.design.NoonHaptics`. Every watch screen, Tile, Complication, and Ambient view MUST use pure black `#000000` backgrounds (`#141818` surface, `#1D2423` raised, `#E8C680` Gold, `#10B981` Emerald).
2. **Canonical 970 ms Haptic Signatures (`repeat = -1`):** Always read waveforms from `NoonHaptics` — NEVER substitute generic notification buzzes or outdated 480/110 ms timings:
   - **Pre-Prayer (`~~~ ~ ~`):** timings `longArrayOf(0, 450, 140, 120, 140, 120)`, amplitudes `intArrayOf(0, 220, 0, 180, 0, 180)`.
   - **Waktu (`~ ~~~ ~`):** timings `longArrayOf(0, 120, 140, 450, 140, 120)`, amplitudes `intArrayOf(0, 190, 0, 255, 0, 190)`.
   - **Post-Prayer (`~ ~ ~~~`):** timings `longArrayOf(0, 120, 140, 120, 140, 450)`, amplitudes `intArrayOf(0, 180, 0, 180, 0, 230)`.
   - Fall back safely to amplitude-less `VibrationEffect.createWaveform(timings, -1)` on hardware without amplitude control.
3. **Imsak/Syuruk Defaults & 60-Second Collision Deduplication:** Default `imsak` and `sunrise` alerts to disabled (`enabled = false`, opt-in per event). Keep `Off` distinct from `0 min`. Before scheduling or firing any pre- or post-prayer alarm, apply `deduplicatePrayerAlerts()` so any alert within **60 seconds** of `Waktu` yields exclusively to `Waktu` (`~ ~~~ ~`).
4. **Circular Safe Margins & Small-Screen Fallback:** Start with a `6%` radial safe margin (`NoonTokens.circularInsetFraction`) plus extra top/bottom clearance tested across **`192dp`**, **`225dp`**, and **`240dp`** round displays.
   - **Tile 1 (`NextPrayerTileService`):** Material 3 ProtoLayout `ArcLine` progress ring (`#E8C680` over `#293531` track) using `clamp((now - prev)/(next - prev), 0, 1)`, centered `ن` emblem, localized prayer name, `36sp` tabular countdown, and two-line Hijri/Gregorian metadata. Single whole-tile tap target opening the Watch App; use platform dynamic timestamps instead of per-second redraw loops.
   - **Tile 2 (`FullScheduleTileService`):** Display-only daily timeline with zero individual row tap targets. On `192dp` screens or enlarged font scales where all 7 rows cannot fit legibly, automatically render a crisp **4-row window** (previous, next, upcoming two) with a `"View all"` tap-through cue.
5. **Watch Face Complications (`NoonComplicationService`):** Implement `SuspendingComplicationDataSourceService` supporting `SHORT_TEXT` (countdown + `<= 7` char localized prayer title + monochrome `ن`), `RANGED_VALUE` (`0..100%` elapsed interval), and `LONG_TEXT` (prayer + time + countdown/Hijri). Always respect host watch-face tinting.
6. **Watch App, Ambient Mode & Exact Alarm Chain:**
   - Zero splash on Tiles/Complications; `280 ms` `#000000` OLED fade on full Watch App launch.
   - Use `ScalingLazyColumn` for rotary crown/bezel scrolling across Today's Schedule and Quick Watch Controls.
   - **Ambient Mode:** Drop decorative arcs, fills, and animations; render sparse dimmed text (`#B3BDB7`) on pure `#000000` for burn-in protection.
   - Chain-schedule ONLY the single next upcoming alarm with `AlarmManager.setExactAndAllowWhileIdle()`, reschedule on `BOOT_COMPLETED`, `TIMEZONE_CHANGED`, and `TIME_SET`, and never poll GPS on the watch (sync passively via `WearableListenerService` into Jetpack DataStore).
