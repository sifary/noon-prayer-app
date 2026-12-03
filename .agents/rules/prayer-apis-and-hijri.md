---
trigger: model_decision
description: "Apply whenever integrating, parsing, caching, or testing JAKIM e-Solat (Malaysia), Kemenag/MyQuran (Indonesia), MUIS (Singapore), AlAdhan (Global), or Hijri calendar offset/rollover logic."
---

# Prayer Data Authorities & Hijri Calendar Rules

1. **Malaysia (`jakim` — Official Authority):**
   - Primary endpoint: `https://www.e-solat.gov.my/index.php?r=esolatApi/takwimsolat&period=month&zone={ZONE}` (e.g., `PNG01`, `WLY01`, `SGR01`, `JHR02`).
   - Resilience fallback if `e-solat.gov.my` times out (`> 8 s`) or returns HTML/non-JSON: `https://api.waktusolat.app/v2/solat/{ZONE}`.
   - If both upstream sources fail, serve the last cached GCS JSON with `freshness: "expired"` rather than crashing or inventing times.
   - JAKIM returns `hijri` in `YYYY-MM-DD` format and `prayerTime[]` containing `imsak`, `fajr`, `syuruk`, `dhuhr`, `asr`, `maghrib`, `isha`.
2. **Indonesia (`kemenag` — Official Authority via MyQuran v2):**
   - Monthly timetable: `https://api.myquran.com/v2/sholat/jadwal/{kotaId}/{YYYY}/{MM}` (e.g., Jakarta `1301`, Bandung `1219`).
   - City lookup: `https://api.myquran.com/v2/sholat/kota/cari/{query}`.
3. **Singapore (`muis`) & Global Fallback (`aladhan`):**
   - AlAdhan endpoint: `https://api.aladhan.com/v1/calendar/{YYYY}/{MM}?latitude={lat}&longitude={lng}&method={method}`.
   - Method codes: `17` (JAKIM Malaysia), `20` (Kemenag Indonesia), `11` (MUIS Singapore), `3` (MWL general fallback).
   - Tag AlAdhan responses with `source: "global_api"` — never label them `official_authority`.
4. **Offline Emergency Calculation (`adhan-js` / `adhan-kotlin`):**
   - Used ONLY if the 30-day cached official schedule expires while offline.
   - Always emit `source: "calculated"` with an amber warning banner stating the estimated zone/method (Fajr `20°` / Isha `18°` for SEA) — never inherit an official authority badge.
5. **Hijri Date Rollover & Offset:**
   - Support user-configurable `hijriTransition: "maghrib" | "midnight"` (default `"maghrib"`, since Islamic calendar dates advance at sunset) and manual `hijriOffsetDays` in `-2..+2` for local moonsighting (*rukyah*), without claiming official authority endorsement of manual offsets.
