---
trigger: model_decision
description: "Apply whenever designing, animating, or modifying Noon branding, visual tokens, launch choreography, Day/Night sky atmosphere, notification visuals, icons, or voice/copy."
---

# Brand Identity, Religious-Content Policy & 4-Tier Launch Motion Rules

1. **Canonical Design Source:** Derive all colors, typography scales, radii, touch targets, and 45 SVG icons from `brand_style_guide/` (synced into `shared/tokens/` and `shared/assets/`).
   - **Dark Phone (Default):** Obsidian `#0D1010`, Surface `#151A1A`, Raised `#1D2423`, Text `#F4F1E9`, Muted `#B3BDB7`, Gold `#E8C680` (`onGold #241C0D`), Emerald `#10B981` (`onEmerald #06271C`).
   - **Wear OS:** Pure OLED `#000000`, Surface `#141818`, Gold `#E8C680`, Emerald `#10B981`.
   - **Optional Light Phone:** Warm Paper `#F7F5EF`, Surface `#FFFFFF`, Text `#15231E`, Gold `#795714`, Emerald `#006B4F`.
2. **Day vs. Night Visual Scope (Updated for Noon 2.0):**
   - Keep functional UI controls consistently **Gold (`#E8C680`)** on dark/OLED surfaces across all hours for muscle-memory legibility and WCAG contrast reliability.
   - Nighttime (`Maghrib → Syuruk`) **Twilight Indigo (`#0A0F1F`) + Pearl Silver (`#DCE6F5`) + Hilal Crescent**, as well as **night skies, hilal, progress halos, and soft glow**, are explicitly approved for the splash choreography, hero-card sky atmosphere, widget, watch home, and the live timer notification.
   - Day (`Syuruk → Maghrib`) uses Obsidian (`#0D1010`) + Zenith Gold (`#E8C680`) reed-pen cleft and rising Zenith Sun.
3. **Religious-Content Policy (KDN Compliance):**
   - NEVER include Quranic verse text (even partial verses), Quranic translations, transliterations, hadith, doa, takbir, or scriptural commentary anywhere in the app, notifications, docs, or store listing.
   - Tapping the top-left `نٓ NOON` emblem on Schedule (or *Settings → About Noon*) plays the reed-pen animation + micro-haptics writing **نٓ** only and ends quietly on the Noon tagline.
   - Seasonal reflections (Phase 4+) must show only a surah name and number alongside Noon's own short original reflection words labelled *Renungan* / *Reflection* (never worded as a translation) and require human review before release.
4. **Launch Splash & Emblem Reveal Choreography:**
   - Hold native OS splash via `SplashScreen.preventAutoHideAsync()` and hide from the **App root** (`onLayout` + hard `2.5 s` safety ceiling) so deep links never freeze on the native splash.
   - **First-Open Cold Launch Splash (`origin_reveal`, `3.1 s`):** Start only after saved data hydrates; choose tier once and never restart. Elongated fluid R→L reed-pen stroke drawing Eastern Ridge → Deep Classic Qalam `ن` Bowl → Western Slope → Diamond Nuqta (Day) or Waxing Hilal Crescent (Night) rises from the valley cleft → outer ridges dissolve while the sweeping Maddah crest (`ٓ`) locks into the exact `نٓ` emblem, accompanied by subtle synchronized stroke micro-haptics. Tap-skippable after `900 ms`.
   - **Everyday Cold Launch (`zenith_breath`, `1.35 s`):** Snappy mountain-to-zenith sweep (`450 ms` skip unlock).
   - **Loading Cycle (`2.6 s` adaptive loop, max `8 s`):** Triggered only if real wait exceeds `400 ms`. Tappable away at any time and capped at `8 s` with `"Tiada sambungan. Guna jadual tersimpan."`.
   - **Express / Reduced Motion / Warm Resume (`< 200 ms`):** `180 ms` opacity cross-fade directly into Schedule (zero stroke haptics).
   - **Wear OS Launch:** Zero splash on Tiles/Complications; `280 ms` `#000000` OLED fade on full Watch App.
5. **Logo & Adaptive Icon Integrity:**
   - Minimum mark `24dp`, horizontal lockup `100dp`, clearspace `1×` dot diameter.
   - Android adaptive launcher icon uses `108dp` canvas with mark centered inside the `66dp` safe zone across separate background (`#0D1010`), gold foreground (`#E8C680`), and monochrome (`#FFFFFF`) layers.
   - Never stretch, drop-shadow, or mirror the `ن` mark, moon, or halos in RTL layouts.
6. **Voice & Tone:** Quiet, factual, concise, non-judgmental. Never write moralizing or alarmist prompts (e.g., *"Hurry! Zohor ends soon"*). Always describe follow-up reminders as *"Post-prayer reminder"*, never as prayer window expiration.
