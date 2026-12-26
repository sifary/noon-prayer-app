import fs from "node:fs";
import {
  findMalaysiaZone,
  type DistrictShape,
} from "./malaysia-zone-lookup.js";

export type ZoneDetectionConfidence = "high" | "medium" | "low";

export interface ZoneDetectionResponse {
  authority: "jakim" | "kemenag" | "muis" | "aladhan";
  source: "official_authority" | "global_api" | "calculated";
  zone: string;
  zoneName: string;
  district?: string;
  state?: string;
  alsoIn?: string[];
  countryCode: string;
  timezone: string;
  recommendedAladhanMethod?: number;
  methodName?: string;
  attribution?: string;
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

export interface MalaysiaDistrictDataset {
  source: string;
  order: string;
  districts: DistrictShape[];
}

export interface IndonesiaCityRecord {
  kotaId: string;
  zoneName: string;
  province: string;
  timezone: "Asia/Jakarta" | "Asia/Makassar" | "Asia/Jayapura";
  lat: number;
  lng: number;
}

export const MALAYSIA_DISTRICT_ATTRIBUTION =
  "District boundaries adapted from open data by the Department of Statistics Malaysia.";
export const INDONESIA_COORDS_ATTRIBUTION =
  "Indonesian regency coordinates adapted from cahyadsn/wilayah (MIT License).";
export const SINGAPORE_MUIS_ATTRIBUTION =
  "Contains information from Muslim Prayer Timetable accessed from data.gov.sg under the Singapore Open Data Licence.";

const malaysiaZonesUrl = new URL("../data/malaysia-zones.json", import.meta.url);
const malaysiaDistrictsUrl = new URL(
  "../data/malaysia-zones-by-district.json",
  import.meta.url
);
const indonesiaCitiesUrl = new URL(
  "../data/indonesia-cities.json",
  import.meta.url
);

export const MALAYSIA_ZONES: readonly MalaysiaZoneRecord[] = JSON.parse(
  fs.readFileSync(malaysiaZonesUrl, "utf-8")
) as MalaysiaZoneRecord[];

const malaysiaZoneNameByCode = new Map<string, string>(
  MALAYSIA_ZONES.map((z) => [z.zone, z.zoneName])
);

const malaysiaDistrictDataset = JSON.parse(
  fs.readFileSync(malaysiaDistrictsUrl, "utf-8")
) as MalaysiaDistrictDataset;

export const MALAYSIA_DISTRICTS: readonly DistrictShape[] =
  malaysiaDistrictDataset.districts;

export const INDONESIA_CITIES: readonly IndonesiaCityRecord[] = JSON.parse(
  fs.readFileSync(indonesiaCitiesUrl, "utf-8")
) as IndonesiaCityRecord[];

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

/**
 * Singapore's sea border, clockwise from the south-west. The north side follows the middle
 * of the Johor Strait, keeping Johor Bahru, Iskandar Puteri, Pasir Gudang and Tanjung Langsat
 * in Malaysia while keeping Woodlands, Sembawang, Pulau Ubin and Pulau Tekong in Singapore.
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
  { lat: 1.425, lng: 103.895 },
  { lat: 1.426, lng: 103.915 },
  { lat: 1.4295, lng: 103.96 },
  { lat: 1.4275, lng: 104.0 },
  { lat: 1.434, lng: 104.045 },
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

export function isSingapore(lat: number, lng: number): boolean {
  return inPolygon(lat, lng, SINGAPORE_BORDER);
}

/**
 * Covers West Brunei (Belait, Tutong, Brunei-Muara, Muara, Bandar Seri Begawan)
 * and Temburong. Always evaluated AFTER exact Malaysian DOSM polygon hits (`gapKm === 0`)
 * so Limbang and Lawas in Sarawak never match Brunei.
 */
export function isBrunei(lat: number, lng: number): boolean {
  const westBrunei =
    lat >= 4.0 && lat <= 5.08 && lng >= 114.07 && lng <= 115.09;
  const temburong =
    lat >= 4.3 && lat <= 4.95 && lng >= 115.05 && lng <= 115.26;
  return westBrunei || temburong;
}

function isIndonesia(lat: number, lng: number): boolean {
  if (lat < -11.2 || lat > 6.0 || lng < 94.8 || lng > 141.05) return false;
  if (isSingapore(lat, lng) || isBrunei(lat, lng)) return false;

  // Exclude Timor-Leste
  if (lat >= -9.55 && lat <= -8.1 && lng >= 124.0 && lng <= 127.4) return false;

  // Exclude far-north Australia waters/mainland
  if (lat < -10.5 && lng > 128.0) return false;

  // Exclude Southern Thailand & Peninsular Malaysia northern waters
  if (lat > 5.7 && lng >= 98.5 && lng <= 105.0) return false;

  // Exclude Sabah/Sarawak coastal sea north of Borneo
  if (lat > 4.2 && lng >= 110.0 && lng <= 119.5) return false;

  return true;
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
  // 1. Check Singapore BEFORE Malaysia: Woodlands & Pulau Ubin sit < 2.7 km from Johor.
  if (isSingapore(lat, lng)) {
    const dist = Number(haversineKm(lat, lng, 1.3521, 103.8198).toFixed(1));
    return {
      authority: "muis",
      source: "official_authority",
      zone: "SG",
      zoneName: "Singapore",
      countryCode: "SG",
      timezone: "Asia/Singapore",
      recommendedAladhanMethod: 11,
      attribution: SINGAPORE_MUIS_ATTRIBUTION,
      confidence: "high",
      distanceKm: dist,
    };
  }

  // 2. Malaysia — DOSM district polygon lookup mapped to official JAKIM zones.
  const myMatch = findMalaysiaZone(
    lat,
    lng,
    MALAYSIA_DISTRICTS as DistrictShape[],
    3
  );
  if (myMatch && (myMatch.gapKm === 0 || !isBrunei(lat, lng))) {
    const alsoIn = myMatch.alsoIn.length > 0 ? myMatch.alsoIn : undefined;
    const officialName =
      malaysiaZoneNameByCode.get(myMatch.zone) ?? myMatch.district;
    return {
      authority: "jakim",
      source: "official_authority",
      zone: myMatch.zone,
      zoneName: officialName,
      district: myMatch.district,
      state: myMatch.state,
      ...(alsoIn ? { alsoIn } : {}),
      countryCode: "MY",
      timezone: "Asia/Kuala_Lumpur",
      attribution: MALAYSIA_DISTRICT_ATTRIBUTION,
      confidence: alsoIn ? "medium" : "high",
      distanceKm: Number(myMatch.gapKm.toFixed(1)),
    };
  }

  // 3. Brunei Darussalam — own country code & Asia/Brunei timezone, never Sarawak.
  if (isBrunei(lat, lng)) {
    const dist = Number(haversineKm(lat, lng, 4.9031, 114.9398).toFixed(1));
    return {
      authority: "aladhan",
      source: "global_api",
      zone: "BN",
      zoneName: "Brunei Darussalam",
      countryCode: "BN",
      timezone: "Asia/Brunei",
      recommendedAladhanMethod: 11,
      confidence: "high",
      distanceKm: dist,
    };
  }

  // 4. Indonesia — Kemenag RI via MyQuran v2 regency/city table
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
      attribution: INDONESIA_COORDS_ATTRIBUTION,
      confidence: calibrateConfidence(roundedDist, 60, 180),
      distanceKm: roundedDist,
    };
  }

  // 5. Global fallback — AlAdhan API (2-decimal rounded zone; live server enriches via AlAdhan auto meta)
  const rLat = Math.round(lat * 100) / 100;
  const rLng = Math.round(lng * 100) / 100;
  const method = recommendGlobalAladhanMethod(rLat, rLng);
  return {
    authority: "aladhan",
    source: "global_api",
    zone: `${rLat.toFixed(2)},${rLng.toFixed(2)}`,
    zoneName: `Global (${rLat.toFixed(2)}, ${rLng.toFixed(2)})`,
    countryCode: "GLOBAL",
    timezone: "UTC",
    recommendedAladhanMethod: method,
    confidence: "medium",
  };
}
