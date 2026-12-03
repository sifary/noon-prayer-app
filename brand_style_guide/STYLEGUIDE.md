# Noon (ن) — Brand & Component System v1.0.0

**Design direction:** Time, felt. Faith, remembered. Proposed brand language; not a quotation from the PRD.

Primary source: `noon_product_requirements_technical_specification_prd.md`, sections 2–6. The PRD fixes the product scope, gold #E8C680, emerald #10B981, pure black watch background, 30-day cache, five naming presets, Hijri offset, three haptics, two tiles, three complication types and express-launch option. This design system adds proposed design decisions. Example data is from the PRD; it is not live or verified religious timing data.

## Brand system
- Concept: the Arabic nūn bowl, mountain ridge and zenith dot. Original vector prototype; qualified calligraphic review required. No trademark clearance performed. Logo is independent of fonts and must not be mirrored.
- Minimum mark 24dp; lockup 100dp. Clear space one dot diameter. Use gold on dark, ink on light, black/white for monochrome. No stretching, effects, or placing sacred text in icon or background.
- Tagline and voice: quiet, factual, concise; no moralising, alarmist, or disruptive copy. Use “Post-prayer reminder” rather than “prayer ending” because the offset is user configured.
- Typography: system Roboto, Wear Roboto Flex, Arabic system fallback/Noto Sans Arabic if installed. Use tabular numbers. No fonts distributed. Localized times follow device 12/24 hour preference; samples use 24h.
- Watch remains OLED #000000; light phone variant is an optional proposed addition. Color alone is never a status channel. Gold = brand/next prayer/primary action; emerald = verified/elapsed indicator, always text or icon paired. Warning and error distinct. Decorative lines vs functional outlines separated.

## Component inventory
| Component | Variants / behaviour |
|---|---|
| Brand badge, lockup, adaptive icon | Gold, ink, white, black; independent foreground/background/monochrome |
| Prayer row | Passed, next, future; time tabular, label and glyph; next has explicit text and leading accent |
| Countdown card | Event name, time, remaining duration, interval progress, authority |
| Dual-date line | Hijri plus Gregorian; manual -2..+2 offset; do not imply authority confirmation |
| Buttons / icon buttons | Primary, secondary, ghost, disabled; hover/focus/pressed; >=48dp touch |
| Switch / segmented selector / range / field | Global/per-prayer, on/off, 0–60 min, selection, invalid/disabled |
| Chips / banners | Official source, cache valid, calculated, unavailable, sync pending, disconnected, error |
| Dialog / sheet / snackbar | Permission education, manual zone, Hijri offset, confirmation; native modal focus handling |
| Empty / loading / error | Clear explanation + recovery; do not invent a schedule |
| Phone navigation | Schedule, Alerts, Settings; native back and state restoration |
| Watch native screens | Next prayer, rotary schedule, settings; safe circular layout |
| Wear tiles | Arc next prayer and 7-row schedule; tap-through to app; no tiny row targets |
| Complications | SHORT_TEXT (41m + localized title), RANGED_VALUE (elapsed 0–100), LONG_TEXT (name/time/countdown); host renderer owns presentation |
| Haptic card | Timing-accurate visual waveform, enable switch, preview, per-prayer lead/follow-up |
| Launch | Verse → mark dock, mountain-sun concept, express/reduced-motion skip |

## State model and content rules
Source (`official_authority`, `global_api`, `calculated`, `unavailable`) and freshness (`fresh`, `cached_valid`, `expired`) are independent. Label JAKIM/Kemenag/MUIS only when that authority actually supplied the schedule. Aladhan is a global fallback, not automatically equivalent to official regional authority. Never show expired schedule as verified. Keep previous valid cached schedule until replacement is validated; if using calculation, identify estimated zone/method. If no valid location or calculation input, show unavailable rather than made-up times. Watch disconnected is not the same as schedule unavailable. Add last sync and cache valid-through labels in real implementation.

Prayer event keys: imsak, fajr, sunrise, dhuhr, asr, maghrib, isha. Imsak and sunrise are display events; proposed alert defaults cover five obligatory prayers only. PRD allows per-prayer custom alerts, so confirm whether event reminders for Imsak/Syuruk are desired. A disabled reminder is separate from 0 minutes. Collision policy (including 0 minute lead/follow-up) remains unapproved; deduplicate or sequence explicitly and test. Post reminder is a configured follow-up, not a religious deadline. Do not infer a prayer period's end solely from next event or offset. Arc = clamp((now - previous event)/(next event - previous event), 0, 1); use local timezone and actual instants, handle midnight, date rollovers, missing schedule and DST. PRD example: 07:12 → 13:11 is 359 min; at 12:30 elapsed 318 = 88.58%, 41m remaining, not 82%. Round consistently.

## Haptic contract
Non-repeating `VibrationEffect.createWaveform(timings, amplitudes, -1)` from PRD. The visual bars in the HTML and SVGs are timing-proportional; browser preview is visual only. Test the ability to distinguish patterns on real watches, including hardware lacking amplitude control. Do not claim silent motor performance. Do not play automatically from browsing the guide. Native exact-alarm permission and scheduling behaviour are implementation concerns.

- **Pre-prayer:** `[0, 450, 140, 120, 140, 120]` ms; amplitudes `[0, 220, 0, 180, 0, 180]`; 970 ms.
- **Prayer time (Waktu):** `[0, 120, 140, 450, 140, 120]` ms; amplitudes `[0, 190, 0, 255, 0, 190]`; 970 ms.
- **Post-prayer:** `[0, 120, 140, 120, 140, 450]` ms; amplitudes `[0, 180, 0, 180, 0, 230]`; 970 ms.

## Watch layout & handoff
- PRD 6% inset is a starting radial margin, not a guarantee that corners of a rectangular child fit. Use native responsive layouts and additional top/bottom clearance; test 192/225/240dp and long labels. Use Material 3 ProtoLayout primaryLayout for tiles, native progress indicator, platform dynamic data mechanisms and system-managed refresh. If full seven-row tile cannot fit at legible sizes, retain meaningful summary plus tap-through (requires product acceptance).
- App scrolling uses native Wear Compose list and rotary handling, per PRD (ScalingLazyColumn or supported equivalent). Avoid implementing real watch layouts as scaled phone layouts. No tap actions in compact display-only tile rows; primary tap target opens app.
- Ambient app: black background, sparse outline/text, no animation; respect OS burn-in protection and update limits. Watch face complications are host-owned and may tint icon or omit optional fields. No universal gold ring guarantee.
- Accessibility: 48dp phone target; watch aim for 48dp with platform component patterns and physical device testing. Test contrast, TalkBack, semantic state, focus, font scaling and reduced motion. Decorative icon marked non-focusable; accessible labels for icon-only actions. Validate actual rendered contrast, not just solid palette pairs.
- Localization: use canonical IDs, support long text and locale-appropriate time/date; Arabic prayer naming is not the same as full Arabic UI language. Use direction-aware start/end layout and bidi isolation for mixed numeric times, don't mirror mark or sun semantics. Arabic labels/verse and custom copy need review.

## Files and integration
- `index.html`: self-contained offline interactive gallery with local asset downloads, phone tabs, naming switch, timer examples, offset, theme, watch size/safe/ambient, icon search and motion previews. These controls demonstrate design, not persistent app state, actual sync, live location, notifications or complete prayer calculations.
- `components/noon.css`: reusable web visual primitives. `tokens/noon.tokens.json`, `noon.dtcg.json` (subset), `noon.ts` and `NoonTokens.kt`: source design values. Adapt to native Material theme; not a compiled component package or Figma/Adobe XD library.
- `assets/brand`: original SVG logo variants/wordmark/lockup, app icon SVG/PNG exports. `assets/android`: adaptive launcher SVG and XML resources (copy to res and link in manifest as appropriate). `assets/icons`: original currentColor SVG icons and symbol sprite. `assets/illustrations`: vector landscape and waveform assets.
- Third-party artwork/fonts not included. Standard UI pictograms are drawn as simple original geometries; no external icon library is required. Official Android guidance informs patterns, not copied visual assets. Usage/trademark clearance remains project owner's responsibility.

## Release review checklist
Validate visual assets and Arabic calligraphy with a qualified reviewer; approve naming and brand direction; test TalkBack, contrast, font scaling, keyboard/rotary, RTL, touch hit areas and native dynamic text; confirm calculations with authority data, source/freshness and timezone rollover; test small watches, tile fit, complications on multiple host faces, ambient/burn-in and hardware haptics; confirm collision policy and Imsak/Syuruk alerts. Verify exact alarms, offline cache and sync on real devices; no native integration or device testing performed here.

## Research references (consulted 2 Dec 2026)
- [Wear OS · Material 3 Expressive](https://developer.android.com/design/ui/wear/guides/get-started/apply)
- [Wear OS · Adaptive design](https://developer.android.com/design/ui/wear/guides/foundations/adaptive-design)
- [Wear OS · Tile layouts](https://developer.android.com/design/ui/wear/guides/foundations/common-layouts/tiles)
- [Wear OS · ProtoLayout](https://developer.android.com/training/wearables/tiles/get_started)
- [Wear OS · Type scale](https://developer.android.com/design/ui/wear/guides/styles/typography/type-scale-tokens)
- [Android · Accessibility](https://developer.android.com/guide/topics/ui/accessibility/apps)
- [Android · Adaptive icons](https://developer.android.com/develop/ui/compose/system/icon_design_adaptive)
- [Wear OS · Complication data](https://developer.android.com/reference/androidx/wear/watchface/complications/data/package-summary)
- [Android · Languages and RTL](https://developer.android.com/training/basics/supporting-devices/languages)
- [Wear OS · Ambient mode](https://developer.android.com/reference/androidx/wear/ambient/AmbientModeSupport)
