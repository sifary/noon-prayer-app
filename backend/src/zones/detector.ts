import fs from "node:fs";

export type ZoneDetectionConfidence = "high" | "medium" | "low";

export interface ZoneDetectionResponse {
  authority: "jakim" | "kemenag" | "muis" | "aladhan";
  source: "official_authority" | "global_api" | "calculated";
  zone: string;
  zoneName: string;
  state?: string;
  countryCode: string;
  timezone: string;
  recommendedAladhanMethod?: number;
  confidence: ZoneDetectionConfidence;
  distanceKm?: number;
}

export interface BoundingBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export interface LatLng {
  lat: number;
  lng: number;
}

export interface MalaysiaZoneRecord {
  zone: string;
  state: string;
  zoneName: string;
  region: "peninsular" | "sabah" | "sarawak" | "labuan";
  lat: number;
  lng: number;
  radiusKm: number;
  bounds?: BoundingBox[];
  anchors?: LatLng[];
}

export interface IndonesiaCityRecord {
  kotaId: string;
  zoneName: string;
  province: string;
  timezone: "Asia/Jakarta" | "Asia/Makassar" | "Asia/Jayapura";
  lat: number;
  lng: number;
}

const malaysiaZonesUrl = new URL("../data/malaysia-zones.json", import.meta.url);
const indonesiaCitiesUrl = new URL("../data/indonesia-cities.json", import.meta.url);

export const MALAYSIA_ZONES: readonly MalaysiaZoneRecord[] = JSON.parse(
  fs.readFileSync(malaysiaZonesUrl, "utf-8")
) as MalaysiaZoneRecord[];

export const INDONESIA_CITIES: readonly IndonesiaCityRecord[] = JSON.parse(
  fs.readFileSync(indonesiaCitiesUrl, "utf-8")
) as IndonesiaCityRecord[];

const PRIORITY_BOUNDED_ZONES = new Set([
  "WLY01",
  "WLY02",
  "PNG01",
  "KDH06",
  "PHG01",
  "JHR01",
  "MLK01",
  "PLS01",
]);

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const earthRadiusKm = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * earthRadiusKm * Math.asin(Math.min(1, Math.sqrt(a)));
}

function inBox(lat: number, lng: number, box: BoundingBox): boolean {
  return (
    lat >= box.minLat &&
    lat <= box.maxLat &&
    lng >= box.minLng &&
    lng <= box.maxLng
  );
}

/**
 * Singapore's sea border, clockwise from the south-west. The north side follows the middle
 * of the Johor Strait, so Johor Bahru, Iskandar Puteri and Pasir Gudang stay in Malaysia.
 */
const SINGAPORE_BORDER: readonly LatLng[] = [
  { lat: 1.13, lng: 103.57 },
  { lat: 1.26, lng: 103.605 },
  { lat: 1.313, lng: 103.612 },
  { lat: 1.349, lng: 103.634 },
  { lat: 1.383, lng: 103.654 },
  { lat: 1.424, lng: 103.672 },
  { lat: 1.445, lng: 103.698 },
  { lat: 1.4545, lng: 103.73 },
  { lat: 1.4525, lng: 103.769 },
  { lat: 1.472, lng: 103.8 },
  { lat: 1.4795, lng: 103.828 },
  { lat: 1.466, lng: 103.858 },
  { lat: 1.443, lng: 103.88 },
  { lat: 1.4285, lng: 103.915 },
  { lat: 1.4295, lng: 103.96 },
  { lat: 1.4275, lng: 104.0 },
  { lat: 1.441, lng: 104.045 },
  { lat: 1.42, lng: 104.082 },
  { lat: 1.36, lng: 104.085 },
  { lat: 1.27, lng: 104.13 },
  { lat: 1.17, lng: 103.9 },
];

function inPolygon(lat: number, lng: number, ring: readonly LatLng[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (
      a.lat > lat !== b.lat > lat &&
      lng < ((b.lng - a.lng) * (lat - a.lat)) / (b.lat - a.lat) + a.lng
    ) {
      inside = !inside;
    }
  }
  return inside;
}

function isSingapore(lat: number, lng: number): boolean {
  return inPolygon(lat, lng, SINGAPORE_BORDER);
}

function isBrunei(lat: number, lng: number): boolean {
  const westBrunei = lat >= 4.0 && lat <= 5.05 && lng >= 114.07 && lng <= 114.93;
  const temburong = lat >= 4.3 && lat <= 4.95 && lng >= 115.08 && lng <= 115.24;
  return westBrunei || temburong;
}

function isPeninsularMalaysia(lat: number, lng: number): boolean {
  if (lat < 1.22 || lat > 6.75 || lng < 99.55 || lng > 104.65) return false;
  if (isSingapore(lat, lng)) return false;

  // Exclude southern Thailand north-east of Kelantan border
  if (lat > 6.26 && lng > 102.35) return false;

  // Western Strait of Malacca separation line (excludes Sumatra)
  let minMalayLng: number;
  if (lat >= 6.0) minMalayLng = 99.55;
  else if (lat >= 5.0) minMalayLng = 100.05;
  else if (lat >= 3.6) minMalayLng = 100.45;
  else if (lat >= 2.4) minMalayLng = 101.1;
  else minMalayLng = 101.95;

  return lng >= minMalayLng;
}

function isEastMalaysia(lat: number, lng: number): boolean {
  if (isBrunei(lat, lng)) return false;

  // Sabah + Labuan
  if (lat >= 4.1 && lat <= 7.45 && lng >= 115.1 && lng <= 119.35) {
    return true;
  }

  // Sarawak (north of West/Central/North Kalimantan border)
  if (lat >= 0.85 && lat <= 5.05 && lng >= 109.5 && lng <= 115.65) {
    if (lng < 111.5) return lat >= 0.85;
    if (lng < 113.5) return lat >= 1.2;
    return lat >= 2.4;
  }

  return false;
}

function isIndonesia(lat: number, lng: number): boolean {
  if (lat < -11.2 || lat > 6.0 || lng < 94.8 || lng > 141.05) return false;
  if (isSingapore(lat, lng) || isBrunei(lat, lng)) return false;
  if (isPeninsularMalaysia(lat, lng) || isEastMalaysia(lat, lng)) return false;

  // Exclude Timor-Leste
  if (lat >= -9.55 && lat <= -8.1 && lng >= 124.0 && lng <= 127.4) return false;

  // Exclude far-north Australia waters/mainland
  if (lat < -10.5 && lng > 128.0) return false;

  return true;
}

function minDistanceToMalaysiaZone(
  lat: number,
  lng: number,
  z: MalaysiaZoneRecord
): number {
  let best = haversineKm(lat, lng, z.lat, z.lng);
  if (z.anchors) {
    for (const anchor of z.anchors) {
      const d = haversineKm(lat, lng, anchor.lat, anchor.lng);
      if (d < best) best = d;
    }
  }
  return best;
}

function calibrateConfidence(
  distanceKm: number,
  highLimitKm: number,
  mediumLimitKm: number
): ZoneDetectionConfidence {
  if (distanceKm <= highLimitKm) return "high";
  if (distanceKm <= mediumLimitKm) return "medium";
  return "low";
}

function recommendGlobalAladhanMethod(lat: number, lng: number): number {
  // North America -> ISNA (2)
  if (lat >= 15 && lat <= 72 && lng >= -170 && lng <= -50) return 2;
  // Arabian Peninsula / GCC -> Umm al-Qura (4)
  if (lat >= 12 && lat <= 32 && lng >= 34 && lng <= 60) return 4;
  // Egypt / Northeast Africa -> Egyptian General Authority (5)
  if (lat >= 18 && lat <= 32 && lng >= 24 && lng < 34) return 5;
  // General global default -> Muslim World League (3)
  return 3;
}

export function detectZone(lat: number, lng: number): ZoneDetectionResponse {
  // 1. Singapore carve-out (immediately callable via AlAdhan MUIS method 11)
  if (isSingapore(lat, lng)) {
    const dist = Number(haversineKm(lat, lng, 1.3521, 103.8198).toFixed(1));
    return {
      authority: "aladhan",
      source: "global_api",
      zone: "SG",
      zoneName: "Singapore (MUIS Method)",
      countryCode: "SG",
      timezone: "Asia/Singapore",
      recommendedAladhanMethod: 11,
      confidence: "high",
      distanceKm: dist,
    };
  }

  // 2. Malaysia — Official JAKIM 60-zone resolver
  const inPeninsular = isPeninsularMalaysia(lat, lng);
  const inEast = !inPeninsular && isEastMalaysia(lat, lng);
  if (inPeninsular || inEast) {
    const candidates = MALAYSIA_ZONES.filter((z) =>
      inPeninsular ? z.region === "peninsular" : z.region !== "peninsular"
    );

    // Check explicit enclave / island bounding boxes first (e.g. WLY01 inside SGR01)
    for (const z of candidates) {
      if (
        PRIORITY_BOUNDED_ZONES.has(z.zone) &&
        z.bounds?.some((b) => inBox(lat, lng, b))
      ) {
        const dist = Number(minDistanceToMalaysiaZone(lat, lng, z).toFixed(1));
        return {
          authority: "jakim",
          source: "official_authority",
          zone: z.zone,
          zoneName: z.zoneName,
          state: z.state,
          countryCode: "MY",
          timezone: "Asia/Kuala_Lumpur",
          confidence: "high",
          distanceKm: dist,
        };
      }
    }

    // Nearest centroid/anchor match across the region's JAKIM zones
    let bestZone = candidates[0];
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const z of candidates) {
      const dist = minDistanceToMalaysiaZone(lat, lng, z);
      if (dist < bestDistance) {
        bestDistance = dist;
        bestZone = z;
      }
    }

    const roundedDist = Number(bestDistance.toFixed(1));
    return {
      authority: "jakim",
      source: "official_authority",
      zone: bestZone.zone,
      zoneName: bestZone.zoneName,
      state: bestZone.state,
      countryCode: "MY",
      timezone: "Asia/Kuala_Lumpur",
      confidence: calibrateConfidence(
        roundedDist,
        Math.max(35, bestZone.radiusKm),
        95
      ),
      distanceKm: roundedDist,
    };
  }

  // 3. Indonesia — Kemenag RI via MyQuran v2 city table
  if (isIndonesia(lat, lng)) {
    let bestCity = INDONESIA_CITIES[0];
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const city of INDONESIA_CITIES) {
      const dist = haversineKm(lat, lng, city.lat, city.lng);
      if (dist < bestDistance) {
        bestDistance = dist;
        bestCity = city;
      }
    }

    const roundedDist = Number(bestDistance.toFixed(1));
    return {
      authority: "kemenag",
      source: "official_authority",
      zone: bestCity.kotaId,
      zoneName: bestCity.zoneName,
      state: bestCity.province,
      countryCode: "ID",
      timezone: bestCity.timezone,
      confidence: calibrateConfidence(roundedDist, 60, 180),
      distanceKm: roundedDist,
    };
  }

  // 4. Global fallback — AlAdhan API
  const method = recommendGlobalAladhanMethod(lat, lng);
  return {
    authority: "aladhan",
    source: "global_api",
    zone: `${lat.toFixed(2)},${lng.toFixed(2)}`,
    zoneName: `Global (${lat.toFixed(2)}, ${lng.toFixed(2)})`,
    countryCode: "GLOBAL",
    timezone: "UTC",
    recommendedAladhanMethod: method,
    confidence: "medium",
  };
}
