---
trigger: model_decision
description: "Apply whenever designing, animating, or modifying Noon branding, visual tokens, Surah Al-Qalam launch choreography, Day/Night sky atmosphere, icons, or voice/copy."
---

# Brand Identity, Sacred Content & 4-Tier Launch Motion Rules

1. **Canonical Design Source:** Derive all colors, typography scales, radii, touch targets, and 45 SVG icons from `brand_style_guide/` (synced into `shared/tokens/` and `shared/assets/`).
   - **Dark Phone (Default):** Obsidian `#0D1010`, Surface `#151A1A`, Raised `#1D2423`, Text `#F4F1E9`, Muted `#B3BDB7`, Gold `#E8C680` (`onGold #241C0D`), Emerald `#10B981` (`onEmerald #06271C`).
   - **Wear OS:** Pure OLED `#000000`, Surface `#141818`, Gold `#E8C680`, Emerald `#10B981`.
   - **Optional Light Phone:** Warm Paper `#F7F5EF`, Surface `#FFFFFF`, Text `#15231E`, Gold `#795714`, Emerald `#006B4F`.
2. **Day vs. Night Visual Scope:**
   - Keep functional UI controls consistently **Gold (`#E8C680`)** on dark/OLED surfaces across all hours for muscle-memory legibility and WCAG contrast reliability.
   - Restrict Nighttime (`Maghrib → Syuruk`) **Twilight Indigo (`#0A0F1F`) + Pearl Silver (`#DCE6F5`) + Hilal Crescent** strictly to the splash choreography and subtle hero-card sky atmosphere.
   - Day (`Syuruk → Maghrib`) uses Obsidian (`#0D1010`) + Zenith Gold (`#E8C680`) reed-pen cleft and rising Zenith Sun.
3. **Sacred-Content Safeguards (Surah Al-Qalam 68:1):**
   - Display `نٓ ۚ وَالْقَلَمِ وَمَا يَسْطُرُونَ` ONLY on explicit user intent — tapping the top-left `نٓ NOON` emblem on the **Schedule** screen (which morphs the 3-part Classic Qalam `نٓ` into Surah Al-Qalam and holds indefinitely until tapped anywhere to return) or from *Settings → About Noon*.
   - NEVER flash the verse on cold launch splash screens, warm resumes, wallpapers, notification badges, or decorative chrome.
   - Render Arabic in crisp, uncropped `dir="rtl"` text with progressive R→L reed-pen reveal + pen-writing micro-haptics, Romanized transliteration (`Nūn. Wal-qalami wa mā yasṭurūn.`), Malay/Indonesian/English translations (highlighting active App UI language first), and concise non-judgmental *tafsiran* in the chosen App UI language (`ms`, `id`, `en`, or `ar`), never overlapping moving vectors.
4. **Separated Splash & Interactive Morph Choreography (v1.2.0):**
   - Hold native OS splash via `SplashScreen.preventAutoHideAsync()` and hide on `LaunchOverlay` frame 0 (`t = 0`); hydrate the local 30-day schedule cache on frame 0 in parallel.
   - **First-Open Cold Launch Splash (`origin_reveal`, `3.1 s` — zero Quranic verse):** Elongated fluid R→L reed-pen stroke drawing Eastern Ridge → Deep Classic Qalam `ن` Bowl → Western Slope → Diamond Nuqta (Day) or Waxing Hilal Crescent (Night) rises from the valley cleft → outer ridges dissolve while the sweeping Maddah crest (`ٓ`) locks into the exact `نٓ` emblem, accompanied by subtle synchronized stroke micro-haptics. Tap-skippable after `900 ms`.
   - **Everyday Cold Launch (`zenith_breath`, `1.35 s`):** Snappy mountain-to-zenith sweep (`450 ms` skip unlock).
   - **Loading Cycle (`2.6 s` adaptive loop):** Triggered only if real wait exceeds `400 ms` (zone change, GPS lock, expired cache fetch) with quiet status line (e.g., `"Updating PNG01 · JAKIM..."`). Docks as soon as data resolves.
   - **Express / Reduced Motion / Warm Resume (`< 200 ms`):** `180 ms` opacity cross-fade directly into Schedule (zero stroke haptics).
   - **Schedule Logo Tap → Surah Al-Qalam Morph (Hold-Until-Tap):** Morphs the 3 Classic Qalam contours (`bowl`, `diamond nuqta`, `maddah`) into `نٓ ۚ وَالْقَلَمِ وَمَا يَسْطُرُونَ`, holds indefinitely until tapped anywhere, and smoothly returns to Schedule.
   - **Wear OS Launch:** Zero splash on Tiles/Complications; `280 ms` `#000000` OLED fade on full Watch App.
5. **Logo & Adaptive Icon Integrity:**
   - Minimum mark `24dp`, horizontal lockup `100dp`, clearspace `1×` dot diameter.
   - Android adaptive launcher icon uses `108dp` canvas with mark centered inside the `66dp` safe zone across separate background (`#0D1010`), gold foreground (`#E8C680`), and monochrome (`#FFFFFF`) layers.
   - Never stretch, drop-shadow, or mirror the `ن` mark or sun arc in RTL layouts.
6. **Voice & Tone:** Quiet, factual, concise, non-judgmental. Never write moralizing or alarmist prompts (e.g., *"Hurry! Zohor ends soon"*). Always describe follow-up reminders as *"Post-prayer reminder"*, never as prayer window expiration.
