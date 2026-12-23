# Noon Android Phone Haptics — Hardware Diagnosis, Silence-First Redesign & Blind Touch-Only Validation

**Scope:** Android Phone only (`mobile/`, phone-scoped `shared/`). **Wear OS (`wear-os/`)**, **Noon Classic (`noon_classic`)**, and **`brand_style_guide/`** were kept **100% unmodified** (`git diff wear-os/ brand_style_guide/` empty).

**Test Device:** Samsung Galaxy S9 (`SC-02K`, serial `2255581905017ece`, Android 10 / API 29, `hasVibrator=true`, `hasAmplitudeControl=true`, `supportsPrimitives=false`, `supportsEnvelopes=false`, Samsung `VibratorService` `mMType=7`, `mMinM=3000..mMaxM=10000`).

**Date:** 2026-12-08 to 2026-12-09 (MYT)

---

## 1. Root Cause

The perceptual failure reported on real Android phone hardware — where `Noon Classic` felt genuinely distinct while every other profile collapsed into *"one generic tap (Pre), one short uninterrupted buzz (Prayer), one generic tap (Post)"* — had **three concrete, kernel-proven root causes**:

1. **Samsung Android 10 `VibratorService` Adjacent Non-Zero Segment Coalescing (Hardware Proof via `[VIB JNI]`):**
   Whenever `VibrationEffect.createWaveform(timings, amplitudes, -1)` contained **two or more consecutive non-zero amplitudes without a `0`-amplitude break**, Samsung's `VibratorService` fused the entire contiguous run into **one single flat `vibratorOn(sumDuration, firstAmplitude)` call**, silently discarding all subsequent amplitudes in the curve.
   - Example from unmodified Google Play Store `v1.4.0` (`Sakinah Waktu`): requested `timings=[0,180,240,140,140,260,280], amplitudes=[0,42,89,156,163,110,42]` → kernel executed a single flat `vibratorOn(1240ms, amplitude=42)`.
   - Example from unmodified `v1.4.0` splash (`zenith_rise`): requested `timings=[0,26,28,24], amplitudes=[0,56,108,72]` → kernel executed `vibratorOn(78ms, amplitude=56)`.
   - Confirmed again via controlled masking & contour probes (`mask_taps_over_bed` `255/95/255/95...` collapsed to `vibratorOn(840ms, amplitude=255)`; `ramp_up_continuous` `64/128/192/255` collapsed to `vibratorOn(720ms, amplitude=64)`).

2. **Sub-Threshold Micro-Pulses on API < 30 (`Tier B` Waveform Sampling):**
   Because `SC-02K` runs Android 10 (API 29), `supportsPrimitives=false` and `supportsEnvelopes=false`, routing all non-Classic profiles to `Tier B` (`createWaveform`). The `v1.4.0` sampler (`sampleEnvelopeToWaveform`) compressed non-Classic taps down to **`20–35 ms` at `62–169` amplitude** (for example, `Dewdrop Pre`: `[20ms@70, 20ms@103, 23ms@140]`; `Mizan Pre`: `[20ms@77, 22ms@106, 25ms@143]`).
   - Physical calibration on `SC-02K` proved that pulses only become unmistakable above **`40 ms`**. In `v1.4.0` Pre/Post patterns, the weak `20–22 ms` taps fell below tactile threshold, leaving **only the single strongest tap perceptible** ("one generic tap"), whereas in `Waktu` patterns, rapid low-body bursts merged into a short fuzzy buzz — while `Noon Classic` sent bold **`120–450 ms @ 180–255`** pulses separated by true **`140 ms` zero-amplitude silence voids**.

3. **Non-Amplitude Fallback Collapse (`Tier C`) & Hardcoded Background Fallback Channel:**
   - On Android phones without amplitude control (`hasAmplitudeControl == false`), `Noon Classic` used `createWaveform(timings, -1)` (preserving its full rhythmic structure), whereas every other profile skipped `Tier B` and collapsed directly into `VibrationEffect.createPredefined(EFFECT_TICK / EFFECT_DOUBLE_CLICK / EFFECT_CLICK)` — guaranteeing identical generic tap-buzz-tap output across all non-Classic profiles.
   - `NoonCountdownNotificationManager.CHANNEL_PRAYER_NUDGES_FALLBACK` previously hardcoded `CLASSIC_WAKTU.timings` for all stages when `shortService` foreground promotion was blocked, instead of preserving stage-specific Pre/Waktu/Post waveforms.

---

## 2. Playback-Path Evidence

### Verified Architecture (No Pulsar Dependency)
- **Pulsar is not installed or used** (`mobile/package.json` contains zero Pulsar dependencies).
- All Android phone haptics flow through one native Expo module pipeline:
  1. **Foreground Preview:** `AlertsScreen` / `QuickPrayerAlertSheet` / `HapticsDiagnosticLabModal` → `mobile/src/services/haptics.ts` (`playNoonPhoneHaptic`) → `NoonPhoneAlertsModule.playHaptic()` → `NoonPhoneHapticsEngine.vibrate(sourcePath="preview")` → Android `Vibrator.vibrate(effect, AudioAttributes.USAGE_ALARM)`.
  2. **Background Scheduled Prayer Alert:** `AlarmManager.setExactAndAllowWhileIdle` → `PhonePrayerAlarmReceiver` → `PhonePrayerAlertForegroundService` (`android:foregroundServiceType="shortService"`, `holdMs` clamped `1,200–3,800 ms`) → `NoonPhoneHapticsEngine.vibrate(sourcePath="fgs_alarm")` using `CHANNEL_PRAYER_NUDGES` (`enableVibration(false)`, silent sound so the OS notification channel never overwrites or collides with the hardware waveform).
  3. **Blocked-FGS Emergency Fallback:** If Android blocks `shortService` promotion, `NoonCountdownNotificationManager` now routes to stage-distinct fallback channels (`noon_prayer_nudges_fallback_pre_v2`, `_waktu_v2`, `_post_v2`) instead of collapsing all stages to `CLASSIC_WAKTU`.
  4. **Cached Player / Identifier Reuse Check:** Zero cached `VibrationEffect` objects or reused players exist. Every call invokes `vibrator.cancel()`, builds a fresh `VibrationEffect`, and dispatches synchronously with a monotonic `playbackToken` guard.

### Raw Kernel Proof — Foreground vs. Background `shortService` Parity on `SC-02K`
Captured directly from `NoonHapticDiag` + Samsung `VibratorService` on the final 7-profile APK (`dewdrop_tap`, `soft` strength):

```text
=== Background shortService (sourcePath="fgs_alarm", dewdrop_tap / pre / soft) ===
NoonHapticDiag: renderedEffect="Waveform{mTimings=[0, 44, 210, 52, 125, 66], mAmplitudes=[0, 36, 0, 90, 0, 179]}"
VibratorService: vibratorOn() : 44ms, amplitude :36
VibratorService: vibratorOn() : 52ms, amplitude :90
VibratorService: vibratorOn() : 66ms, amplitude :179

=== Background shortService (sourcePath="fgs_alarm", dewdrop_tap / waktu / soft) ===
NoonHapticDiag: renderedEffect="Waveform{mTimings=[0, 46, 135, 52, 215, 78, 85, 48, 220, 46], mAmplitudes=[0, 50, 0, 90, 0, 179, 0, 98, 0, 45]}"
VibratorService: vibratorOn() : 46ms, amplitude :50
VibratorService: vibratorOn() : 52ms, amplitude :90
VibratorService: vibratorOn() : 78ms, amplitude :179
VibratorService: vibratorOn() : 48ms, amplitude :98
VibratorService: vibratorOn() : 46ms, amplitude :45

=== Background shortService (sourcePath="fgs_alarm", dewdrop_tap / post / soft) ===
NoonHapticDiag: renderedEffect="Waveform{mTimings=[0, 66, 110, 48, 235, 44], mAmplitudes=[0, 154, 0, 76, 0, 36]}"
VibratorService: vibratorOn() : 66ms, amplitude :154
VibratorService: vibratorOn() : 48ms, amplitude :76
VibratorService: vibratorOn() : 44ms, amplitude :36
```

`Noon Classic` background `fgs_alarm` (`pre`, `waktu`, `post`) was likewise verified 3/3 byte-for-byte identical to foreground preview (`450@220,120@180,120@180`, `120@190,450@255,120@190`, `120@180,120@180,450@230`).

---

## 3. Capability Results

Logged via `NoonHapticDiag` (`CAPS`) + `adb shell dumpsys vibrator` on `SC-02K`:

| Capability / Field | Measured Value on `SC-02K` | Impact on Playback |
|---|---|---|
| `sdkInt` / `androidRelease` | `29` / Android `10` | No `Composition` primitives (API 30+), no `BasicEnvelopeBuilder` (API 36+), no frequency control |
| `hasVibrator` | `true` | Hardware motor active |
| `hasAmplitudeControl` | `true` | Supports `createWaveform(timings, amplitudes, -1)` |
| `supportsPrimitives` | `false` | Primitive APIs ignored/unavailable |
| `supportsEnvelopes` | `false` | Envelope/frequency APIs unavailable |
| `fidelityTier` | `tier_b_amplitude` | Silence-first sculpted waveforms with true `0`-amplitude breaks |
| `ringerMode` | `0` (Silent) | `AudioAttributes.USAGE_ALARM` (`usage=4`) vibrates cleanly through Silent Mode (`mag=10000`) |
| Samsung `VibratorService` | `mMType=7`, `mMinM=3000..mMaxM=10000`, `f=0` | `vibratorOn()` runs each non-zero segment and sleeps during `0`-amp gaps without emitting active mid-waveform `vibratorOff()` braking |
| Non-amplitude fallback (`!hasAmplitudeControl`) | `tier_b_timings_only` | Uses `createWaveform(timings, -1)` preserving full rhythmic silence silhouette (no longer collapses to generic `Tier C` predefined ticks) |

---

## 4. Diagnostic Probe Findings

Built and deployed a 14-family physical diagnostic harness (`NoonHapticDiagnosticProbes.kt` + 5-tap *About Noon* Diagnostic Lab modal) with automated `[VIB JNI]` kernel capture (`scratch/phase2_probe_trace_waveform_amp.json`) and live touch-only readings on `SC-02K`:

| Probe Suite | Physical Phone Result on `SC-02K` | Kernel Verification |
|---|---|---|
| `0. Noon Classic Control` (`120-450-120`, `140 ms` gaps) | **PASS** — unmistakable 3-crest structure with clean silent drops | 3 exact `vibratorOn()` calls (`120@190`, `450@255`, `120@190`) |
| `1. Event Count` (`1 / 2 / 3 / 5` taps, `75 ms` body, `220 ms` gaps) | **PASS** — exact tap counts effortlessly countable by touch | 1 / 2 / 3 / 5 exact `vibratorOn()` calls |
| `2. Evenly Spaced Taps` | **PASS** — steady metronomic feel | Exact `vibratorOn()` spacing |
| `3–4. Short-Short-Long` vs `Long-Short-Short` | **PASS** — unmistakable asymmetric directional feel | Exact duration contrast preserved (`65/65/320` vs `320/65/65`) |
| `5–6. Accelerating` vs `Decelerating` Intervals | **PASS** — strong kinetic spin-up vs slowing-down perception | Exact inter-onset convergence (`320→220→140→85 ms`) & expansion |
| `7. Group-Pause-Group` | **PASS** — clear rhythmic grouping separated by silence | Exact paired bursts + `320 ms` pause |
| `8–10. Ramp-Up / Ramp-Down / Rise-and-Fall` | **Continuous ramps FAILED (fused into 1 flat buzz); amplitude-only separated ramps needed enhancement** | Continuous `64→128→192→255` fused to **1 call `720ms@64`**; discrete ramps required **co-modulating duration + spacing + amplitude** |
| `11–13. Masking Suite` (Discrete vs Continuous vs Layered) | **PASS (Masking Proven)** — discrete taps crisp; continuous bed = 1 buzz; taps over continuous bed collapsed into 1 unbroken buzz | See Section 6 |
| `14A. Gap Sweep (120 ms pulses)` | Shortest perceived true non-vibration gap: **`45 ms`** (`15–30 ms` still bridged by actuator ringing) | Kernel emitted 2 `vibratorOn()` calls at all gaps, proving `15–30 ms` bridging is mechanical/perceptual |
| `14B. Gap Sweep (45 ms pulses)` | Shortest perceived true non-vibration gap: **`60 ms`** | Confirms shorter pulses require slightly wider silence (`>= 60 ms`) for perceptual reset |
| `15. Amplitude Sweep` (`32..255` @ `80 ms`) | **`32/255`** feels pleasantly gentle/soft; **`32`, `62`, and `255`** distinct; **`96 & 128`** cluster together; **`176 & 220`** cluster together | **~5 distinct amplitude bands** (`~40`, `72`, `128`, `196`, `255`); small numeric deltas (`±20`) are imperceptible |
| `16. Duration Sweep` (`15..400 ms`) | All felt pulsy, becoming **unmistakable above `40 ms`** | Sets hard production floor at `>= 44 ms` |

---

## 5. Minimum Reliable Pulse Spacing & Actuator Calibration

Distinguishing the four levels of silence on `SC-02K`:
1. **Graphical silence:** Chart valley (`0` or low point on canvas) — *insufficient*.
2. **Rendered zero amplitude:** `0` entry in `mAmplitudes[]` — *necessary to stop Samsung coalescing, but still insufficient if too short*.
3. **Mechanical actuator rest:** Samsung `VibratorService` does not call `vibratorOff()` mid-waveform between `0`-amp entries; the actuator coasts down passively across ~25–45 ms.
4. **Perceived non-vibration (Design Requirement):** Empirically measured on `SC-02K` at **`45 ms`** (for `120 ms` pulses) and **`60 ms`** (for `45 ms` pulses).

**Hard Production Guardrails Enforced in `NoonHapticCatalog.kt`, `NoonPhoneHapticsEngine.kt`, and Unit Tests:**
- **Zero adjacent non-zero segments:** Strictly alternating `[0, on, off, on, ...]` arrays validated at runtime (`validateSilenceIntegrity`).
- **Minimum active pulse duration:** **`>= 44 ms`** (safely above `SC-02K`'s `> 40 ms` unmistakable body threshold; sculpted from `44 ms` staccato droplets up to `280 ms` cushioned swells).
- **Minimum intra-group silence gap:** **`>= 85 ms`** (`1.4×–1.9×` safety margin above `45–60 ms` perceived non-vibration threshold).
- **Minimum `Waktu` section divider (Opening | Centre | Closing):** **`>= 175 ms`** (`195–340 ms` in practice) so every Prayer cue is physically experienced as three separated sections.
- **Soft-mode startup floor:** **`36/255`** (`0.1412`), calibrated directly to the user's feedback that `32/255` feels pleasantly soft and gentle while remaining perceptible.

---

## 6. Masking Findings

Controlled three-probe kernel and touch proof (`scratch/phase2_probe_trace_waveform_amp.json`):

| Probe | Requested Waveform | Kernel `[VIB JNI]` Output | Physical Sensation |
|---|---|---|---|
| **11. `mask_discrete_only`** | `t=[0,75,180,75,180,75,180,75]` `a=[0,255,0,255,0,255,0,255]` | **4 separate calls:** `75@255`, `75@255`, `75@255`, `75@255` | 4 crisp, unmistakable taps separated by clean silence |
| **12. `mask_continuous_only`** | `t=[0,840]` `a=[0,135]` | **1 call:** `840@135` | 1 flat unbroken buzz |
| **13. `mask_taps_over_bed`** | `t=[0,75,180,75,180,75,180,75]` `a=[0,255,95,255,95,255,95,255]` | **1 coalesced call:** `840@255` *(all `95` valleys discarded!)* | **1 loud uninterrupted buzz** — identical in structure to continuous buzz |

**Conclusion:** Any continuous haptic bed or non-zero floor beneath discrete taps completely destroys tactile rhythm on Android `VibratorService` (both mechanically via masking and deterministically via Samsung kernel coalescing). **Zero continuous beds are permitted anywhere in Noon's Android phone profiles.**

---

## 7. Revised Patterns (Final 7 Validated Android Phone Profiles)

All 6 redesigned profiles share **zero rhythmic skeletons** and enforce directional stage grammar (`Pre` = unresolved buildup, `Waktu` = opening → wide silence → centre event → wide silence → closing, `Post` = energy loss / widening gaps / settling). `Noon Classic` remains **100% locked byte-for-byte**.

| # | Profile (`wireId`) | Stage | Timings (`ms`) | Amplitudes (`0–255`) | Total | Pulses / Silence Range |
|---|---|---|---|---|---|---|
| 1 | **Noon Classic** (`noon_classic`, LOCKED) | Pre | `[0,450,140,120,140,120]` | `[0,220,0,180,0,180]` | `970 ms` | 3 / `140 ms` |
| | | Waktu | `[0,120,140,450,140,120]` | `[0,190,0,255,0,190]` | `970 ms` | 3 / `140 ms` |
| | | Post | `[0,120,140,120,140,450]` | `[0,180,0,180,0,230]` | `970 ms` | 3 / `140 ms` |
| 2 | **Zenith Chime** (`zenith_chime`) | Pre | `[0,55,340,115]` | `[0,72,0,210]` | `510 ms` | 2 / `340 ms` |
| | | Waktu | `[0,65,340,190,340,65]` | `[0,128,0,255,0,72]` | `1000 ms` | 3 / `340 ms` |
| | | Post | `[0,115,400,55]` | `[0,196,0,42]` | `570 ms` | 2 / `400 ms` |
| 3 | **Silk Breath** (`silk_breath`) | Pre | `[0,130,210,215]` | `[0,44,0,128]` | `555 ms` | 2 / `210 ms` |
| | | Waktu | `[0,150,215,280,235,170]` | `[0,52,0,156,0,44]` | `1050 ms` | 3 / `215–235 ms` |
| | | Post | `[0,195,265,120]` | `[0,128,0,38]` | `580 ms` | 2 / `265 ms` |
| 4 | **Calm Pulse** (`heartbeat_nudge`) | Pre | `[0,75,85,95,275,85,85,120]` | `[0,72,0,128,0,140,0,230]` | `820 ms` | 4 / `85–275 ms` |
| | | Waktu | `[0,75,225,95,85,145,245,80,95,68]` | `[0,88,0,210,0,255,0,128,0,52]` | `1113 ms` | 5 / `85–245 ms` |
| | | Post | `[0,95,95,75,315,85]` | `[0,196,0,118,0,44]` | `665 ms` | 3 / `95–315 ms` |
| 5 | **Noor · نور** (`noor`) | Pre | `[0,50,155,105,155,190]` | `[0,48,0,128,0,255]` | `655 ms` | 3 / `155 ms` |
| | | Waktu | `[0,52,140,100,210,230,210,100,165,52]` | `[0,64,0,140,0,255,0,140,0,48]` | `1259 ms` | 5 / `140–210 ms` |
| | | Post | `[0,180,145,95,230,50]` | `[0,220,0,118,0,42]` | `700 ms` | 3 / `145–230 ms` |
| 6 | **Coin Spin** (`coin_spin`) | Pre | `[0,45,210,45,140,48,85,62]` | `[0,72,0,128,0,196,0,255]` | `635 ms` | 4 / `85–210 ms` |
| | | Waktu | `[0,45,180,45,105,48,195,170,195,48,155,95]` | `[0,72,0,128,0,196,0,255,0,128,0,72]` | `1281 ms` | 6 / `105–195 ms` |
| | | Post | `[0,50,85,50,155,50,255,110]` | `[0,196,0,128,0,72,0,44]` | `755 ms` | 4 / `85–255 ms` |
| 7 | **Dewdrop Tap** (`dewdrop_tap`) | Pre | `[0,44,210,52,125,66]` | `[0,44,0,128,0,255]` | `497 ms` | 3 / `125–210 ms` |
| | | Waktu | `[0,46,135,52,215,78,85,48,220,46]` | `[0,72,0,128,0,255,0,140,0,64]` | `925 ms` | 5 / `85–220 ms` |
| | | Post | `[0,66,110,48,235,44]` | `[0,220,0,108,0,38]` | `503 ms` | 3 / `110–235 ms` |

---

## 8. Requested-Versus-Rendered Comparisons

### Before (Unmodified Google Play Store `v1.4.0`, Captured Dec 8 on `SC-02K`)
- **Sakinah `Waktu`:** Requested multi-step rising-and-falling wave `[0,180,240,140,140,260,280]` (`42→89→156→163→110→42`) → **Kernel rendered 1 flat buzz `1240ms@42`** (complete collapse).
- **Falak / Mizan / Dewdrop `Pre` & `Post`:** Requested 3–6 rising/falling taps → **Rendered `20–27 ms` micro-pulses at `62–154`**, falling under `SC-02K`'s `> 40 ms` physical clarity floor so only 1 strongest tap registered physically.
- **Splash `zenith_rise`:** Requested 3-step swell `[26@56, 28@108, 24@72]` → **Kernel rendered 1 flat pulse `78ms@56`**.

### After (Final 7-Profile Build, Automated Kernel Verification on `SC-02K`)
Executed `verify_final_21_variants.mjs` across all **21 active variants (`7 profiles × 3 stages`)**, **4 legacy ID migrations**, and **6 background `shortService` runs** (`noon_classic` + `dewdrop_tap` in `soft` strength):
- **21 / 21 active variants PASS (0 failures):** Every single variant produced a **100% 1-to-1 match** between requested pulse count, pulse duration (`ms`), amplitude (`0–255`), and Samsung `[VIB JNI] vibratorOn()` calls (`scratch/final_21_variants_balanced.json`).
- **4 / 4 legacy ID migrations PASS:** `sakinah → silk_breath`, `safar → heartbeat_nudge`, `mizan → noor`, `falak → coin_spin` verified on kernel output.
- **6 / 6 background `shortService` (`fgs_alarm`) checks PASS:** 100% identical kernel execution to foreground preview.

---

## 9. Blind Touch-Only Comparison Results

All blind tests were conducted on the physical Samsung Galaxy S9 (`SC-02K`) using the hidden Diagnostic Lab **Blind Test** mode (profile names, stage labels, and waveform charts hidden until completion; every trial logged directly via `NoonHapticDiag` + `adb logcat`).

### Phase 4 — Initial 11-Candidate Blind Screening (`Balanced` Strength, `n = 55` Trials)
- **Round A1 (`11` blind `Waktu` trials) & Round A2 (`11` reshuffled blind `Waktu` trials):**
  - **`22 / 22 (100%)`** rated **`distinct_crested`** (`0` single taps, `0` unbroken buzzes, `0` weak/flat).
  - Exposed exact pairwise overlaps: **`falak` ↔ `coin_spin`** (`falak` rated `similar_to_another` in both Round A1 & A2) and **`safar` ↔ `heartbeat_nudge`** (both rated `similar_to_another` in Round A2).
- **Round B (`33` shuffled blind `Pre`/`Waktu`/`Post` trials across all 11 candidates):**
  - **`33 / 33 (100%)`** rated **`distinct_crested`** (`0` single taps, `0` unbroken buzzes, `0` weak/flat).
  - **Four 5/5 Blind Champions** (`clearly_unique` in A1, A2, & B + **100% `Pre ✓ / Waktu ✓ / Post ✓`**): `zenith_chime`, `silk_breath`, `noor`, `coin_spin`.
  - **Two Unique Profiles Identified for `Waktu` Centre Tuning:**
    - `dewdrop_tap`: `5/5` `clearly_unique`, `Pre ✓`, `Post ✓`, but original `Waktu` peaked early (~20%) and was read as `post` → shifted impact+splash to the true ~50% centre (`46-52 | 215ms | 78-48 | 220ms | 46`).
    - `heartbeat_nudge` (*Calm Pulse*): `Pre ✓`, `Post ✓`, but original `Waktu` peaked late (~65%) and was read as `pre` → re-centred `LUB-DUB` with a quiet settling closing pair (`75 | 225ms | 95-145 | 245ms | 80-68`).
  - **Four Overlapping / Underperforming Profiles Retired** (see Section 11).

### Phase 5 — Final Pruned 7-Profile Blind Validation (`Soft` Strength — Hardest Stress Test, `n = 28` Trials)
Logged verbatim in `scratch/phase5_final_7_blind_results.txt`:

| Round | Strength | Trials | `distinct_crested` (Non-Vibrating Drops Felt) | `single_tap` / `short_buzz` / `weak_or_flat` | `clearly_unique` | Stage Accuracy (`Pre`/`Waktu`/`Post`) |
|---|---|---|---|---|---|---|
| **Round A (`waktu_7`)** | `soft` | `7` | **`7 / 7 (100%)`** | **`0 / 7`** | **`6 / 7 (85.7%)`** *(only `silk_breath` soft touched `similar_to_another`)* | N/A (`Waktu`-only round) |
| **Round B (`all_21`)** | `soft` | `21` | **`21 / 21 (100%)`** | **`0 / 21`** | **`21 / 21 (100%)`** | **`18 / 18 (100.0%)`** across all 6 redesigned profiles (`19 / 21` overall including locked `Noon Classic`*) |

\* **Note on Positive Control (`Noon Classic`):** Consistently rated `distinct_crested` and `clearly_unique` (`100%`), with `Waktu` (`120-450-120`) identified `100%` accurately. Across both Phase 4 and Phase 5, the user uncoachedly read `Noon Classic`'s locked `Pre` (`450-120-120`, long-first) as `post` and its locked `Post` (`120-120-450`, long-last) as `pre` — independently confirming that human tactile intuition maps *short→long* to buildup (`Pre`) and *long→short* to release (`Post`), while `Noon Classic` remains 100% preserved as our locked baseline.

**Combined Across All Blind Touch-Only Sessions (`83` Total Trials):**
- **`83 / 83 (100.0%)`** perceived as distinct crests separated by real non-vibrating silence (**`0`** single taps, **`0`** uninterrupted buzzes, **`0`** weak/flat).
- **`18 / 18 (100.0%)`** exact blind stage identification across all 6 redesigned profiles in the final 7-profile `Soft`-strength validation — including **`3/3` on both tuned profiles (`Dewdrop Tap` & `Calm Pulse`)**.

---

## 10. Profiles That Remain Distinguishable (7 Retained Profiles)

1. **`noon_classic` — Noon Classic (Locked Positive Control):** Bold canonical 970 ms long/short cadence (`120–450 ms`, `140 ms` drops). Immediately identifiable by its sustained `450 ms` anchor bar.
2. **`zenith_chime` — Zenith Chime:** Sparse, airy cathedral bell strikes framed by huge `340–400 ms` complete silence voids. Shortest pulse count (`2 / 3 / 2`) with the widest silence ratio in the set.
3. **`silk_breath` — Silk Breath:** Softest, lowest-amplitude cushioned swells (`<= 156/255` peak) with `120–280 ms` smooth bodies and `210–265 ms` genuine still pauses. Unmistakably gentle in quiet rooms and masjid settings.
4. **`heartbeat_nudge` — Calm Pulse:** Only biological paired *lub-dub* rhythm (`85–95 ms` tight intra-pair gap vs `225–315 ms` diastole rest). Warm, rhythmic pocket carry.
5. **`noor` — Noor · نور:** Bold ascending/arch staircase where **both duration and amplitude** scale stepwise (`50→105→190 ms`, `48→128→255`) around a framed `230 ms` luminous peak.
6. **`coin_spin` — Coin Spin:** Kinetic tempo-shift signature — rapid accelerating ticks (`210→140→85 ms` gaps), decisive `170 ms` catch, then decelerating wobble (`155→255 ms`) into a flat settle.
7. **`dewdrop_tap` — Dewdrop Tap:** Crisp, glassy staccato specialist — shortest pulse bodies in the set (`44–78 ms`), centred `78+48 ms` droplet impact + splash rebound, and fading ripple. Explicitly labeled *"Lighter in thick pockets"*.

---

## 11. Profiles That Should Be Merged or Removed (4 Retired Profiles)

Per the empirical pruning rule (*"do not preserve nominal variety that users cannot feel"*), 4 of the 10 non-Classic candidates were retired and deterministically migrated (`normalizeHapticProfileId` + `PhoneHapticProfile.fromWire`):

| Retired Profile | Deterministic Migration Target | Empirical Reason from Blind Testing |
|---|---|---|
| **`falak`** | **`coin_spin`** | Marked `similar_to_another` in **3 / 3** blind rounds (`Round A1`, `Round A2`, `Round B` `Waktu`). Shared the accelerating-inbound / centre-catch / decelerating-outbound kinetic niche with `Coin Spin`, which beat it cleanly on blind uniqueness (`5/5`). |
| **`mizan`** | **`noor`** | Marked `similar_to_another` and missed `Waktu` stage (`guessed=post`) in `Round B`. Its 5-pulse bilateral bell arch overlapped perceptually with `Noor`'s 5-pulse staircase arch (`Noor` scored `5/5` blind). |
| **`safar`** | **`heartbeat_nudge` (*Calm Pulse*)** | Marked `similar_to_another` in `Round A2` and scored only **`1 / 3`** blind stages in `Round B` (`pre` read as `waktu`, `waktu` read as `post`). Its grouped strides collided directly with `Calm Pulse`'s paired *lub-dub* rhythm; removing `Safar` made `Calm Pulse` score **`3/3` unique + `3/3` stage** in Phase 5. |
| **`sakinah`** | **`silk_breath`** | Missed `Waktu` stage (`guessed=post`) in `Round B` and occupied the exact same slow low-amplitude meditative breath niche as `Silk Breath`, which achieved `5/5` blind accuracy in Phase 4 and `3/3` stage accuracy in Phase 5. |

---

## 12. Remaining Device Limitations

1. **No Hardware Frequency / Sharpness Control on API < 36:** On Android 10–15 (`SC-02K` runs API 29, `f=0`), `VibrationEffect.createWaveform` controls only timing and amplitude. Frequency/sharpness differentiation cannot be relied upon for profile identity; all 7 retained profiles therefore derive identity strictly from rhythm, pulse count, silence ratio, duration contrast, and tempo acceleration/deceleration.
2. **Samsung Android 10 Coalescing & Passive Coast-Down:** Because Samsung `VibratorService` fuses adjacent non-zero segments and does not emit active mid-waveform `vibratorOff()` braking during `0`-amp entries, continuous legato curves (such as Android 16 `BasicEnvelopeBuilder` waves) cannot render without collapsing to a flat buzz on legacy Samsung hardware. Our silence-first engine enforces strict `0`-amp breaks (`>= 85 ms`) universally so profiles never collapse across OEMs.
3. **Single-Device Physical Validation (`SC-02K`):** All empirical thresholds (`45–60 ms` minimum silence, `> 40 ms` pulse body, ~5 amplitude bands, and 83 blind trials) were measured on one physical handset (Samsung Galaxy S9, Android 10 ERM/linear actuator). Modern wide-band LRA handsets (Pixel 7–9, Samsung S24–S25 on Android 14–16) have faster rise/brake times (~10–15 ms), so `>= 44 ms` pulses and `>= 85 ms` silences will feel even crisper there, though multi-handset testing on an API 35/36 Pixel LRA remains recommended before adding any API-36-specific enhancements.
4. **Pocket Attenuation on Light Profiles:** `Dewdrop Tap` (44–78 ms short bodies) and `Silk Breath` (`<= 156/255` soft ceiling) are intentionally quiet for desks, quiet rooms, and masjid use; users carrying phones in thick winter coats or loose bags should choose `Noon Classic`, `Noor`, `Calm Pulse`, or `Amplified` strength (already disclosed honestly in UI copy across EN/BM/ID/AR).
5. **Locked `Noon Classic` Directional Asymmetry:** `Noon Classic` is preserved byte-for-byte per product contract (`Pre = 450-120-120`, `Waktu = 120-450-120`, `Post = 120-120-450`). Blind testing confirmed that first-time touch-only users intuitively read `long-short-short` as energy release (`Post`) and `short-short-long` as buildup (`Pre`); this is an expected learned-convention property of the locked legacy signature, whereas all 6 redesigned profiles follow intuitive ascending-`Pre` / settling-`Post` physics (`18/18 = 100%` blind accuracy).
