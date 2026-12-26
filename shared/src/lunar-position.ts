/**
 * Moon position for Noon's "Moon" Qiblat mode and the notification's real moon.
 * Pure TypeScript, offline, no dependencies. Truncated Meeus (ch. 47/48).
 * Checked against PyEphem values in design/noon-2/data/moon-test-values.json.
 */
const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
const norm = (d: number) => ((d % 360) + 360) % 360;
const sin = (d: number) => Math.sin(d * D2R);
const cos = (d: number) => Math.cos(d * D2R);

export type MoonAvailability = "usable" | "below_horizon" | "too_low" | "overhead";

/** Below this, trees and buildings usually hide the moon. */
export const MOON_MIN_ALTITUDE_DEG = 10;
/** Above this, small aiming errors turn into large direction errors. */
export const MOON_MAX_ALTITUDE_DEG = 75;

export interface LunarPositionResult {
  /** True-north azimuth, 0..360. */
  azimuthDeg: number;
  /** Altitude above the horizon as seen from the user's place (parallax applied, no refraction). */
  altitudeDeg: number;
  /** Lit part of the disc, 0..1. */
  litFraction: number;
  /** Direction of the bright side on the sky, clockwise from straight up, 0..360. */
  brightSideDeg: number;
  /** Clockwise angle from the Moon marker to the Qiblat line on the dial, 0..360. */
  moonToQiblaOffsetDeg: number;
  availability: MoonAvailability;
}

// Longitude (1e-6 deg) and distance (1e-3 km) terms: D, M, M', F, sinL, cosR
const LR: ReadonlyArray<readonly number[]> = [
  [0, 0, 1, 0, 6288774, -20905355], [2, 0, -1, 0, 1274027, -3699111],
  [2, 0, 0, 0, 658314, -2955968], [0, 0, 2, 0, 213618, -569925],
  [0, 1, 0, 0, -185116, 48888], [0, 0, 0, 2, -114332, -3149],
  [2, 0, -2, 0, 58793, 246158], [2, -1, -1, 0, 57066, -152138],
  [2, 0, 1, 0, 53322, -170733], [2, -1, 0, 0, 45758, -204586],
  [0, 1, -1, 0, -40923, -129620], [1, 0, 0, 0, -34720, 108743],
  [0, 1, 1, 0, -30383, 104755], [2, 0, 0, -2, 15327, 10321],
  [0, 0, 1, 2, -12528, 0], [0, 0, 1, -2, 10980, 79661],
  [4, 0, -1, 0, 10675, -34782], [0, 0, 3, 0, 10034, -23210],
  [4, 0, -2, 0, 8548, -21636], [2, 1, -1, 0, -7888, 24208],
  [2, 1, 0, 0, -6766, 30824], [1, 0, -1, 0, -5163, -8379],
  [1, 1, 0, 0, 4987, -16675], [2, -1, 1, 0, 4036, -12831],
  [2, 0, 2, 0, 3994, -10445], [4, 0, 0, 0, 3861, -11650],
];
// Latitude (1e-6 deg) terms: D, M, M', F, sinB
const B: ReadonlyArray<readonly number[]> = [
  [0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693],
  [2, 0, 0, -1, 173237], [2, 0, -1, 1, 55413], [2, 0, -1, -1, 46271],
  [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198], [2, 0, 1, -1, 9266],
  [0, 0, 2, -1, 8822], [2, -1, 0, -1, 8216], [2, 0, -2, -1, 4324],
  [2, 0, 1, 1, 4200], [2, 1, 0, -1, -3359], [2, -1, -1, 1, 2463],
  [2, -1, 0, 1, 2211], [2, -1, -1, -1, 2065], [0, 1, -1, -1, -1870],
];

export function computeLunarPosition(
  latDeg: number,
  lngDeg: number,
  date: Date,
  qiblaBearingDeg: number = 0
): LunarPositionResult {
  const jdUt = date.getTime() / 86400000 + 2440587.5;
  const jde = jdUt + 69.2 / 86400; // UT -> TT, good enough through the 2030s
  const T = (jde - 2451545) / 36525;
  const Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * T * T;
  const D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T * T;
  const M = 357.5291092 + 35999.0502909 * T - 0.0001536 * T * T;
  const Mp = 134.9633964 + 477198.8675055 * T + 0.0087414 * T * T;
  const F = 93.272095 + 483202.0175233 * T - 0.0036539 * T * T;
  const E = 1 - 0.002516 * T;
  const ecc = (m: number) => (m === 0 ? 1 : E ** Math.abs(m));

  let sl = 0;
  let sr = 0;
  for (const [d, m, mp, f, l, r] of LR as number[][]) {
    const a = d! * D + m! * M + mp! * Mp + f! * F;
    sl += l! * ecc(m!) * sin(a);
    sr += r! * ecc(m!) * cos(a);
  }
  let sb = 0;
  for (const [d, m, mp, f, b] of B as number[][]) {
    sb += b! * ecc(m!) * sin(d! * D + m! * M + mp! * Mp + f! * F);
  }
  const A1 = 119.75 + 131.849 * T;
  sl += 3958 * sin(A1) + 1962 * sin(Lp - F) + 318 * sin(53.09 + 479264.29 * T);
  sb += -2235 * sin(Lp) + 382 * sin(313.45 + 481266.484 * T) + 175 * sin(A1 - F) + 175 * sin(A1 + F);

  const om = 125.04452 - 1934.136261 * T;
  const nut = -0.00478 * sin(om) - 0.00037 * sin(2 * (280.4665 + 36000.7698 * T));
  const eps = 23.4392911 - 0.0130042 * T + 0.00256 * cos(om);
  const lon = Lp + sl / 1e6 + nut;
  const lat = sb / 1e6;
  const distKm = 385000.56 + sr / 1000;

  // Ecliptic -> equatorial
  const eq = (L: number, b: number) => ({
    ra: norm(Math.atan2(sin(L) * cos(eps) - Math.tan(b * D2R) * sin(eps), cos(L)) * R2D),
    dec: Math.asin(sin(b) * cos(eps) + cos(b) * sin(eps) * sin(L)) * R2D,
  });
  const moon = eq(lon, lat);

  // Sun, for the lit side
  const C = (1.914602 - 0.004817 * T) * sin(M) + 0.019993 * sin(2 * M) + 0.000289 * sin(3 * M);
  const sunLon = 280.46646 + 36000.76983 * T + C - 0.00569 + nut;
  const sun = eq(sunLon, 0);

  // Hour angle and topocentric correction (parallax up to 1 deg)
  const Tu = (jdUt - 2451545) / 36525;
  const gst = norm(280.46061837 + 360.98564736629 * (jdUt - 2451545) + 0.000387933 * Tu * Tu + nut * cos(eps));
  const H = norm(gst + lngDeg - moon.ra);
  const u = Math.atan(0.99664719 * Math.tan(latDeg * D2R));
  const rs = 0.99664719 * Math.sin(u);
  const rc = Math.cos(u);
  const p = 6378.14 / distKm;
  const x = cos(moon.dec) * cos(H) - rc * p;
  const y = cos(moon.dec) * sin(H);
  const z = sin(moon.dec) - rs * p;
  const Ht = Math.atan2(y, x) * R2D;
  const dect = Math.atan2(z, Math.hypot(x, y)) * R2D;

  const alt = Math.asin(sin(latDeg) * sin(dect) + cos(latDeg) * cos(dect) * cos(Ht)) * R2D;
  const az = norm(Math.atan2(sin(Ht), cos(Ht) * sin(latDeg) - Math.tan(dect * D2R) * cos(latDeg)) * R2D + 180);

  const psi = Math.acos(Math.max(-1, Math.min(1,
    sin(sun.dec) * sin(moon.dec) + cos(sun.dec) * cos(moon.dec) * cos(sun.ra - moon.ra)))) * R2D;
  const i = Math.atan2(149597870 * sin(psi), distKm - 149597870 * cos(psi)) * R2D;
  const lit = (1 + cos(i)) / 2;
  // Bright limb from celestial north, then rotate to the user's "up"
  const chi = Math.atan2(
    cos(sun.dec) * sin(sun.ra - moon.ra),
    sin(sun.dec) * cos(moon.dec) - cos(sun.dec) * sin(moon.dec) * cos(sun.ra - moon.ra)
  ) * R2D;
  const q = Math.atan2(sin(Ht), Math.tan(latDeg * D2R) * cos(dect) - sin(dect) * cos(Ht)) * R2D;

  const availability: MoonAvailability =
    alt <= 0 ? "below_horizon"
      : alt < MOON_MIN_ALTITUDE_DEG ? "too_low"
        : alt > MOON_MAX_ALTITUDE_DEG ? "overhead"
          : "usable";

  return {
    azimuthDeg: Number(az.toFixed(1)),
    altitudeDeg: Number(alt.toFixed(1)),
    litFraction: Number(lit.toFixed(3)),
    // chi - q is counter-clockwise from up; flip it so clockwise is positive
    brightSideDeg: Number(norm(-(chi - q)).toFixed(0)),
    moonToQiblaOffsetDeg: Number(norm(qiblaBearingDeg - az).toFixed(1)),
    availability,
  };
}
