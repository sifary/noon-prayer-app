# Noon Product Mockups 2.0 — Adaptation Notes

## Preserved from the supplied mockups

- Seven-event daily timetable and per-row alert summaries.
- Next-prayer countdown, exact Waktu, elapsed interval, dual date and authority zone.
- Quick per-prayer sheet with master state, three haptic stages, minute presets, slider, collision warning and phone/watch previews.
- All-prayers/per-prayer mode, 970ms rhythm descriptions, optional Imsak/Syuruk events and Wear OS cache state.
- Location presets, naming presets, Hijri rollover/offset, and watch synchronization.
- Next-prayer arc, full schedule tile and rotary watch-app summary.

## Noon 2.0 adaptations

- Editorial serif is used for reflective moments, countdowns and prayer names; controls remain native sans-serif.
- Gold is reserved for brand, next prayer and selected actions. Emerald is reserved for verified/synced state and elapsed progress.
- Heavy outlines were reduced to tonal surfaces and fine separators while retaining clear group boundaries.
- Atmospheric rings and subtle gradients echo the zenith mark without becoming ornamental wallpaper.
- Phone layouts retain 48dp-equivalent targets and explicit text labels; watch layouts stay inside circular safe areas.
- Source and freshness remain textually explicit rather than colour-only.

## Production handoff

The PNGs are visual references. `render.html` contains the source layout used for rendering and can be translated into Android Compose and Wear OS components. Native acceptance should include font scaling, TalkBack, RTL, 192/225/240dp watch testing, ambient mode, burn-in protection and physical haptic testing.
