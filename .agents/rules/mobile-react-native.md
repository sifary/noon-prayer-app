---
trigger: glob
description: "UI/UX and engineering rules for the Noon React Native (Expo) companion smartphone app."
globs: "mobile/**/*.ts, mobile/**/*.tsx"
---

# Mobile Companion App Rules (React Native / Expo)

1. **Design Tokens & Polarity:** Import all colors, typography, spacing, and 970 ms haptic constants from `@shared/tokens/noon.ts` and `@shared/src/prayer-types.ts`.
   - Default to Dark Phone Obsidian (`#0D1010`, surface `#151A1A`, raised `#1D2423`, text `#F4F1E9`, Gold `#E8C680`, Emerald `#10B981`), with optional Light Phone theme (`#F7F5EF`, Gold `#795714`, Emerald `#006B4F`).
   - Keep functional UI controls consistently Gold on dark; apply Nighttime Twilight Indigo (`#0A0F1F`) + Pearl Silver (`#DCE6F5`) + Hilal strictly to the splash overlay and subtle Hero Countdown Card sky atmosphere.
2. **Navigation & Thumb-Zone Layout:** Use a persistent **3-tab bottom bar** (`Schedule`, `Alerts`, `Settings`) with `>= 48dp` minimum touch targets and zero hidden hamburger drawers.
   - **Schedule (Home):** Top docked `ن` lockup + zone/authority badge, dual Hijri/Gregorian date line, Hero Countdown Card (`40sp` `tabular-nums`, Emerald interval bar using `clamp((now - prev)/(next - prev), 0, 1)`), and 7-row daily timeline where the active next prayer has a `3dp` leading Gold accent bar plus explicit `"Next prayer"` label (never color-only).
   - **Direct Row-Tap Shortcut:** Tapping any prayer row on `Schedule` slides up a **quick per-prayer alert bottom sheet** allowing 2-tap toggles, minute chips (`5m`, `10m`, `15m`, `30m`), `0–60 min` slider, 970 ms visual waveform preview, and inline 60-second `Waktu` collision hint (`"Within 1 min of Waktu — only the Waktu rhythm will play"`).
   - **Alerts & Haptics Tab:** Segmented switch between **All prayers** and **Per prayer** (5 obligatory prayers enabled by default + expandable *"Optional events: Imsak & Syuruk"* row), three timing-proportional 970 ms stage cards (`Pre-prayer`, `Waktu`, `Post-prayer`), explicit On/Off switches distinct from `0 min`, and **Preview / Feel on Watch**.
3. **4-Tier Launch Overlay:** Mount a non-blocking `LaunchOverlay` that hydrates the 30-day offline SQLite/MMKV schedule on frame 0 and routes dynamically across Tier 1 (Origin Reveal 2.8 s), Tier 2 (Zenith Breath 0.75 s), Tier 3 (Zenith Loading Cycle > 400 ms), and Tier 4 (Express / Reduced Motion / Warm Resume < 300 ms).
4. **Truthful Provenance & Quiet Travel:** Render independent `ScheduleSource` and `ScheduleFreshness` chips/banners. Use low-battery significant-displacement geofencing (`>= 10 km`) and display a dismissible inline banner (*"Zone updated to PRK02 · JAKIM"*) on zone crossing — never a blocking modal.
5. **Wear OS Sync & BiDi/A11y:** Immediately push compact JSON updates via Wearable `DataClient` whenever naming presets, per-prayer reminders, Hijri offset (`-2..+2`), Hijri transition (`maghrib | midnight`), or zone changes. Ensure TalkBack reads each prayer row as a single semantic unit and isolate numeric times (`dir="ltr"`) when Arabic prayer labels (`dir="rtl"`) are active.
