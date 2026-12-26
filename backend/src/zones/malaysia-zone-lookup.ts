/**
 * Finds the JAKIM zone, district and state for a point in Malaysia.
 * Data: data/malaysia-zones-by-district.json. Works offline, on the server or the phone.
 *
 * - `alsoIn` lists other zones JAKIM uses inside that district (highlands, islands,
 *   a few mukim). When it is present, ask the user to confirm instead of guessing.
 * - Points just off the coast use the nearest district within `maxGapKm`.
 */
export interface DistrictShape {
  district: string;
  state: string;
  zone: string;
  alsoIn?: string[];
  /** polygon > ring > [longitude, latitude]; the first ring is the outline. */
  polygons: number[][][][];
}

export interface ZoneMatch {
  zone: string;
  district: string;
  state: string;
  alsoIn: string[];
  /** 0 when the point is inside the district. */
  gapKm: number;
}

function insideRing(lng: number, lat: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function gapKm(lng: number, lat: number, ring: number[][]): number {
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180);
  const ky = 110.57;
  let best = Infinity;
  for (let i = 1; i < ring.length; i++) {
    const ax = (ring[i - 1][0] - lng) * kx;
    const ay = (ring[i - 1][1] - lat) * ky;
    const dx = (ring[i][0] - lng) * kx - ax;
    const dy = (ring[i][1] - lat) * ky - ay;
    const len = dx * dx + dy * dy;
    const t = len === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len));
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

export function findMalaysiaZone(
  lat: number,
  lng: number,
  districts: DistrictShape[],
  maxGapKm = 3
): ZoneMatch | null {
  let nearest: ZoneMatch | null = null;
  for (const d of districts) {
    for (const [outline, ...holes] of d.polygons) {
      const hit = (km: number): ZoneMatch => ({
        zone: d.zone,
        district: d.district,
        state: d.state,
        alsoIn: d.alsoIn ?? [],
        gapKm: km,
      });
      if (insideRing(lng, lat, outline) && !holes.some((h) => insideRing(lng, lat, h))) {
        return hit(0);
      }
      const km = gapKm(lng, lat, outline);
      if (km <= maxGapKm && (!nearest || km < nearest.gapKm)) nearest = hit(km);
    }
  }
  return nearest;
}
