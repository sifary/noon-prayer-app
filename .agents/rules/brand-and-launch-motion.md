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
   - Display `ن ۚ وَالْقَلَمِ وَمَا يَسْطُرُونَ` ONLY during **Tier 1 (Origin Reveal)** — first install launch or manual user replay from *Settings → About Noon*.
   - NEVER flash the verse on everyday cold starts, warm resumes, wallpapers, notification badges, or decorative chrome.
   - Render Arabic in crisp, uncropped `dir="rtl"` text with a single locale-matched translation line (Bahasa Melayu for `ms`/`id`, English for `en`, Arabic-only when device locale is `ar`), never overlapping moving vectors.
4. **4-Tier "Never-Wait" Launch State Machine:**
   - Hydrate the local 30-day schedule cache on frame 0 in parallel.
   - **Tier 1 — Origin Reveal (`2.8 s`):** First install or manual replay → verse reveals → non-`ن` text dissolves → `ن` swells into calligraphic valley cleft with Day Sun or Night Hilal → outer ridges fade → `ن` FLIP-docks to top-left header. Tap anywhere after `1.0 s` fast-docks in `220 ms`.
   - **Tier 2 — Zenith Breath (`0.75 s`):** Subsequent cold starts when cache hydrates in `< 250 ms` → single R→L reed-pen stroke + Sun/Hilal rise → outer ridges fade → dock to top-left header. Tap anywhere completes dock immediately.
   - **Tier 3 — Zenith Loading Cycle (`3.0 s` adaptive loop):** Triggered only if real wait exceeds `400 ms` (zone change, GPS lock, expired cache fetch) → R→L draw → Sun rises high / Hilal drifts westward → R→L feather fade with quiet status line (e.g., `"Updating PNG01 · JAKIM..."`). Finishes current stroke smoothly and docks as soon as data resolves.
   - **Tier 4 — Express / Reduced Motion / Warm Resume (`< 300 ms`):** `180 ms` opacity cross-fade directly into Schedule.
   - **Wear OS Launch:** Zero splash on Tiles/Complications; `280 ms` `#000000` OLED fade on full Watch App.
5. **Logo & Adaptive Icon Integrity:**
   - Minimum mark `24dp`, horizontal lockup `100dp`, clearspace `1×` dot diameter.
   - Android adaptive launcher icon uses `108dp` canvas with mark centered inside the `66dp` safe zone across separate background (`#0D1010`), gold foreground (`#E8C680`), and monochrome (`#FFFFFF`) layers.
   - Never stretch, drop-shadow, or mirror the `ن` mark or sun arc in RTL layouts.
6. **Voice & Tone:** Quiet, factual, concise, non-judgmental. Never write moralizing or alarmist prompts (e.g., *"Hurry! Zohor ends soon"*). Always describe follow-up reminders as *"Post-prayer reminder"*, never as prayer window expiration.
