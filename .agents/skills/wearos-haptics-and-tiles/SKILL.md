---
name: wearos-haptics-and-tiles
description: >-
  Builds and tests Wear OS Kotlin components for Noon including canonical 970 ms
  haptic waveforms, 60-second Waktu collision deduplication, Material 3
  ProtoLayout Tiles (Next Prayer & Full Schedule), Watch Face Complications, and
  AlarmManager chaining. Use when working in wear-os/.
---

# Wear OS Haptics, Tiles & Complications Workflow

## Step 1: Load Canonical Design System 1.0 Specs

Read [references/haptic-waveforms.json](./references/haptic-waveforms.json), `wear-os/app/src/main/java/com/noon/design/NoonTokens.kt`, and `wear-os/app/src/main/java/com/noon/wear/haptics/NoonHaptics.kt`.

## Step 2: Enforce Canonical 970 ms Waveforms & 60-Second Deduplication

All waveforms are non-repeating (`repeat = -1`) and last exactly **970 ms**:

- **Pre-Prayer (`~~~ ~ ~`):** timings `[0, 450, 140, 120, 140, 120]` ms, amplitudes `[0, 220, 0, 180, 0, 180]`
- **Prayer Time / Waktu (`~ ~~~ ~`):** timings `[0, 120, 140, 450, 140, 120]` ms, amplitudes `[0, 190, 0, 255, 0, 190]`
- **Post-Prayer (`~ ~ ~~~`):** timings `[0, 120, 140, 120, 140, 450]` ms, amplitudes `[0, 180, 0, 180, 0, 230]`

Enforcement checklist:
1. Default `imsak` and `sunrise` alerts to **display-only** (`enabled = false`); allow opt-in per event.
2. Treat `enabled = false` (Off) separately from `offsetMinutes = 0`.
3. Deduplicate any pre- or post-prayer reminder landing at `0 min` or within **60 seconds** of `Waktu` so only `Waktu` (`~ ~~~ ~`) vibrates.
4. Provide fallback to amplitude-less `VibrationEffect.createWaveform(timings, -1)` when `!vibrator.hasAmplitudeControl()`.

## Step 3: Build OLED Tiles, Complications & Watch App

1. **OLED & Safe Margin Discipline:** Use `#000000` background, `#141818` surface, `#E8C680` Gold, `#10B981` Emerald, and a `6%` radial safe margin (`NoonTokens.circularInsetFraction`) with extra top/bottom clearance verified across `192dp`, `225dp`, and `240dp`.
2. **Tile 1 (`NextPrayerTileService`):** Material 3 ProtoLayout `ArcLine` progress ring using `clamp((now - prev) / (next - prev), 0, 1)`, compact `ن` emblem, localized prayer name, `36sp` tabular countdown, and two-line Hijri/Gregorian metadata. Single whole-tile tap target opening the Watch App.
3. **Tile 2 (`FullScheduleTileService`):** Display-only 7-row schedule (zero per-row tap targets) with automatic **4-row fallback** (previous, next, upcoming two + `"View all"` cue) on `192dp` screens or enlarged font scales.
4. **Complications (`NoonComplicationService`):** `SHORT_TEXT` (`41m` + `<= 7` char localized title + monochrome `ن`), `RANGED_VALUE` (`0..100%` elapsed interval), and `LONG_TEXT` (`Zohor · 13:11 (41m)` + optional Hijri date). Respect host watch-face tinting.
5. **Watch App & Ambient Mode:** `280 ms` `#000000` launch fade (zero splash on Tiles/Complications); `ScalingLazyColumn` rotary scrolling; burn-in-safe dimmed `#B3BDB7` text on `#000000` in Ambient mode.

## Step 4: Emulator & Hardware Verification

Test on Wear OS 5+ emulators (`192dp` small round, `225dp` medium, `240dp` large round) and physical hardware:

```bash
adb shell am broadcast -a com.noon.wear.TEST_HAPTIC --es phase pre
adb shell am broadcast -a com.noon.wear.TEST_HAPTIC --es phase waktu
adb shell am broadcast -a com.noon.wear.TEST_HAPTIC --es phase post
```
