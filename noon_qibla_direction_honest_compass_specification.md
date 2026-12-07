# Noon (ن) — Honest Compass & Triple-Truth Qibla Specification

**Document Type:** Engineering Due Diligence, UX Proposal & Technical Implementation Plan  
**Target Platforms:** Android / iOS Smartphone Companion App + Google Wear OS Smartwatch App  
**Feature Module:** Qibla Direction (*Arah Kiblat*) & Sensor Trust Engine  
**Design Philosophy:** *"Never show false confidence. If the physics are compromised, tell the user and give them a magnet-proof truth."*

---

## 1. Engineering Due Diligence: Why Existing Qibla Compass Apps Fail

Before writing a single line of compass code, we need to understand **why** Muslim users frequently see two Qibla apps on the same phone—or two phones side by side—disagree by $20^\circ$ to $60^\circ$.

A forensic review of mainstream Qibla apps reveals **seven root-cause failures**—some caused by lazy software engineering, and others caused by unavoidable electromagnetism that apps hide from users:

| # | Root Cause | Typical Error | Why Most Existing Apps Fail | Noon's Engineering Countermeasure |
|---|---|---|---|---|
| **1** | **Magnetic North vs. True North (Ignoring Declination)** | $0.3^\circ$ (MY) up to $\pm 22^\circ$ (US/EU/AU) | Great-circle Qibla math is relative to **True Geographic North**, but raw magnetometers point to **Magnetic North**. Devs testing near the equator (Malaysia $\approx -0.3^\circ$) miss this completely until users travel abroad. | Always apply Android's `GeomagneticField` (World Magnetic Model) declination offset $\delta(\phi, \lambda, h, t)$ to convert Magnetic Heading to True Heading. |
| **2** | **Legacy Raw Sensors Instead of Sensor Fusion** | $\pm 15^\circ\text{--}45^\circ$ jitter & lag | Many tutorials still use raw `TYPE_ACCELEROMETER` + `TYPE_MAGNETIC_FIELD` + `getRotationMatrix()`. Hand movement creates linear acceleration that fools the tilt calculation and swings the needle wildly. | Use Google's modern **`FusedOrientationProviderClient` (FOP)** (`play-services-location:21.2.0+`) fusing Gyroscope + Accelerometer + Magnetometer, with `TYPE_ROTATION_VECTOR` fallback. |
| **3** | **Silent Hard-Iron & Soft-Iron Interference** | $\pm 20^\circ\text{--}180^\circ$ (complete hijack) | Reinforced concrete steel rebar in condos/offices, metal desks, laptop speakers, **MagSafe phone cases**, and **Milanese/magnetic watch straps** distort Earth's weak geomagnetic field ($25\text{--}65\ \mu\text{T}$). Apps blindly draw a confident green arrow anyway! | Continuously compare live flux magnitude $\|\vec{B}\|$ against local expected Earth field $B_{\text{WMM}}$ **plus** FOP's `conservativeHeadingErrorDegrees`. Dynamically widen an **Uncertainty Cone** and warn the user. |
| **4** | **Tilt Distortion & Gimbal Lock** | $\pm 15^\circ\text{--}40^\circ$ | Users naturally tilt their phone or twist their smartwatch wrist $30^\circ\text{--}50^\circ$ toward their eyes. Naive azimuth extraction breaks down as pitch approaches vertical. | Enforce flat-hold accuracy with an integrated **Spirit-Level Bull's-Eye Ring** ($\text{tilt} \le 15^\circ$), or explicitly remap coordinate axes when upright. |
| **5** | **Wear OS Hardware Gaps & Magnetic Bands** | Frozen needle or $90^\circ+$ offset | Several Wear OS watches **do not include a physical magnetometer**. On watches that do, magnetic clasps sit $< 2\text{ cm}$ from the sensor chip. | Check `FEATURE_SENSOR_COMPASS` at runtime, flag suspected magnetic strap anomalies, and provide **Sensor-Free Sun Alignment** + **One-Tap Phone Map Handoff**. |
| **6** | **Angle Wraparound Spin Bug ($359^\circ \leftrightarrow 0^\circ$)** | Violent dial whips | Naive UI smoothing interpolates raw degrees linearly, causing the compass dial to spin backward $358^\circ$ whenever the user crosses North. | Perform exponential low-pass smoothing on **2D unit vectors** $(\cos\theta, \sin\theta)$ and compute shortest-arc angular deltas. |
| **7** | **No Magnet-Proof Verification Mode** | Unresolvable doubt indoors | Even a military-grade magnetometer **cannot defeat Maxwell's equations** inside a steel-framed hotel tower. Compass-only apps leave users guessing. | Build Noon's **Triple-Truth Qibla System**: (1) Honest Sensor Compass, (2) North-Up Satellite Rooftop Map, and (3) Zero-Sensor Celestial Sun/Shadow Alignment. |

---

## 2. Product Proposal: Noon's "Triple-Truth Qibla" Architecture

Rather than shipping another fragile spinning arrow, **Noon** will introduce a **3-Layer Verification System** that treats direction-finding like an aviation instrument:

### Layer 1: Honest Sensor Compass (Primary — Phone & Wear OS)
* **Live Confidence Cone (Error Arc):** Instead of a thin lying arrow, Noon draws a translucent golden **Uncertainty Wedge** around the Kaaba bearing whose angular width directly reflects the sensor's real `conservativeHeadingErrorDegrees` and magnetic stability. When calibrated in an open space, the wedge tightens into a razor-sharp beam; near steel rebar, it visibly widens and turns amber so the user *sees* the uncertainty immediately.
* **Built-In Spirit Level:** A subtle obsidian-and-gold bubble inside the center of the dial guides the user to hold their phone or wrist flat ($\text{tilt} < 15^\circ$).
* **Tactile Lock-On Haptic:** When the user rotates within $\pm 3^\circ$ of the true Qibla **and** sensor trust is `HIGH`, the dial illuminates in Noon Emerald (`#10B981`) and fires a crisp, subtle double-tick confirmation pulse (distinct from Noon's prayer-time vibration patterns).

### Layer 2: Satellite Rooftop Line (Zero-Magnetometer Truth — Smartphone)
* **100% Immune to Magnets & Steel Buildings:** Switches to a **North-Up locked** satellite/hybrid map centered on the user's live GPS dot, projecting a luminous golden **geodesic beam** straight toward the Kaaba in Makkah.
* **How Users Verify in 3 Seconds:** In a hotel room, office, or condo where compasses spin wildly, the user simply sees which wall, window, corner, or road outside their building the golden line crosses—and aligns their prayer mat directly with that physical landmark.
* **GCP Zero-Dollar Strategy:** Uses the **Google Maps SDK for Android/iOS** in standard Satellite/Hybrid mode **without a Cloud Map ID**—keeping native mobile map loads **unlimited and \$0.00/month** on Google Cloud Platform (see Section 5.4).

### Layer 3: Celestial Sun & Shadow Alignment (Zero-Sensor & Offline Truth — Phone & Wear OS)
* **Works With ZERO Magnetometer & ZERO Internet:** Using only GPS coordinates and the device clock, Noon calculates the Sun's live **True Azimuth** ($\theta_{\text{Sun}}$) and plots a golden **Sun Icon** alongside the **Kaaba Icon** on the dial.
* **How It Works (Even on a Compass-Less Watch or Near Steel):** Point the Sun marker on your watch or phone toward the real Sun in the sky (or align the opposite tail with a vertical pen's shadow) $\rightarrow$ the Kaaba marker automatically points to the **mathematically exact True Qibla**.
* **Istiwa A'zam Seasonal Mode:** Twice a year—around **28 May** ($\approx 5:16\text{ PM MYT}$) and **16 July** ($\approx 5:28\text{ PM MYT}$)—the Sun passes directly overhead the Kaaba. Noon displays a gentle optional banner inviting users to verify their home/office prayer mat with a simple shadow stick.

---

## 3. Mathematical & Geodetic Specification

### 3.1 Authoritative Kaaba Coordinates
All calculations anchor to the center of the Holy Kaaba in Makkah (WGS-84):
$$\phi_K = 21.422487^\circ\text{ N}, \qquad \lambda_K = 39.826206^\circ\text{ E}$$

### 3.2 Great-Circle Forward Azimuth (True Qibla Bearing)
Given user coordinates $(\phi_U, \lambda_U)$ in radians and longitude difference $\Delta\lambda = \lambda_K - \lambda_U$, the forward azimuth $\theta_{\text{Qibla}}$ measured clockwise from **True North** is:

$$\theta_{\text{Qibla}} = \operatorname{atan2}\!\Big(\sin(\Delta\lambda),\; \cos(\phi_U)\tan(\phi_K) - \sin(\phi_U)\cos(\Delta\lambda)\Big)$$

Normalized to $[0^\circ, 360^\circ)$:
$$\theta_{\text{Qibla}}^\circ = \left(\theta_{\text{Qibla}} \cdot \frac{180}{\pi} + 360\right) \bmod 360$$

* **Spherical vs. WGS-84 Ellipsoidal (Vincenty/Karney):** Across Earth, the difference between spherical great-circle azimuth and full WGS-84 ellipsoidal geodesic azimuth is $< 0.15^\circ$ (roughly $10\times$ smaller than the best smartphone magnetometer hardware tolerance of $\pm 2^\circ$). For maximum rigor and exact parity with JAKIM e-Solat, we can implement Vincenty's inverse formula (only $\sim 35$ lines of pure math, zero dependencies).
* **Malaysia Reference Benchmark (Bayan Lepas / Penang `PNG01`):**
  * Reference point: $\phi_U \approx 5.30^\circ\text{--}5.41^\circ\text{ N}$, $\lambda_U \approx 100.27^\circ\text{--}100.33^\circ\text{ E}$
  * True Qibla Bearing: $\theta_{\text{Qibla}} \approx 291.57^\circ$ ($291^\circ 34'\text{ WNW}$, matching JAKIM `PNG01` official $291^\circ 34' 37''$)
  * Great-Circle Distance: $d \approx 6,739\text{ km}$
  * Local Magnetic Declination (2026): $\delta \approx -0.3^\circ$

### 3.3 True North Conversion (Magnetic Declination)
If using `TYPE_ROTATION_VECTOR` (which outputs magnetic heading $\theta_{\text{mag}}$):
$$\theta_{\text{true}} = \left(\theta_{\text{mag}} + \delta(\phi_U, \lambda_U, h, t) + 360^\circ\right) \bmod 360^\circ$$
where $\delta$ is obtained offline from Android's `android.hardware.GeomagneticField(lat, lng, alt, timestampMs).declination`.  
*(Note: Google's `FusedOrientationProviderClient` outputs heading relative to Magnetic North; verify `headingDegrees` convention on target devices and apply `GeomagneticField.declination` consistently so True North is guaranteed globally.)*

### 3.4 Magnetic Interference Anomaly Detection
Earth's ambient geomagnetic field strength $B_{\text{WMM}}$ varies smoothly by latitude—from $\approx 25\ \mu\text{T}$ near the South Atlantic Anomaly to $\approx 65\ \mu\text{T}$ near the magnetic poles (in Penang/Malaysia, $B_{\text{WMM}} \approx 41.5\ \mu\text{T}$).

At every magnetometer sample $(B_x, B_y, B_z)$ in $\mu\text{T}$, Noon computes:
$$B_{\text{meas}} = \sqrt{B_x^2 + B_y^2 + B_z^2}$$
$$\Delta B = \left|B_{\text{meas}} - B_{\text{WMM}}\right|$$
where $B_{\text{WMM}} = \text{GeomagneticField.fieldStrength} / 1000$ (converting $\text{nT} \rightarrow \mu\text{T}$).

* **Normal Range:** $\Delta B \le 12\ \mu\text{T}$ (healthy ambient geomagnetic field).
* **Elevated Interference:** $12\ \mu\text{T} < \Delta B \le 25\ \mu\text{T}$ (near steel framing, metal table, or mild watch clasp distortion).
* **Severe Magnetic Hijack:** $\Delta B > 25\ \mu\text{T}$ or $B_{\text{meas}} < 18\ \mu\text{T}$ or $B_{\text{meas}} > 80\ \mu\text{T}$ (MagSafe magnet, Milanese strap, speaker, or structural steel column directly corrupting readings).

### 3.5 Jitter-Free Circular Vector Smoothing (Zero Wraparound Spin)
To eliminate needle tremor **without** introducing the $359^\circ \leftrightarrow 0^\circ$ spin bug, smooth the heading in Cartesian unit-vector space with adaptive smoothing factor $\alpha \in [0.12, 0.35]$:

$$u_x[n] = (1 - \alpha)\,u_x[n-1] + \alpha\cos(\theta_{\text{raw}}[n])$$
$$u_y[n] = (1 - \alpha)\,u_y[n-1] + \alpha\sin(\theta_{\text{raw}}[n])$$
$$\theta_{\text{smooth}}[n] = \left(\operatorname{atan2}(u_y[n], u_x[n]) \cdot \frac{180}{\pi} + 360\right) \bmod 360$$

* **Adaptive $\alpha$:** Use $\alpha = 0.35$ when angular velocity is high (fast user rotation = snappy response) and drop to $\alpha = 0.14$ when stationary (rock-steady needle).

### 3.6 Relative Qibla & Celestial Sun Angles
* **Arrow Rotation on Device Dial (relative to top of screen):**
  $$\theta_{\text{dial}} = \left(\theta_{\text{Qibla}} - \theta_{\text{smooth}} + 360^\circ\right) \bmod 360^\circ$$
* **Sun-to-Qibla Fixed Offset (Zero-Magnetometer Mode):**
  $$\Delta\theta_{\text{Sun}\rightarrow K} = \left(\theta_{\text{Qibla}} - \theta_{\text{Sun}}(\phi_U, \lambda_U, t) + 360^\circ\right) \bmod 360^\circ$$
  *(Only valid when solar elevation $e_{\text{Sun}} > 2^\circ$ and $e_{\text{Sun}} < 82^\circ$; when the Sun is directly overhead near solar noon in the tropics, shadow azimuth becomes indeterminate—Noon clearly notifies the user to use Satellite Map mode instead!)*

---

## 4. UI/UX Design Blueprint (Smartphone & Wear OS)

### 4.1 The Sensor Trust State Machine
Both Phone and Wear OS share one transparent, honest state model:

| Trust State | Trigger Conditions | Visual Representation | User Guidance |
|---|---|---|---|
| **HIGH (Emerald Lock)** | $\Delta B \le 12\ \mu\text{T}$ AND $\text{errorCone} \le 12^\circ$ AND $\text{tilt} \le 15^\circ$ AND accuracy $\ge$ `MEDIUM` | Crisp golden Kaaba pointer; narrow $\pm 5^\circ$ glow; turns **Noon Emerald (`#10B981`)** + crisp double-tick haptic when aligned within $\pm 3^\circ$. | *"High Accuracy · True North"* |
| **TILT WARNING (Neutral)** | $\text{tilt} > 15^\circ$ (while magnetic field is healthy) | Center spirit-level bubble drifts outside inner ring and highlights in soft gold. | *"Hold flat for accurate bearing"* |
| **CAUTION (Amber Cone)** | $12 < \Delta B \le 25\ \mu\text{T}$ OR $12^\circ < \text{errorCone} \le 30^\circ$ OR accuracy = `LOW` | Needle softens into an **Amber Uncertainty Wedge** matching the real error width. Lock-on haptic disabled to prevent false confirmation. | *"Mild magnetic drift — calibrate or check Satellite Map"* |
| **COMPROMISED (Red Alert)** | $\Delta B > 25\ \mu\text{T}$ OR $\text{errorCone} > 30^\circ$ OR `SENSOR_STATUS_UNRELIABLE` | Needle dims & freezes with pulsing warning ring; live flux readout (e.g., `94 uT — Magnet Nearby!`). | **Phone:** *"Step away from metal/MagSafe or switch to Satellite Map"* <br> **Watch:** *"Magnetic strap or metal detected — loosen band or open Map on Phone"* |
| **NO COMPASS HARDWARE** | `FEATURE_SENSOR_COMPASS == false` (budget Wear OS watch) | Compass mode gracefully hides; auto-opens **Sun Alignment Dial** (daytime) or **Bearing Card + Open on Phone** (nighttime). | *"This watch has no compass sensor. Use Sun Alignment or open Noon Map on phone."* |

### 4.2 Smartphone Companion UX (3-Tab Seamless Sheet)
Opened from a clean compass icon in Noon's top bar or bottom nav, styled in Midnight Obsidian (`#070B11`), Gold (`#E8C680`), and Emerald (`#10B981`):
1. **Top Segmented Switcher:** `Compass` | `Satellite Map` | `Sun Verify`
2. **Compass Tab:**
   * Minimalist luxury watchmaker's azimuth ring (`N / E / S / W`), golden Kaaba glyph at $\theta_{\text{Qibla}}$, dynamic **Uncertainty Wedge**, and center **Spirit-Level Bubble**.
   * Bottom **Trust Telemetry Pill** (tappable to expand): Shows `291.6° WNW · 6,739 km`, `41.8 µT (Healthy)`, and `Error ±4°`.
   * **Interactive Figure-8 Calibration Drawer:** Slides up smoothly when accuracy drops, showing a 3D infinity loop animation + live progress bar that automatically dismisses the instant sensor accuracy reaches `HIGH`.
   * **Edge Case — Proximity to Makkah:** If distance to Kaaba $< 500\text{ m}$, display a respectful *"You are at Masjid al-Haram"* banner rather than a jumpy GPS compass.
3. **Satellite Map Tab (Magnet-Proof):**
   * Locked **North-Up** high-resolution satellite view zoomed tightly onto the user's building (zoom level `19`–`20`), with a glowing golden geodesic beam originating from the user's blue GPS dot toward the Kaaba.
   * **Drag-to-Refine Pin:** Because indoor GPS can drift $5\text{--}15\text{ m}$ to the next room, users can drag the center crosshair onto their exact corner of the building so the beam aligns cleanly with their room's walls!
4. **Sun Verify Tab (Zero-Sensor & Offline):**
   * Displays the live Sun azimuth arrow + Kaaba arrow locked at their true angular separation $\Delta\theta_{\text{Sun}\rightarrow K}$.
   * Includes a toggle for **"Shadow Mode"** (flips the sun pointer $180^\circ$ so users can lay their phone beside a vertical object's shadow and match it directly).

### 4.3 Wear OS Smartwatch UX (Built for Circular OLED)
* **OLED Bezel Architecture:** Pure `#000000` background. The outer circular bezel acts as the azimuth ring, with the Kaaba emblem gliding smoothly around the perimeter and a curved **Uncertainty Arc** hugging the glass edge.
* **Flat-Wrist Indicator:** A subtle circular dot at the center snaps cleanly into a golden ring when the user holds their forearm horizontal.
* **Magnetic Watch Strap Guard:** Smartwatches suffer uniquely from Milanese loops and magnetic leather straps. When $\Delta B > 25\ \mu\text{T}$ persists for $> 2\text{ seconds}$ on Wear OS, Noon shows a concise wrist prompt: *"Magnet nearby (magnetic strap?) — Tap to verify on Phone Map"*, triggering Android's `RemoteActivityHelper` to launch Noon's Satellite Map directly on the paired phone!
* **Dedicated Qibla Lock-On Haptic (Wear OS):**
  * Must feel distinct from Noon's three prayer-time alerts (`~~~ ~ ~`, `~ ~~~ ~`, `~ ~ ~~~`).
  * **Alignment Tick:** Ultra-crisp double micro-tap `[0, 35, 60, 45]` ms at amplitude `200` with a $1.5\text{-second}$ debounce cooldown so it never buzzes continuously while hovering on the edge.
* **Battery Discipline:** Sensors (`FOP` / `TYPE_ROTATION_VECTOR` / `TYPE_MAGNETIC_FIELD`) are **strictly lifecycle-bound** (`Lifecycle.State.RESUMED`). The instant the user lowers their wrist or exits the Qibla screen, all sensor listeners unregister immediately (`0%` background drain).

---

## 5. Cross-Platform Technical Implementation Plan

### 5.1 Android & Wear OS Sensor Pipeline (Kotlin)
Both the Wear OS app and the Android native module inside the React Native phone app share the exact same **Kotlin Sensor Engine**:

```
┌──────────────────────────────────────────────────────────────────────────┐
│                     NoonCompassEngine (Shared Kotlin)                    │
├──────────────────────────────────────────────────────────────────────────┤
│  1. Orientation Stream (Primary):                                        │
│     • FusedOrientationProviderClient (play-services-location:21.2.0+)    │
│       - Request: OUTPUT_PERIOD_DEFAULT (50 Hz / 20 ms)                   │
│       - Reads: headingDegrees, conservativeHeadingErrorDegrees           │
│     • Automatic Fallback (if GMS FOP unavailable):                       │
│       - SensorManager.TYPE_ROTATION_VECTOR -> getRotationMatrixFromVector│
│                                                                          │
│  2. Parallel Magnetic Diagnostics Stream:                                │
│     • SensorManager.TYPE_MAGNETIC_FIELD (SENSOR_DELAY_UI ~15 Hz)         │
│       - Computes B_meas = sqrt(Bx^2 + By^2 + Bz^2) in uT                 │
│       - Monitors onAccuracyChanged() (HIGH / MEDIUM / LOW / UNRELIABLE)  │
│                                                                          │
│  3. Tilt / Level Diagnostics:                                            │
│     • Extracted from Rotation Quaternion (pitch & roll in degrees)       │
│       - Computes totalTilt = hypot(pitch, roll)                          │
│                                                                          │
│  4. Geodetic & True-North Correction:                                    │
│     • GeomagneticField(lat, lng, alt, now) -> declination & B_wmm (uT)   │
│     • Vincenty / Great-Circle -> qiblaBearingTrue, distanceKm            │
│     • Circular Vector Smoothing -> smoothTrueHeading                     │
│                                                                          │
│  5. Output StateFlow<CompassUiState> (throttled to 30-60 fps for UI)     │
└──────────────────────────────────────────────────────────────────────────┘
```

#### Key Implementation Rules (Avoiding Subtle Bugs)
1. **Never Block Compass-Less Wear OS Watches on Play Store:**
   In `wear/src/main/AndroidManifest.xml`, explicitly mark hardware features as optional:
   ```xml
   <uses-feature android:name="android.hardware.sensor.compass" android:required="false" />
   <uses-feature android:name="android.hardware.sensor.gyroscope" android:required="false" />
   ```
   Then verify at runtime via `packageManager.hasSystemFeature(PackageManager.FEATURE_SENSOR_COMPASS)`.
2. **Thread Safety with FOP:**
   `FusedOrientationProviderClient.requestOrientationUpdates(request, executor, listener)` delivers callbacks on a background `Executor`. Update a `MutableStateFlow` safely and collect it on `Dispatchers.Main` via `collectAsStateWithLifecycle()`.
3. **Screen Rotation Handling (Phone):**
   Lock the Qibla Compass screen to `portrait` orientation (`screenOrientation="portrait"`) or dynamically remap axes based on `display.rotation` (`ROTATION_0`, `ROTATION_90`, etc.) so landscape rotation never offsets the Qibla by $90^\circ$.
4. **Coordinate Freshness & Fallback:**
   Fetch current GPS coordinates via `FusedLocationProviderClient.getCurrentLocation(PRIORITY_HIGH_ACCURACY)` when opening Qibla, while immediately seeding the UI from Noon's cached zone coordinates so there is zero cold-start blank screen. (Even a $10\text{ km}$ coordinate lag shifts Qibla bearing by $< 0.08^\circ$, whereas Satellite Map mode needs fresh high-accuracy GPS to place the dot on the right building!)

### 5.2 Smartphone Bridge (React Native / Expo + TypeScript)
Why **not** use an off-the-shelf npm compass package?
* Most npm compass libraries (like `react-native-compass-heading`) return a single integer `heading` and hardcode `accuracy: 1` on Android—**throwing away** `FusedOrientationProviderClient`'s error cone, raw magnetic flux magnitude ($\mu\text{T}$), and pitch/roll tilt!
* **Recommended Solution:** Build a compact **Expo Native Module (`modules/noon-compass`)** (~150 lines of Kotlin for Android, ~120 lines of Swift `CoreLocation` + `CoreMotion` for future iOS) that emits a rich typed telemetry packet to TypeScript:

```typescript
export interface NoonCompassTelemetry {
  trueHeadingDeg: number;           // Smoothed True North heading [0, 360)
  qiblaBearingDeg: number;          // True Qibla azimuth [0, 360)
  relativeQiblaDeg: number;         // Dial rotation delta [0, 360)
  distanceToKaabaKm: number;        // Great-circle distance
  errorConeDeg: number;             // FOP conservative error [0, 180]
  measuredFluxUt: number;           // Live |B| in microtesla
  expectedFluxUt: number;           // Local WMM field strength in microtesla
  tiltDeg: number;                  // Deviation from flat horizontal
  sensorAccuracy: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNRELIABLE';
  trustLevel: 'HIGH' | 'TILT_WARN' | 'CAUTION' | 'COMPROMISED' | 'NO_HARDWARE';
  sunAzimuthDeg: number | null;     // Null if sun elevation <= 2° or >= 82°
  sunElevationDeg: number;
}
```

* Render the compass dial at buttery-smooth **60fps** using **React Native Reanimated (`useSharedValue`) + React Native SVG / Skia**, updating transforms on the UI thread without React re-renders.

### 5.3 Wear OS Native Implementation (Kotlin + Jetpack Compose)
* **Module Structure inside `/wear`:**
  * `data/compass/WearCompassRepository.kt` — Wraps `FusedOrientationProviderClient` + `SensorManager` (`TYPE_MAGNETIC_FIELD` & `TYPE_ROTATION_VECTOR` fallback) into a lifecycle-safe `callbackFlow`.
  * `domain/qibla/QiblaGeodesy.kt` — Pure Kotlin Vincenty/Great-Circle azimuth, distance, and `GeomagneticField` declination calculator (100% unit-testable).
  * `domain/qibla/SolarAzimuthEngine.kt` — Lightweight NOAA/SPA solar azimuth & elevation calculator for offline Sun Alignment mode.
  * `ui/qibla/QiblaScreen.kt` — Pure `#000000` Compose `Canvas` drawing the circular bezel dial, Uncertainty Arc, center spirit-level bubble, and lock-on emerald glow.
  * `ui/qibla/QiblaHaptics.kt` — Debounced alignment micro-tick via `VibratorManager`.
  * `sync/PhoneMapHandoff.kt` — Uses `androidx.wear.remote.interactions.RemoteActivityHelper` to open Noon's Satellite Map tab on the paired phone with one tap when watch interference is severe.
* **Tile Quick-Launch:** Add a subtle compass shortcut chip on Noon's **Next Prayer Tile** (or optional dedicated Qibla complication/launcher icon) so users can jump straight to Qibla in one tap from the wrist.

### 5.4 Google Cloud ($300 Credit) Cost Impact: Still \$0.00/Month!
Adding this entire precision Qibla system adds **zero recurring cloud costs**:

| Component | GCP / External Service | Monthly Cost | Critical Billing Guardrail |
|---|---|---|---|
| **Sensor Fusion & Declination** | On-device `FOP` + `GeomagneticField` | **\$0.00** | 100% offline on device. |
| **Qibla & Solar Math** | On-device Kotlin / TypeScript | **\$0.00** | 100% offline on device. |
| **Satellite Rooftop Map** | **Google Maps SDK for Android/iOS** (`Maps SDK` SKU) | **\$0.00 (Unlimited)** | **CRITICAL:** Do **NOT** configure a Cloud-based **Map ID** (which bills under the `Dynamic Maps` SKU after 10k loads/mo). Use standard `MAP_TYPE_HYBRID` / `MAP_TYPE_SATELLITE` or local raw JSON styling only. |
| **Zero-Billing Open Alternative** | **MapLibre Native + OpenStreetMap / Esri Tiles** | **\$0.00** | Optional fallback if you prefer zero Google Maps API keys altogether. |

---

## 6. Field Verification & QA Test Protocol (Before Release)

Never trust an emulator for compass features. Before shipping Noon's Qibla module, execute this **6-scenario real-world validation checklist**:

1. **Ground-Truth Benchmark (Known Mihrab / JAKIM Check):**
   * Stand outdoors in an open space (e.g., open carpark in Bayan Lepas, Penang) away from cars/power lines.
   * Verify Noon displays $\theta_{\text{Qibla}} \approx 291.6^\circ$ ($291^\circ 34'$), $B_{\text{meas}} \approx 40\text{--}43\ \mu\text{T}$, `HIGH` trust, and aligns within $\pm 3^\circ$ of both a calibrated physical Mosque mihrab and Noon's own **Satellite Rooftop Line**.
2. **Magnetic Hijack Stress Test (Phone & Watch):**
   * Bring a **MagSafe wallet/charger** close to the phone and attach a **magnetic Milanese band** to the Wear OS watch.
   * **Pass Criteria:** Within $1\text{ second}$, $|\Delta B|$ triggers `COMPROMISED`, the Uncertainty Cone widens, lock-on haptics are suppressed, and the remediation banner (*"Magnet nearby — switch to Satellite Map"*) appears.
3. **High-Rise Indoor Rebar Test:**
   * Walk inside a reinforced-concrete condo or elevator lobby where raw compasses skew by $30^\circ+$.
   * **Pass Criteria:** User can tap `Satellite Map`, drag the crosshair to their room corner, and identify the exact wall/window direction in $< 5\text{ seconds}$ regardless of magnetic distortion.
4. **North Wraparound & Tilt Stress Test:**
   * Spin $360^\circ$ rapidly across $359^\circ \leftrightarrow 0^\circ$ North while pitching the phone/watch from $0^\circ$ flat to $45^\circ$ upright.
   * **Pass Criteria:** Zero backward dial whip across North; Spirit-Level warning triggers cleanly above $15^\circ$ tilt.
5. **Sun Alignment Cross-Check:**
   * At ~4:30 PM on a sunny afternoon outdoors, switch to `Sun Verify`, point the Sun icon at the Sun (or align with a vertical stick's shadow), and verify the Kaaba marker matches the Satellite Map beam within $\pm 3^\circ$.
6. **Hardware Absence & Battery Test:**
   * Test on a Wear OS emulator with magnetometer disabled $\rightarrow$ verify clean fallback to Sun Alignment + Phone Handoff with zero crashes.
   * Leave Qibla screen, turn wrist off, and verify in Android Studio **Energy Profiler** that sensor wake-locks drop to `0` immediately upon `onPause()`.

---

## 7. Phased Rollout Integration (Fitting Into Noon's Roadmap)

To keep your MVP shipping fast without delaying core prayer times & haptics:

* **Phase 2.5 (Sprint A — 1 Week): Core Math & Honest Sensor Engine**
  * Implement shared `QiblaGeodesy.kt` + `SolarAzimuthEngine.kt` + `WearCompassRepository.kt` (`FOP` + `TYPE_MAGNETIC_FIELD` flux guard + `GeomagneticField`).
  * Unit test against 10 global cities (Penang `291.6°`, KL `292.6°`, Jakarta `295.1°`, London `119.0°`, New York `58.5°`, Tokyo `293.0°`, Sydney `277.5°`, Cape Town `23.0°`, Makkah proximity edge case).
* **Phase 3.5 (Sprint B — 1 Week): Smartphone Triple-Truth UI**
  * Build Expo `NoonCompassModule` + Reanimated Honest Compass UI (Uncertainty Wedge, Spirit Level, Figure-8 Calibrator).
  * Add **Satellite Rooftop Map** (North-up + draggable room crosshair + golden geodesic beam) and **Sun/Shadow Verify** tab.
* **Phase 3.6 (Sprint C — 4 Days): Wear OS Watch Qibla & Phone Handoff**
  * Build circular OLED Watch Qibla screen with bezel Uncertainty Arc, Magnetic Strap Detector, alignment micro-tick haptic, and one-tap `RemoteActivityHelper` Phone Map handoff.