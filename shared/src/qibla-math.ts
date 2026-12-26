/**
 * Noon (نٓ) — Honest Compass & Triple-Truth Qibla Geodetic Engine (Pure TypeScript).
 *
 * Mirrored 1:1 in Kotlin (`wear-os/.../QiblaGeodesy.kt` and `mobile/modules/noon-compass`).
 * Zero external dependencies, 100% offline, deterministic & unit-testable.
 */

export const KAABA_COORDS = {
  lat: 21.422487,
  lng: 39.826206,
} as const;

export type CompassSensorAccuracy = "HIGH" | "MEDIUM" | "LOW" | "UNRELIABLE";

export type CompassTrustLevel =
  | "HIGH"
  | "TILT_WARN"
  | "CAUTION"
  | "COMPROMISED"
  | "NO_HARDWARE";

export interface QiblaGeodesyResult {
  /** Authoritative True North forward azimuth in [0, 360) via WGS-84 Vincenty inverse. */
  bearingDeg: number;
  /** Ellipsoidal distance to Kaaba in kilometers. */
  distanceKm: number;
  /** 8-point cardinal octant ("N", "NE", "E", "SE", "S", "SW", "W", "NW" or 16-point "WNW"). */
  cardinal: string;
  /** Formatted DMS string e.g. "291° 34'". */
  dmsLabel: string;
  /** True when user is within 500 m of Masjid al-Haram. */
  isNearKaaba: boolean;
}

export interface IstiwaAzamResult {
  /** True only on genuine zenith days when the Sun is above the user's horizon at Kaaba solar noon. */
  isActive: boolean;
  /** Exact HH:mm time in the user's local clock (`timeZone`). */
  localTimeLabel: string;
  /** Exact UTC instant of Kaaba solar zenith. */
  utcInstant: Date;
  /** Solar elevation at Kaaba at that instant (~89.7°..90.0°). */
  kaabaElevationDeg: number;
  /** Solar elevation at the user's location at that exact instant. */
  userSunElevationDeg: number;
}

export interface SolarPositionResult {
  /** Sun's True North azimuth in [0, 360). */
  azimuthDeg: number;
  /** Shadow direction opposite the sun: (azimuth + 180) mod 360. */
  shadowAzimuthDeg: number;
  /** Sun altitude above horizon in degrees (-90..+90). */
  elevationDeg: number;
  /** Fixed clockwise angle from Sun pointer to Kaaba pointer on the dial. */
  sunToQiblaOffsetDeg: number;
  /** Fixed clockwise angle from Shadow line to Kaaba pointer on the dial. */
  shadowToQiblaOffsetDeg: number;
  /** True when 2° < elevation < 82° (sharp usable sun/shadow direction). */
  isUsable: boolean;
  /** True when elevation >= 82° (tropical solar noon — shadow indeterminate). */
  isOverheadZenith: boolean;
  /** True when elevation <= 2° (night or horizon occluded). */
  isNightOrLow: boolean;
  /** True during Istiwa A'zam (Sun directly over Kaaba: May 27–29 / July 15–17). */
  isIstiwaAzamSeason: boolean;
}

export interface CompassTrustInput {
  hasMagnetometer: boolean;
  measuredFluxUt: number;
  expectedFluxUt: number;
  errorConeDeg: number;
  tiltDeg: number;
  sensorAccuracy: CompassSensorAccuracy;
}

export interface CompassTrustEvaluation {
  trustLevel: CompassTrustLevel;
  fluxDeltaUt: number;
  effectiveErrorConeDeg: number;
  isMagneticAnomaly: boolean;
  isTilted: boolean;
  canFireLockHaptic: boolean;
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export function normalizeDegrees(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

/** Shortest signed angular delta from `fromDeg` to `toDeg` in (-180, +180]. */
export function shortestAngleDeltaDeg(fromDeg: number, toDeg: number): number {
  let diff = ((toDeg - fromDeg + 540) % 360) - 180;
  if (diff <= -180) diff += 360;
  return diff;
}

const COMPASS_16 = [
  "N",
  "NNE",
  "NE",
  "ENE",
  "E",
  "ESE",
  "SE",
  "SSE",
  "S",
  "SSW",
  "SW",
  "WSW",
  "W",
  "WNW",
  "NW",
  "NNW",
] as const;

export function degreesToCardinal16(deg: number): string {
  const norm = normalizeDegrees(deg);
  const idx = Math.round(norm / 22.5) % 16;
  return COMPASS_16[idx] ?? "N";
}

export function formatDegreesMinutes(deg: number): string {
  const norm = normalizeDegrees(deg);
  const d = Math.floor(norm);
  const m = Math.round((norm - d) * 60);
  if (m === 60) {
    return `${(d + 1) % 360}° 00'`;
  }
  return `${d}° ${String(m).padStart(2, "0")}'`;
}

/**
 * Computes WGS-84 ellipsoidal forward azimuth (True Qibla) and distance to the Kaaba
 * using Vincenty's inverse formula, with spherical great-circle fallback for antipodal points.
 */
export function computeQiblaGeodesy(
  userLatDeg: number,
  userLngDeg: number
): QiblaGeodesyResult {
  // WGS-84 ellipsoid constants
  const a = 6378137.0;
  const f = 1 / 298.257223563;
  const b = (1 - f) * a;

  const phi1 = userLatDeg * DEG_TO_RAD;
  const phi2 = KAABA_COORDS.lat * DEG_TO_RAD;
  const L = (KAABA_COORDS.lng - userLngDeg) * DEG_TO_RAD;

  // Coincident check
  if (Math.abs(phi1 - phi2) < 1e-9 && Math.abs(L) < 1e-9) {
    return {
      bearingDeg: 0,
      distanceKm: 0,
      cardinal: "N",
      dmsLabel: "0° 00'",
      isNearKaaba: true,
    };
  }

  const U1 = Math.atan((1 - f) * Math.tan(phi1));
  const U2 = Math.atan((1 - f) * Math.tan(phi2));
  const sinU1 = Math.sin(U1);
  const cosU1 = Math.cos(U1);
  const sinU2 = Math.sin(U2);
  const cosU2 = Math.cos(U2);

  let lambda = L;
  let sinSigma = 0;
  let cosSigma = 0;
  let sigma = 0;
  let cosSqAlpha = 0;
  let cos2SigmaM = 0;
  let converged = false;

  for (let iter = 0; iter < 100; iter++) {
    const sinLambda = Math.sin(lambda);
    const cosLambda = Math.cos(lambda);
    const term1 = cosU2 * sinLambda;
    const term2 = cosU1 * sinU2 - sinU1 * cosU2 * cosLambda;
    sinSigma = Math.hypot(term1, term2);
    if (sinSigma === 0) {
      converged = true;
      break;
    }
    cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosLambda;
    sigma = Math.atan2(sinSigma, cosSigma);
    const sinAlpha = (cosU1 * cosU2 * sinLambda) / sinSigma;
    cosSqAlpha = 1 - sinAlpha * sinAlpha;
    cos2SigmaM =
      cosSqAlpha !== 0 ? cosSigma - (2 * sinU1 * sinU2) / cosSqAlpha : 0;
    const C = (f / 16) * cosSqAlpha * (4 + f * (4 - 3 * cosSqAlpha));
    const prevLambda = lambda;
    lambda =
      L +
      (1 - C) *
        f *
        sinAlpha *
        (sigma +
          C *
            sinSigma *
            (cos2SigmaM +
              C * cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM)));
    if (Math.abs(lambda - prevLambda) < 1e-12) {
      converged = true;
      break;
    }
  }

  let bearingDeg: number;
  let distanceKm: number;

  if (converged && sinSigma > 0) {
    const uSq = (cosSqAlpha * (a * a - b * b)) / (b * b);
    const A =
      1 + (uSq / 16384) * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
    const B = (uSq / 1024) * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
    const deltaSigma =
      B *
      sinSigma *
      (cos2SigmaM +
        (B / 4) *
          (cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM) -
            (B / 6) *
              cos2SigmaM *
              (-3 + 4 * sinSigma * sinSigma) *
              (-3 + 4 * cos2SigmaM * cos2SigmaM)));
    distanceKm = (b * A * (sigma - deltaSigma)) / 1000;
    const fwdRad = Math.atan2(
      cosU2 * Math.sin(lambda),
      cosU1 * sinU2 - sinU1 * cosU2 * Math.cos(lambda)
    );
    bearingDeg = normalizeDegrees(fwdRad * RAD_TO_DEG);
  } else {
    // Antipodal spherical fallback
    const y = Math.sin(L);
    const x = Math.cos(phi1) * Math.tan(phi2) - Math.sin(phi1) * Math.cos(L);
    bearingDeg = normalizeDegrees(Math.atan2(y, x) * RAD_TO_DEG);
    const dLat = phi2 - phi1;
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(phi1) * Math.cos(phi2) * Math.sin(L / 2) ** 2;
    distanceKm = 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  return {
    bearingDeg: Number(bearingDeg.toFixed(2)),
    distanceKm: Number(distanceKm.toFixed(2)),
    cardinal: degreesToCardinal16(bearingDeg),
    dmsLabel: formatDegreesMinutes(bearingDeg),
    isNearKaaba: distanceKm < 0.5,
  };
}

/**
 * Cartesian 2D unit-vector exponential smoother preventing 359° <-> 0° wraparound whip.
 * Adapts alpha automatically: faster response on intentional turns, steady lock when held still.
 */
export function smoothCircularHeading(
  prevState: { ux: number; uy: number } | null,
  rawHeadingDeg: number,
  overrideAlpha?: number
): { ux: number; uy: number; smoothDeg: number } {
  const rad = normalizeDegrees(rawHeadingDeg) * DEG_TO_RAD;
  const rx = Math.cos(rad);
  const ry = Math.sin(rad);

  if (!prevState || (prevState.ux === 0 && prevState.uy === 0)) {
    return { ux: rx, uy: ry, smoothDeg: normalizeDegrees(rawHeadingDeg) };
  }

  const prevDeg = normalizeDegrees(Math.atan2(prevState.uy, prevState.ux) * RAD_TO_DEG);
  const delta = Math.abs(shortestAngleDeltaDeg(prevDeg, rawHeadingDeg));
  const alpha =
    overrideAlpha ?? (delta > 12 ? 0.35 : delta > 4 ? 0.24 : 0.14);

  const ux = (1 - alpha) * prevState.ux + alpha * rx;
  const uy = (1 - alpha) * prevState.uy + alpha * ry;
  const mag = Math.hypot(ux, uy) || 1;
  const nx = ux / mag;
  const ny = uy / mag;
  const smoothDeg = normalizeDegrees(Math.atan2(ny, nx) * RAD_TO_DEG);
  return { ux: nx, uy: ny, smoothDeg };
}

/** Internal NOAA solar declination (deg) and Equation of Time (min) for an exact UTC instant. */
function computeSolarDeclinationAndEot(date: Date): {
  declinationDeg: number;
  declinationRad: number;
  eqOfTimeMin: number;
} {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const jc = (jd - 2451545.0) / 36525.0;

  const geomMeanLongSunDeg = normalizeDegrees(
    280.46646 + jc * (36000.76983 + jc * 0.0003032)
  );
  const geomMeanAnomSunDeg = 357.52911 + jc * (35999.05029 - 0.0001537 * jc);
  const eccentEarthOrbit = 0.016708634 - jc * (0.000042037 + 0.0000001267 * jc);
  const sunEqOfCtr =
    Math.sin(geomMeanAnomSunDeg * DEG_TO_RAD) *
      (1.914602 - jc * (0.004817 + 0.000014 * jc)) +
    Math.sin(2 * geomMeanAnomSunDeg * DEG_TO_RAD) * (0.019993 - 0.000101 * jc) +
    Math.sin(3 * geomMeanAnomSunDeg * DEG_TO_RAD) * 0.000289;

  const sunTrueLongDeg = geomMeanLongSunDeg + sunEqOfCtr;
  const omega = 125.04 - 1934.136 * jc;
  const sunAppLongDeg =
    sunTrueLongDeg - 0.00569 - 0.00478 * Math.sin(omega * DEG_TO_RAD);

  const meanObliqEclipticDeg =
    23 +
    (26 + (21.448 - jc * (46.815 + jc * (0.00059 - jc * 0.001813))) / 60) / 60;
  const obliqCorrDeg =
    meanObliqEclipticDeg + 0.00256 * Math.cos(omega * DEG_TO_RAD);

  const declinationRad = Math.asin(
    Math.sin(obliqCorrDeg * DEG_TO_RAD) * Math.sin(sunAppLongDeg * DEG_TO_RAD)
  );

  const varY = Math.tan((obliqCorrDeg / 2) * DEG_TO_RAD) ** 2;
  const eqOfTimeMin =
    4 *
    RAD_TO_DEG *
    (varY * Math.sin(2 * geomMeanLongSunDeg * DEG_TO_RAD) -
      2 * eccentEarthOrbit * Math.sin(geomMeanAnomSunDeg * DEG_TO_RAD) +
      4 *
        eccentEarthOrbit *
        varY *
        Math.sin(geomMeanAnomSunDeg * DEG_TO_RAD) *
        Math.cos(2 * geomMeanLongSunDeg * DEG_TO_RAD) -
      0.5 * varY * varY * Math.sin(4 * geomMeanLongSunDeg * DEG_TO_RAD) -
      1.25 *
        eccentEarthOrbit *
        eccentEarthOrbit *
        Math.sin(2 * geomMeanAnomSunDeg * DEG_TO_RAD));

  return {
    declinationDeg: declinationRad * RAD_TO_DEG,
    declinationRad,
    eqOfTimeMin,
  };
}

function formatLocalHhmm(date: Date, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    const h = parts.find((p) => p.type === "hour")?.value ?? "00";
    const m = parts.find((p) => p.type === "minute")?.value ?? "00";
    return `${h}:${m}`;
  } catch {
    return date.toISOString().slice(11, 16);
  }
}

/**
 * Computes Istiwa A'zam (Sun directly over the Kaaba) astronomically from the
 * Sun's declination and Equation of Time at the Kaaba (21.422487°N, 39.826206°E).
 *
 * Returns `null` except on the exact zenith days (|declination - 21.4225°| <= 0.28°,
 * i.e. May 27-28 and Jul 15-16 depending on leap year) AND only when the Sun is
 * genuinely above the user's horizon (> 2°) at that instant.
 */
export function computeIstiwaAzam(
  userLatDeg: number,
  userLngDeg: number,
  date: Date = new Date(),
  timeZone = "UTC"
): IstiwaAzamResult | null {
  // Determine the user's local calendar date so we check Kaaba transit for that day
  let y = date.getUTCFullYear();
  let m = date.getUTCMonth() + 1;
  let d = date.getUTCDate();
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    y = Number(parts.find((p) => p.type === "year")?.value ?? y);
    m = Number(parts.find((p) => p.type === "month")?.value ?? m);
    d = Number(parts.find((p) => p.type === "day")?.value ?? d);
  } catch {
    // Keep UTC calendar date fallback
  }

  // Iteratively refine exact solar noon at the Kaaba's longitude
  const dayStartUtcMs = Date.UTC(y, m - 1, d, 0, 0, 0, 0);
  let utcMinutes = 720 - 4 * KAABA_COORDS.lng;
  let solarState = computeSolarDeclinationAndEot(
    new Date(dayStartUtcMs + utcMinutes * 60_000)
  );
  for (let iter = 0; iter < 2; iter += 1) {
    utcMinutes = 720 - 4 * KAABA_COORDS.lng - solarState.eqOfTimeMin;
    solarState = computeSolarDeclinationAndEot(
      new Date(dayStartUtcMs + utcMinutes * 60_000)
    );
  }

  const declinationDiff = Math.abs(solarState.declinationDeg - KAABA_COORDS.lat);
  // 0.28° (~1 solar disc radius): captures the exact Istiwa A'zam zenith days only
  if (declinationDiff > 0.28) {
    return null;
  }

  const utcInstant = new Date(Math.round(dayStartUtcMs + utcMinutes * 60_000));
  const kaabaElevationDeg = Number((90 - declinationDiff).toFixed(2));

  // Verify the Sun is actually above the horizon at the user's location at that moment
  const userLatRad = userLatDeg * DEG_TO_RAD;
  const userSolarTimeMin =
    (((utcMinutes + solarState.eqOfTimeMin + 4 * userLngDeg) % 1440) + 1440) %
    1440;
  const userHaDeg =
    userSolarTimeMin / 4 < 0
      ? userSolarTimeMin / 4 + 180
      : userSolarTimeMin / 4 - 180;
  const cosUserZenith = Math.max(
    -1,
    Math.min(
      1,
      Math.sin(userLatRad) * Math.sin(solarState.declinationRad) +
        Math.cos(userLatRad) *
          Math.cos(solarState.declinationRad) *
          Math.cos(userHaDeg * DEG_TO_RAD)
    )
  );
  const userSunElevationDeg = Number(
    (90 - Math.acos(cosUserZenith) * RAD_TO_DEG).toFixed(1)
  );

  if (userSunElevationDeg <= 2) {
    return null;
  }

  return {
    isActive: true,
    localTimeLabel: formatLocalHhmm(utcInstant, timeZone),
    utcInstant,
    kaabaElevationDeg,
    userSunElevationDeg,
  };
}

/**
 * Lightweight NOAA Solar Position Algorithm (accuracy ~0.05° through 2050, 100% offline).
 */
export function computeSolarPosition(
  latDeg: number,
  lngDeg: number,
  date: Date = new Date(),
  qiblaBearingDeg?: number,
  timeZone?: string
): SolarPositionResult {
  const { declinationRad: sunDeclinRad, eqOfTimeMin } =
    computeSolarDeclinationAndEot(date);

  const utcMinutes =
    date.getUTCHours() * 60 +
    date.getUTCMinutes() +
    date.getUTCSeconds() / 60;
  const trueSolarTimeMin = (((utcMinutes + eqOfTimeMin + 4 * lngDeg) % 1440) + 1440) % 1440;
  const hourAngleDeg =
    trueSolarTimeMin / 4 < 0 ? trueSolarTimeMin / 4 + 180 : trueSolarTimeMin / 4 - 180;

  const latRad = latDeg * DEG_TO_RAD;
  const haRad = hourAngleDeg * DEG_TO_RAD;

  const cosZenith = Math.max(
    -1,
    Math.min(
      1,
      Math.sin(latRad) * Math.sin(sunDeclinRad) +
        Math.cos(latRad) * Math.cos(sunDeclinRad) * Math.cos(haRad)
    )
  );
  const zenithRad = Math.acos(cosZenith);
  const elevationDeg = 90 - zenithRad * RAD_TO_DEG;

  const denom = Math.cos(latRad) * Math.sin(zenithRad);
  let azimuthDeg = 180;
  if (Math.abs(denom) > 1e-6) {
    const cosAz = Math.max(
      -1,
      Math.min(
        1,
        (Math.sin(latRad) * cosZenith - Math.sin(sunDeclinRad)) / denom
      )
    );
    const baseAz = Math.acos(cosAz) * RAD_TO_DEG;
    azimuthDeg =
      hourAngleDeg > 0
        ? normalizeDegrees(baseAz + 180)
        : normalizeDegrees(540 - baseAz);
  }

  const shadowAzimuthDeg = normalizeDegrees(azimuthDeg + 180);
  const qibla = qiblaBearingDeg ?? computeQiblaGeodesy(latDeg, lngDeg).bearingDeg;
  const sunToQiblaOffsetDeg = normalizeDegrees(qibla - azimuthDeg);
  const shadowToQiblaOffsetDeg = normalizeDegrees(qibla - shadowAzimuthDeg);

  const istiwa = computeIstiwaAzam(latDeg, lngDeg, date, timeZone ?? "UTC");

  return {
    azimuthDeg: Number(azimuthDeg.toFixed(1)),
    shadowAzimuthDeg: Number(shadowAzimuthDeg.toFixed(1)),
    elevationDeg: Number(elevationDeg.toFixed(1)),
    sunToQiblaOffsetDeg: Number(sunToQiblaOffsetDeg.toFixed(1)),
    shadowToQiblaOffsetDeg: Number(shadowToQiblaOffsetDeg.toFixed(1)),
    isUsable: elevationDeg > 2 && elevationDeg < 82,
    isOverheadZenith: elevationDeg >= 82,
    isNightOrLow: elevationDeg <= 2,
    isIstiwaAzamSeason: istiwa !== null,
  };
}

/**
 * Evaluates Noon's Honest Compass 5-state Sensor Trust Machine.
 * Never shows false emerald certainty when magnetic flux or tilt compromises physics.
 */
export function resolveCompassTrustState(
  input: CompassTrustInput
): CompassTrustEvaluation {
  if (!input.hasMagnetometer) {
    return {
      trustLevel: "NO_HARDWARE",
      fluxDeltaUt: 0,
      effectiveErrorConeDeg: 180,
      isMagneticAnomaly: false,
      isTilted: false,
      canFireLockHaptic: false,
    };
  }

  const expected = input.expectedFluxUt > 10 ? input.expectedFluxUt : 42;
  const fluxDeltaUt = Math.abs(input.measuredFluxUt - expected);
  const severeFlux =
    fluxDeltaUt > 25 ||
    input.measuredFluxUt < 18 ||
    input.measuredFluxUt > 80;
  const elevatedFlux = fluxDeltaUt > 12;
  const isTilted = input.tiltDeg > 15;

  // Dynamic uncertainty half-angle reflects both FOP error and live magnetic distortion
  const fluxConeContribution = Math.min(45, Math.max(0, (fluxDeltaUt - 8) * 1.4));
  const baseCone = Math.max(4, Math.min(90, input.errorConeDeg));
  const effectiveErrorConeDeg = Number(
    Math.min(90, Math.max(baseCone, baseCone + fluxConeContribution)).toFixed(1)
  );

  if (
    severeFlux ||
    input.errorConeDeg > 30 ||
    input.sensorAccuracy === "UNRELIABLE"
  ) {
    return {
      trustLevel: "COMPROMISED",
      fluxDeltaUt: Number(fluxDeltaUt.toFixed(1)),
      effectiveErrorConeDeg: Math.max(32, effectiveErrorConeDeg),
      isMagneticAnomaly: true,
      isTilted,
      canFireLockHaptic: false,
    };
  }

  if (
    elevatedFlux ||
    input.errorConeDeg > 12 ||
    input.sensorAccuracy === "LOW"
  ) {
    return {
      trustLevel: "CAUTION",
      fluxDeltaUt: Number(fluxDeltaUt.toFixed(1)),
      effectiveErrorConeDeg: Math.max(14, effectiveErrorConeDeg),
      isMagneticAnomaly: elevatedFlux,
      isTilted,
      canFireLockHaptic: false,
    };
  }

  if (isTilted) {
    return {
      trustLevel: "TILT_WARN",
      fluxDeltaUt: Number(fluxDeltaUt.toFixed(1)),
      effectiveErrorConeDeg,
      isMagneticAnomaly: false,
      isTilted: true,
      canFireLockHaptic: false,
    };
  }

  return {
    trustLevel: "HIGH",
    fluxDeltaUt: Number(fluxDeltaUt.toFixed(1)),
    effectiveErrorConeDeg: Math.min(12, effectiveErrorConeDeg),
    isMagneticAnomaly: false,
    isTilted: false,
    canFireLockHaptic: true,
  };
}
